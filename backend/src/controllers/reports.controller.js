/**
 * Enterprise reporting: license explorer (advanced search + CSV), dashboard
 * summary (status, expiry, revenue, utilization, pools, top partners) and the
 * partner overview.
 *
 * Scope: a platform admin sees every organization (optionally one); a company
 * (or staff with the reports/licenses module) sees its organization; a distributor
 * or channel partner sees only the licenses in their own part of the tree.
 */
import mongoose from "mongoose";
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import Transaction from "../models/transaction.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import { ZONES, stateCodesInZone, toStateCode, stateName, zoneOf } from "../utils/zones.js";
import { LAST_SEEN, lastSeenCondition } from "../utils/lastSeen.js";

const { ObjectId } = mongoose.Types;
const oid = (v) => (mongoose.isValidObjectId(v) ? new ObjectId(String(v)) : null);
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const DAY = 86_400_000;
const PARTNER_ROLES = ["distributor", "channel_partner"];
// A pool (root or partner-held license) still counts unless it ended
const POOL_DEAD_STATUSES = ["revoked", "expired", "renewed", "upgraded"];
const STATUSES = ["queued", "active", "expired", "revoked", "upgraded", "inactive", "renewed", "suspended"];

const asList = (v) => (v === undefined || v === "" ? [] : String(v).split(",").map((s) => s.trim()).filter(Boolean));
const asDate = (v, name) => {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d)) throw new ApiError(400, `${name} must be a date (YYYY-MM-DD)`);
  return d;
};

// Every license id in a user's part of the tree: their own licenses and everything allocated below them
const subtreeLicenseIds = async (userId) => {
  let frontier = await License.find({ ownerUserId: userId }).distinct("_id");
  const all = [...frontier];
  for (let depth = 0; depth < 5 && frontier.length; depth++) {
    frontier = await License.find({ parentLicenseId: { $in: frontier } }).distinct("_id");
    all.push(...frontier);
  }
  return all;
};

/**
 * Builds the aggregation stages that filter licenses from query parameters.
 * Returns { match (pre-lookup), postMatch (after owner/product lookups) }.
 */
const buildFilters = async (req) => {
  const q = req.query;
  const match = {};
  const post = {};

  // Partner scope
  if (PARTNER_ROLES.includes(req.user.role)) {
    match._id = { $in: await subtreeLicenseIds(req.user.userid) };
  } else if (q.partnerId) {
    const partner = oid(q.partnerId);
    if (!partner) throw new ApiError(400, "Invalid partnerId");
    match._id = { $in: await subtreeLicenseIds(partner) };
  }

  if (q.organizationId) {
    if (req.user.role !== "admin") throw new ApiError(403, "Only the platform admin can filter by organization");
    const org = oid(q.organizationId);
    if (!org) throw new ApiError(400, "Invalid organizationId");
    match.tenantId = org;
  }

  const productIds = asList(q.productId).map(oid);
  if (productIds.some((p) => !p)) throw new ApiError(400, "Invalid productId");
  if (productIds.length) match.productId = { $in: productIds };
  const planIds = asList(q.planId).map(oid);
  if (planIds.some((p) => !p)) throw new ApiError(400, "Invalid planId");
  if (planIds.length) match.licenseTypeId = { $in: planIds };

  const statuses = asList(q.status);
  if (statuses.some((s) => !STATUSES.includes(s))) throw new ApiError(400, `status must be one of ${STATUSES.join(", ")}`);
  if (statuses.length) match.status = { $in: statuses };

  const expiresFrom = asDate(q.expiresFrom, "expiresFrom");
  const expiresTo = asDate(q.expiresTo, "expiresTo");
  if (q.expiringInDays) {
    const days = Number(q.expiringInDays);
    if (!Number.isInteger(days) || days < 0 || days > 3650) throw new ApiError(400, "expiringInDays must be a whole number of days");
    match.endDate = { $gte: new Date(), $lte: new Date(Date.now() + days * DAY) };
    match.status = match.status || { $in: ["active"] };
  } else if (expiresFrom || expiresTo) {
    match.endDate = { ...(expiresFrom ? { $gte: expiresFrom } : {}), ...(expiresTo ? { $lte: new Date(expiresTo.getTime() + DAY - 1) } : {}) };
  }
  const createdFrom = asDate(q.createdFrom, "createdFrom");
  const createdTo = asDate(q.createdTo, "createdTo");
  if (createdFrom || createdTo) {
    match.createdAt = { ...(createdFrom ? { $gte: createdFrom } : {}), ...(createdTo ? { $lte: new Date(createdTo.getTime() + DAY - 1) } : {}) };
  }
  // When the product app last checked in for the license
  if (q.lastSeen) {
    if (!LAST_SEEN.includes(q.lastSeen)) throw new ApiError(400, `lastSeen must be one of ${LAST_SEEN.join(", ")}`);
    match.lastSeenAt = lastSeenCondition(q.lastSeen); // null = never seen
  }
  if (q.autoRenew === "true") match["autoRenew.enabled"] = true;
  if (q.autoRenew === "false") match["autoRenew.enabled"] = { $ne: true };
  if (q.kind === "pool") match.parentLicenseId = null;
  if (q.kind === "allocated") match.parentLicenseId = { $ne: null };

  // Zone / state of the license holder (from their GST state code)
  if (q.zone) {
    if (q.zone === "Unknown") post["owner.stateCode"] = { $in: [null, ""] };
    else {
      if (!ZONES.includes(q.zone)) throw new ApiError(400, `zone must be one of ${ZONES.join(", ")} or Unknown`);
      post["owner.stateCode"] = { $in: stateCodesInZone(q.zone) };
    }
  }
  if (q.state) {
    const code = toStateCode(q.state);
    if (!code) throw new ApiError(400, "Unknown state");
    post["owner.stateCode"] = code;
  }

  const roles = asList(q.ownerRole);
  if (roles.some((r) => !["company", "distributor", "channel_partner", "customer"].includes(r))) throw new ApiError(400, "Invalid ownerRole");
  if (roles.length) post["owner.role"] = { $in: roles };

  // One search box: license key, license id, invoice/credit note number, customer name/email/company, product
  const text = String(q.q || "").trim().slice(0, 100);
  if (text) {
    if (/^[0-9a-f]{24}$/i.test(text)) {
      post.$or = [{ _id: new ObjectId(text) }, { "owner._id": new ObjectId(text) }];
    } else if (/^LIC-[0-9A-Z-]+$/i.test(text)) {
      match.licenseKey = { $regex: `^${escapeRegex(text.toUpperCase())}` };
    } else if (/^[A-Z0-9-]+\/\d{4}-\d{2}\/\d+$/i.test(text)) {
      const txn = await Transaction.findOne({ $or: [{ invoiceNumber: text.toUpperCase() }, { creditNoteNumber: text.toUpperCase() }] }).select("createdLicenseId licenseId").lean();
      match._id = txn ? (txn.createdLicenseId || txn.licenseId) : new ObjectId();
    } else {
      const rx = { $regex: escapeRegex(text), $options: "i" };
      post.$or = [{ licenseKey: rx }, { "owner.name": rx }, { "owner.email": rx }, { "owner.orgName": rx }, { "product.name": rx }, { "allocator.name": rx }];
    }
  }
  return { match, post };
};

const LOOKUPS = [
  { $lookup: { from: "users", localField: "ownerUserId", foreignField: "_id", as: "owner", pipeline: [{ $project: { name: 1, email: 1, orgName: 1, role: 1, isDeleted: 1, stateCode: 1 } }] } },
  { $unwind: { path: "$owner", preserveNullAndEmptyArrays: true } },
  { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "product", pipeline: [{ $project: { name: 1, productId: 1 } }] } },
  { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
  { $lookup: { from: "licensetypes", localField: "licenseTypeId", foreignField: "_id", as: "plan", pipeline: [{ $project: { name: 1 } }] } },
  { $unwind: { path: "$plan", preserveNullAndEmptyArrays: true } },
  { $lookup: { from: "licenses", localField: "parentLicenseId", foreignField: "_id", as: "parent", pipeline: [{ $project: { ownerUserId: 1 } }] } },
  { $lookup: { from: "users", localField: "parent.ownerUserId", foreignField: "_id", as: "allocator", pipeline: [{ $project: { name: 1, email: 1, role: 1 } }] } },
  { $unwind: { path: "$allocator", preserveNullAndEmptyArrays: true } },
];

const ROW_PROJECTION = {
  licenseKey: 1, status: 1, startDate: 1, endDate: 1, createdAt: 1, lastSeenAt: 1, billingPeriod: 1,
  totalUnits: 1, allocatedUnits: 1, remainingUnits: 1, maxLimits: 1, usage: 1, tenantId: 1, parentLicenseId: 1,
  autoRenew: "$autoRenew.enabled",
  owner: 1, product: 1, plan: 1, allocator: 1,
};

const SORTS = { endDate: "endDate", createdAt: "createdAt", customer: "owner.name", status: "status", product: "product.name", lastSeen: "lastSeenAt" };

const userLimit = (m = {}) => m["user-limit"] ?? m.users ?? m.user ?? null;

const shapeRow = (r, orgNames) => {
  const limit = userLimit(r.maxLimits);
  const used = r.usage?.["user-limit"] ?? r.usage?.users ?? r.usage?.user ?? null;
  return {
    id: String(r._id),
    licenseKey: r.licenseKey || null,
    status: r.status,
    kind: r.parentLicenseId ? "allocated" : "pool",
    product: r.product ? { id: String(r.product._id), name: r.product.name, code: r.product.productId || null } : null,
    plan: r.plan ? { id: String(r.plan._id), name: r.plan.name } : null,
    owner: r.owner ? { id: String(r.owner._id), name: r.owner.name, email: r.owner.email, organization: r.owner.orgName || null, role: r.owner.role, deactivated: !!r.owner.isDeleted, state: stateName(r.owner.stateCode), zone: zoneOf(r.owner.stateCode) } : null,
    allocatedBy: r.allocator ? { id: String(r.allocator._id), name: r.allocator.name, role: r.allocator.role } : null,
    organization: orgNames ? { id: String(r.tenantId), name: orgNames.get(String(r.tenantId)) || null } : undefined,
    startDate: r.startDate,
    endDate: r.endDate,
    daysLeft: r.endDate ? Math.ceil((new Date(r.endDate) - Date.now()) / DAY) : null,
    units: { total: r.totalUnits, allocated: r.allocatedUnits, remaining: r.remainingUnits },
    users: limit !== null ? { used: used ?? 0, limit } : null,
    autoRenew: !!r.autoRenew,
    lastSeenAt: r.lastSeenAt || null,
    createdAt: r.createdAt,
  };
};

const organizationNames = async (req, rows) => {
  if (req.user.role !== "admin") return null;
  const ids = [...new Set(rows.map((r) => String(r.tenantId)))].map((i) => new ObjectId(i));
  const orgs = await mongoose.connection.db.collection("organizations").find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray();
  return new Map(orgs.map((o) => [String(o._id), o.name]));
};

const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Neutralize spreadsheet formulas and quote when needed
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const toCsv = (header, rows) => [header.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\r\n");
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

// GET /api/reports/licenses?q=&productId=&planId=&status=&ownerRole=&partnerId=&organizationId=
//   &expiresFrom=&expiresTo=&expiringInDays=&createdFrom=&createdTo=&autoRenew=&kind=&sort=&order=&page=&limit=&format=csv
export const exploreLicenses = catchAsync(async (req, res) => {
  const { match, post } = await buildFilters(req);
  const csv = req.query.format === "csv";
  const limit = csv ? 10000 : Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
  const page = csv ? 1 : Math.max(Number(req.query.page) || 1, 1);
  const sortField = SORTS[req.query.sort] || "endDate";
  const order = req.query.order === "desc" ? -1 : 1;

  const [result] = await License.aggregate([
    { $match: match },
    ...LOOKUPS,
    ...(Object.keys(post).length ? [{ $match: post }] : []),
    {
      $facet: {
        rows: [{ $sort: { [sortField]: order, _id: 1 } }, { $skip: (page - 1) * limit }, { $limit: limit }, { $project: ROW_PROJECTION }],
        total: [{ $count: "n" }],
        byStatus: [{ $group: { _id: "$status", n: { $sum: 1 } } }],
      },
    },
  ]);

  const rawRows = result.rows;
  const orgNames = await organizationNames(req, rawRows);
  const rows = rawRows.map((r) => shapeRow(r, orgNames));
  const total = result.total[0]?.n || 0;

  if (csv) {
    const header = ["License key", "Status", "Kind", "Product", "Plan", "Customer", "Email", "Company", "Role", "Allocated by", "Organization", "Start", "End", "Days left", "Units total", "Units remaining", "Users used", "User limit", "Auto-renew", "Last seen"];
    const lines = rows.map((r) => [
      r.licenseKey, r.status, r.kind, r.product?.name, r.plan?.name, r.owner?.name, r.owner?.email, r.owner?.organization, r.owner?.role,
      r.allocatedBy ? `${r.allocatedBy.name} (${r.allocatedBy.role})` : "", r.organization?.name || "", day(r.startDate), day(r.endDate), r.daysLeft,
      r.units.total, r.units.remaining, r.users?.used ?? "", r.users?.limit ?? "", r.autoRenew ? "yes" : "no", day(r.lastSeenAt),
    ]);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename=licenses-${new Date().toISOString().slice(0, 10)}.csv`);
    return res.status(200).send(`﻿${toCsv(header, lines)}`);
  }

  res.status(200).json({
    success: true,
    rows,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
    byStatus: Object.fromEntries(result.byStatus.map((s) => [s._id, s.n])),
  });
});

// The license if the caller may see it (tenant scope + partner subtree)
const visibleLicense = async (req, id) => {
  const licenseId = oid(id);
  if (!licenseId) throw new ApiError(400, "Invalid license ID");
  if (PARTNER_ROLES.includes(req.user.role)) {
    const allowed = await subtreeLicenseIds(req.user.userid);
    if (!allowed.some((a) => String(a) === String(licenseId))) throw new ApiError(404, "License not found");
  }
  const [row] = await License.aggregate([{ $match: { _id: licenseId } }, ...LOOKUPS, { $project: ROW_PROJECTION }]);
  if (!row) throw new ApiError(404, "License not found");
  return row;
};

// GET /api/reports/licenses/:id -> everything about one license: owner, chain, usage, devices, payments, history
export const licenseDetail = catchAsync(async (req, res) => {
  const row = await visibleLicense(req, req.params.id);
  const LicenseDevice = mongoose.model("LicenseDevice");
  const AuditLog = mongoose.model("AuditLog");
  const [devices, payments, history, children] = await Promise.all([
    LicenseDevice.find({ licenseId: row._id }).sort({ activatedAt: 1 }).lean(),
    Transaction.find({ $or: [{ createdLicenseId: row._id }, { licenseId: row._id, transactionType: "USER_LIMIT_UPGRADE" }, { renewalFromLicenseId: row._id }] })
      .select("amount subtotal gstAmount status billingCycle invoiceNumber creditNoteNumber createdAt isRenewal isUpgrade transactionType")
      .sort({ createdAt: -1 }).limit(50).lean(),
    AuditLog.find({ entityId: row._id }).select("action actorRole createdAt meta").sort({ createdAt: -1 }).limit(30).lean(),
    License.countDocuments({ parentLicenseId: row._id }),
  ]);
  const orgNames = await organizationNames(req, [row]);
  res.status(200).json({
    success: true,
    license: {
      ...shapeRow(row, orgNames),
      limits: row.maxLimits || {},
      usage: row.usage || {},
      childLicenses: children,
    },
    devices: devices.map((d) => ({ id: String(d._id), deviceId: d.deviceId, name: d.name, platform: d.platform, appVersion: d.appVersion, activatedAt: d.activatedAt, lastSeenAt: d.lastSeenAt })),
    payments: payments.map((p) => ({
      id: String(p._id), amount: p.amount, status: p.status, billingCycle: p.billingCycle, invoiceNumber: p.invoiceNumber || null,
      creditNoteNumber: p.creditNoteNumber || null, createdAt: p.createdAt,
      kind: p.transactionType === "USER_LIMIT_UPGRADE" ? "seat_upgrade" : p.isRenewal ? "renewal" : p.isUpgrade ? "upgrade" : "purchase",
    })),
    history: history.map((h) => ({ action: h.action, actorRole: h.actorRole, at: h.createdAt })),
  });
});

// DELETE /api/reports/licenses/:id/devices/:deviceRecordId -> frees a device seat (support action)
export const removeLicenseDevice = catchAsync(async (req, res) => {
  if (PARTNER_ROLES.includes(req.user.role)) throw new ApiError(403, "Only the organization can remove devices");
  const row = await visibleLicense(req, req.params.id);
  const deviceRecordId = oid(req.params.deviceRecordId);
  if (!deviceRecordId) throw new ApiError(400, "Invalid device ID");
  const LicenseDevice = mongoose.model("LicenseDevice");
  const removed = await LicenseDevice.findOneAndDelete({ _id: deviceRecordId, licenseId: row._id });
  if (!removed) throw new ApiError(404, "Device not found on this license");
  const { recordAudit } = await import("../services/audit.service.js");
  const { emitLicenseEvent } = await import("../services/webhook.service.js");
  await recordAudit({ action: "license.device_remove", entityType: "license", entityId: row._id, meta: { deviceId: removed.deviceId }, req });
  await emitLicenseEvent("device.deactivated", row._id, { device: { deviceId: removed.deviceId, name: removed.name }, by: "dashboard" });
  res.status(200).json({ success: true, message: "Device removed" });
});

// GET /api/reports/dashboard -> data for the personal dashboard's widgets, scoped to the caller
export const dashboardData = catchAsync(async (req, res) => {
  const role = req.user.role;
  const isPartner = PARTNER_ROLES.includes(role);
  const scope = {};
  if (isPartner) scope._id = { $in: await subtreeLicenseIds(req.user.userid) };
  if (req.query.productId) {
    const p = oid(req.query.productId);
    if (!p) throw new ApiError(400, "Invalid productId");
    scope.productId = p;
  }
  if (req.query.organizationId) {
    if (role !== "admin") throw new ApiError(403, "Only the platform admin can filter by organization");
    scope.tenantId = oid(req.query.organizationId);
    if (!scope.tenantId) throw new ApiError(400, "Invalid organizationId");
  }
  const now = new Date();
  const in30 = new Date(now.getTime() + 30 * DAY);
  // Months are business-time (IST) calendar months
  const { businessTimeZone, zonedDayKey } = await import("../utils/time.js");
  const tz = businessTimeZone();
  const thisMonth = zonedDayKey(now).slice(0, 7);
  const [ty, tm] = thisMonth.split("-").map(Number);
  // Time range for the monthly charts: 3, 6 (default) or 12 calendar months, this one included
  const months = [3, 6, 12].includes(Number(req.query.months)) ? Number(req.query.months) : 6;
  const monthKeys = Array.from({ length: months }, (_, i) => {
    const d = new Date(Date.UTC(ty, tm - months + i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  const lastMonth = monthKeys.at(-2) || (() => { const d = new Date(Date.UTC(ty, tm - 2, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; })();
  const sixMonthsAgo = new Date(Date.UTC(ty, tm - Math.max(months, 2), 1) - 6 * 60 * 60 * 1000); // a little early; the grouping below is exact
  const ownerLookup = { $lookup: { from: "users", localField: "ownerUserId", foreignField: "_id", as: "o", pipeline: [{ $project: { role: 1, name: 1, email: 1, stateCode: 1 } }] } };
  // Licenses held by customers (partner stock and pools are counted separately as stock)
  const customerHeld = (match = {}) => [{ $match: { ...scope, parentLicenseId: { $ne: null }, ...match } }, ownerLookup, { $match: { "o.role": "customer" } }];
  const customerActive = customerHeld({ status: "active" });
  const { zoneSwitch, stateName: nameOf } = await import("../utils/zones.js");

  const [statusCounts, byProduct, expiring, zones, states, monthlyNew, customers, soon, recent, stock, stockTotals] = await Promise.all([
    License.aggregate([...customerHeld(), { $group: { _id: "$status", n: { $sum: 1 } } }]),
    License.aggregate([
      ...customerActive,
      { $group: { _id: "$productId", n: { $sum: 1 } } },
      { $lookup: { from: "products", localField: "_id", foreignField: "_id", as: "p", pipeline: [{ $project: { name: 1 } }] } },
      { $project: { name: { $ifNull: [{ $first: "$p.name" }, "Unknown"] }, n: 1 } },
      { $sort: { n: -1 } },
      { $limit: 12 },
    ]),
    License.aggregate([
      ...customerHeld({ status: "active", endDate: { $gte: now, $lte: new Date(now.getTime() + 90 * DAY) } }),
      { $project: { b: { $switch: { branches: [
        { case: { $lte: ["$endDate", new Date(now.getTime() + 7 * DAY)] }, then: "0-7 days" },
        { case: { $lte: ["$endDate", in30] }, then: "8-30 days" },
        { case: { $lte: ["$endDate", new Date(now.getTime() + 60 * DAY)] }, then: "31-60 days" },
      ], default: "61-90 days" } } } },
      { $group: { _id: "$b", n: { $sum: 1 } } },
    ]),
    License.aggregate([...customerActive, { $group: { _id: zoneSwitch({ $first: "$o.stateCode" }), n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
    License.aggregate([...customerActive, { $group: { _id: { $first: "$o.stateCode" }, n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 12 }]),
    License.aggregate([
      ...customerHeld({ createdAt: { $gte: sixMonthsAgo } }),
      { $group: { _id: { y: { $year: { date: "$createdAt", timezone: tz } }, m: { $month: { date: "$createdAt", timezone: tz } } }, n: { $sum: 1 } } },
      { $sort: { "_id.y": 1, "_id.m": 1 } },
    ]),
    License.aggregate([...customerActive, { $group: { _id: "$ownerUserId" } }, { $count: "n" }]),
    License.aggregate([
      ...customerHeld({ status: "active", endDate: { $gte: now, $lte: in30 } }),
      { $sort: { endDate: 1 } },
      { $limit: 10 },
      { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "p", pipeline: [{ $project: { name: 1 } }] } },
      { $project: { licenseKey: 1, endDate: 1, owner: { $first: "$o.name" }, email: { $first: "$o.email" }, product: { $first: "$p.name" } } },
    ]),
    License.aggregate([
      ...customerHeld(),
      { $sort: { createdAt: -1 } },
      { $limit: 10 },
      { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "p", pipeline: [{ $project: { name: 1 } }] } },
      { $project: { licenseKey: 1, status: 1, createdAt: 1, owner: { $first: "$o.name" }, role: { $first: "$o.role" }, product: { $first: "$p.name" } } },
    ]),
    // Stock: partners' own pools; the organization's root pools
    License.aggregate([
      { $match: isPartner ? { ownerUserId: new ObjectId(String(req.user.userid)), status: { $nin: POOL_DEAD_STATUSES } } : { ...scope, parentLicenseId: null, status: { $nin: POOL_DEAD_STATUSES } } },
      { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "p", pipeline: [{ $project: { name: 1 } }] } },
      { $lookup: { from: "licensetypes", localField: "licenseTypeId", foreignField: "_id", as: "t", pipeline: [{ $project: { name: 1 } }] } },
      { $project: { product: { $first: "$p.name" }, plan: { $first: "$t.name" }, total: "$totalUnits", allocated: "$allocatedUnits", remaining: "$remainingUnits" } },
      { $sort: { remaining: 1 } },
      { $limit: 8 },
    ]),
    License.aggregate([
      { $match: isPartner ? { ownerUserId: new ObjectId(String(req.user.userid)), status: { $nin: POOL_DEAD_STATUSES } } : { ...scope, parentLicenseId: null, status: { $nin: POOL_DEAD_STATUSES } } },
      { $group: { _id: null, pools: { $sum: 1 }, total: { $sum: "$totalUnits" }, allocated: { $sum: "$allocatedUnits" }, remaining: { $sum: "$remainingUnits" } } },
    ]),
  ]);

  // Revenue and partner rankings: organization owner / platform admin only
  let revenue = null;
  let partners = null;
  if (!isPartner) {
    const txnMatch = { status: { $in: ["SUCCESS", "PAYMENT_VERIFIED", "REFUNDED", "REFUND_INITIATED"] }, amount: { $gt: 0 }, createdAt: { $gte: sixMonthsAgo } };
    if (scope.tenantId) txnMatch.tenantId = scope.tenantId;
    revenue = (await Transaction.aggregate([
      { $match: txnMatch },
      { $group: { _id: { y: { $year: { date: "$createdAt", timezone: tz } }, m: { $month: { date: "$createdAt", timezone: tz } } }, gross: { $sum: "$amount" }, refunded: { $sum: { $cond: [{ $eq: ["$status", "REFUNDED"] }, "$amount", 0] } } } },
      { $sort: { "_id.y": 1, "_id.m": 1 } },
    ])).map((r) => ({ month: `${r._id.y}-${String(r._id.m).padStart(2, "0")}`, net: Math.round((r.gross - r.refunded) * 100) / 100 }));
  }
  // Partner leaderboard: for the organization, distributors/CPs by active customers; for a distributor, their channel partners
  const leaderboardOwners = isPartner && role === "distributor" ? await User.find({ parentDistributor: req.user.userid, role: "channel_partner" }).select("_id").lean() : null;
  if (!isPartner || leaderboardOwners) {
    const allocatorFilter = leaderboardOwners ? { "pl.ownerUserId": { $in: leaderboardOwners.map((u) => u._id) } } : {};
    partners = await License.aggregate([
      ...customerActive,
      { $lookup: { from: "licenses", localField: "parentLicenseId", foreignField: "_id", as: "pl", pipeline: [{ $project: { ownerUserId: 1 } }] } },
      ...(leaderboardOwners ? [{ $match: allocatorFilter }] : []),
      { $group: { _id: { $first: "$pl.ownerUserId" }, n: { $sum: 1 } } },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u", pipeline: [{ $project: { name: 1, role: 1 } }] } },
      { $match: { "u.role": { $in: PARTNER_ROLES } } },
      { $project: { name: { $first: "$u.name" }, role: { $first: "$u.role" }, n: 1 } },
      { $sort: { n: -1 } },
      { $limit: 8 },
    ]);
  }

  const counts = Object.fromEntries(statusCounts.map((s) => [s._id, s.n]));
  const expiringBy = Object.fromEntries(expiring.map((e) => [e._id, e.n]));
  const monthKey = (r) => `${r._id.y}-${String(r._id.m).padStart(2, "0")}`;
  res.status(200).json({
    success: true,
    scope: isPartner ? "network" : role === "admin" && !scope.tenantId ? "platform" : "organization",
    kpis: {
      activeLicenses: counts.active || 0,
      activeCustomers: customers[0]?.n || 0,
      expiring30: (expiringBy["0-7 days"] || 0) + (expiringBy["8-30 days"] || 0),
      expiring7: expiringBy["0-7 days"] || 0,
      stockRemaining: stockTotals[0]?.remaining || 0,
      newThisMonth: monthlyNew.find((r) => monthKey(r) === thisMonth)?.n || 0,
      newLastMonth: monthlyNew.find((r) => monthKey(r) === lastMonth)?.n || 0,
      revenueThisMonth: revenue ? revenue.find((r) => r.month === thisMonth)?.net || 0 : null,
      revenueLastMonth: revenue ? revenue.find((r) => r.month === lastMonth)?.net || 0 : null,
    },
    months,
    stockTotals: { pools: stockTotals[0]?.pools || 0, total: stockTotals[0]?.total || 0, allocated: stockTotals[0]?.allocated || 0, remaining: stockTotals[0]?.remaining || 0 },
    generatedAt: now,
    byStatus: Object.entries(counts).map(([name, value]) => ({ name, value })),
    byProduct: byProduct.map((p) => ({ id: String(p._id), name: p.name, value: p.n })),
    expiry: ["0-7 days", "8-30 days", "31-60 days", "61-90 days"].map((name) => ({ name, value: expiringBy[name] || 0 })),
    byZone: zones.map((z) => ({ name: z._id, value: z.n })),
    byState: states.map((s) => ({ name: nameOf(s._id) || "Not set", code: s._id || null, value: s.n })),
    // Every month in the range, zero when nothing happened
    monthlyNew: monthKeys.map((month) => ({ month, value: monthlyNew.find((r) => monthKey(r) === month)?.n || 0 })),
    revenue: revenue ? monthKeys.map((month) => ({ month, net: revenue.find((r) => r.month === month)?.net || 0 })) : null,
    partners: partners ? partners.map((p) => ({ id: p._id ? String(p._id) : null, name: p.name, role: p.role, value: p.n })) : null,
    stock: stock.map((s) => ({ id: String(s._id), product: s.product, plan: s.plan, total: s.total, allocated: s.allocated, remaining: s.remaining })),
    expiringSoon: soon.map((l) => ({ id: String(l._id), licenseKey: l.licenseKey, endDate: l.endDate, owner: l.owner, email: l.email, product: l.product })),
    recent: recent.map((l) => ({ id: String(l._id), licenseKey: l.licenseKey, status: l.status, createdAt: l.createdAt, owner: l.owner, role: l.role, product: l.product })),
  });
});

// GET /api/reports/product-setup -> per product, what's left before an application can go live
export const productSetup = catchAsync(async (req, res) => {
  if (PARTNER_ROLES.includes(req.user.role)) throw new ApiError(403, "Product setup is for the organization owner");
  const m = (name) => mongoose.model(name);
  const products = await m("product").find().select("name productId isActive createdAt").sort({ createdAt: 1 }).lean();
  const ids = products.map((p) => p._id);
  const [registries, plans, pools, keys, hooks, seen] = await Promise.all([
    m("featureregistry").find({ productId: { $in: ids } }).select("productId features").lean(),
    m("LicenseType").aggregate([{ $match: { productId: { $in: ids } } }, { $group: { _id: "$productId", n: { $sum: 1 } } }]),
    License.aggregate([
      { $match: { productId: { $in: ids }, parentLicenseId: null, status: { $nin: POOL_DEAD_STATUSES } } },
      { $group: { _id: "$productId", pools: { $sum: 1 }, remaining: { $sum: "$remainingUnits" } } },
    ]),
    m("ApiKey").find({ revokedAt: null }).select("productId lastUsedAt").lean(),
    m("WebhookEndpoint").find({ enabled: true }).select("productIds").lean(),
    License.aggregate([{ $match: { productId: { $in: ids }, lastSeenAt: { $ne: null } } }, { $group: { _id: "$productId", last: { $max: "$lastSeenAt" } } }]),
  ]);
  const by = (rows, key = "_id") => new Map(rows.map((r) => [String(r[key]), r]));
  const planBy = by(plans);
  const poolBy = by(pools);
  const seenBy = by(seen);
  const registryBy = new Map(registries.map((r) => [String(r.productId), r]));

  const rows = products.map((p) => {
    const id = String(p._id);
    const productKeys = keys.filter((k) => !k.productId || String(k.productId) === id);
    const steps = [
      { key: "features", label: "Define features", done: (registryBy.get(id)?.features || []).length > 0, to: "/licenseType" },
      { key: "plans", label: "Create plans", done: (planBy.get(id)?.n || 0) > 0, to: "/licenseType" },
      { key: "pool", label: "Add a license pool with stock", done: (poolBy.get(id)?.remaining || 0) > 0, to: "/create-license" },
      { key: "apiKey", label: "Create an API key", done: productKeys.length > 0, to: "/api-keys" },
      { key: "webhook", label: "Add a webhook (optional)", done: hooks.some((h) => !h.productIds?.length || h.productIds.some((x) => String(x) === id)), to: "/developers", optional: true },
      { key: "connected", label: "First API call from the app", done: !!seenBy.get(id) || productKeys.some((k) => k.lastUsedAt), to: "/developers" },
    ];
    const required = steps.filter((s) => !s.optional);
    return {
      id,
      name: p.name,
      code: p.productId || null,
      active: p.isActive !== false,
      steps,
      progress: Math.round((required.filter((s) => s.done).length / required.length) * 100),
      lastSeenAt: seenBy.get(id)?.last || null,
      poolUnitsRemaining: poolBy.get(id)?.remaining || 0,
    };
  });
  res.status(200).json({ success: true, products: rows });
});

// GET /api/reports/summary?productId=&organizationId=&months=12
export const reportSummary = catchAsync(async (req, res) => {
  if (PARTNER_ROLES.includes(req.user.role)) throw new ApiError(403, "Reports are for the organization owner");
  const base = {};
  const productId = req.query.productId ? oid(req.query.productId) : null;
  if (req.query.productId && !productId) throw new ApiError(400, "Invalid productId");
  if (productId) base.productId = productId;
  if (req.query.organizationId) {
    if (req.user.role !== "admin") throw new ApiError(403, "Only the platform admin can filter by organization");
    base.tenantId = oid(req.query.organizationId);
    if (!base.tenantId) throw new ApiError(400, "Invalid organizationId");
  }
  const months = Math.min(Math.max(Number(req.query.months) || 12, 1), 36);
  const now = new Date();
  const since = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
  const in90 = new Date(now.getTime() + 90 * DAY);
  const last90 = new Date(now.getTime() - 90 * DAY);

  // Payments: filter through the license, as transactions are tied to the pool they were bought from
  const txnMatch = { status: { $in: ["SUCCESS", "PAYMENT_VERIFIED", "REFUNDED", "REFUND_INITIATED"] }, amount: { $gt: 0 }, createdAt: { $gte: since } };
  if (base.tenantId) txnMatch.tenantId = base.tenantId;
  const productLicenseIds = productId ? await License.find({ productId }).distinct("_id") : null;
  if (productLicenseIds) txnMatch.licenseId = { $in: productLicenseIds };

  const [statusCounts, expiring, revenue, byProduct, partners, utilization, pools, renewalStats, customers] = await Promise.all([
    License.aggregate([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    License.aggregate([
      { $match: { ...base, status: "active", endDate: { $gte: now, $lte: in90 } } },
      { $project: { bucket: { $switch: { branches: [
        { case: { $lte: ["$endDate", new Date(now.getTime() + 7 * DAY)] }, then: "7" },
        { case: { $lte: ["$endDate", new Date(now.getTime() + 30 * DAY)] }, then: "30" },
        { case: { $lte: ["$endDate", new Date(now.getTime() + 60 * DAY)] }, then: "60" },
      ], default: "90" } } } },
      { $group: { _id: "$bucket", n: { $sum: 1 } } },
    ]),
    Transaction.aggregate([
      { $match: txnMatch },
      { $group: {
        _id: { y: { $year: "$createdAt" }, m: { $month: "$createdAt" } },
        gross: { $sum: { $cond: [{ $in: ["$status", ["SUCCESS", "PAYMENT_VERIFIED", "REFUNDED", "REFUND_INITIATED"]] }, "$amount", 0] } },
        refunded: { $sum: { $cond: [{ $eq: ["$status", "REFUNDED"] }, "$amount", 0] } },
        gst: { $sum: "$gstAmount" },
        count: { $sum: 1 },
        renewals: { $sum: { $cond: ["$isRenewal", 1, 0] } },
      } },
      { $sort: { "_id.y": 1, "_id.m": 1 } },
    ]),
    License.aggregate([
      { $match: { ...base, parentLicenseId: { $ne: null } } },
      { $group: { _id: "$productId", active: { $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] } }, total: { $sum: 1 } } },
      { $lookup: { from: "products", localField: "_id", foreignField: "_id", as: "p", pipeline: [{ $project: { name: 1 } }] } },
      { $project: { name: { $first: "$p.name" }, active: 1, total: 1 } },
      { $sort: { active: -1 } },
    ]),
    // Partners by active customer licenses they allocated directly
    License.aggregate([
      { $match: { ...base, status: "active", parentLicenseId: { $ne: null } } },
      { $lookup: { from: "users", localField: "ownerUserId", foreignField: "_id", as: "o", pipeline: [{ $project: { role: 1 } }] } },
      { $match: { "o.role": "customer" } },
      { $lookup: { from: "licenses", localField: "parentLicenseId", foreignField: "_id", as: "pl", pipeline: [{ $project: { ownerUserId: 1 } }] } },
      { $group: { _id: { $first: "$pl.ownerUserId" }, customers: { $sum: 1 } } },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u", pipeline: [{ $project: { name: 1, email: 1, role: 1 } }] } },
      { $match: { "u.role": { $in: PARTNER_ROLES } } },
      { $project: { name: { $first: "$u.name" }, email: { $first: "$u.email" }, role: { $first: "$u.role" }, customers: 1 } },
      { $sort: { customers: -1 } },
      { $limit: 10 },
    ]),
    License.aggregate([
      { $match: { ...base, status: "active", parentLicenseId: { $ne: null } } },
      { $project: {
        limit: { $ifNull: ["$maxLimits.user-limit", { $ifNull: ["$maxLimits.users", null] }] },
        used: { $ifNull: ["$usage.user-limit", { $ifNull: ["$usage.users", 0] }] },
      } },
      { $match: { limit: { $gt: 0 } } },
      { $project: { pct: { $divide: ["$used", "$limit"] } } },
      { $group: { _id: null, avg: { $avg: "$pct" }, nearLimit: { $sum: { $cond: [{ $gte: ["$pct", 0.9] }, 1, 0] } }, measured: { $sum: 1 } } },
    ]),
    License.aggregate([
      { $match: { ...base, parentLicenseId: null, status: { $nin: POOL_DEAD_STATUSES } } },
      { $lookup: { from: "products", localField: "productId", foreignField: "_id", as: "p", pipeline: [{ $project: { name: 1 } }] } },
      { $lookup: { from: "licensetypes", localField: "licenseTypeId", foreignField: "_id", as: "t", pipeline: [{ $project: { name: 1 } }] } },
      { $project: { product: { $first: "$p.name" }, plan: { $first: "$t.name" }, totalUnits: 1, allocatedUnits: 1, remainingUnits: 1, endDate: 1 } },
      { $sort: { remainingUnits: 1 } },
      { $limit: 50 },
    ]),
    License.aggregate([
      { $match: { ...base, parentLicenseId: { $ne: null }, endDate: { $gte: last90, $lte: now }, status: { $in: ["renewed", "expired"] } } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    License.aggregate([
      { $match: { ...base, status: "active", parentLicenseId: { $ne: null } } },
      { $lookup: { from: "users", localField: "ownerUserId", foreignField: "_id", as: "o", pipeline: [{ $project: { role: 1 } }] } },
      { $match: { "o.role": "customer" } },
      { $group: { _id: "$ownerUserId" } },
      { $count: "n" },
    ]),
  ]);

  const countsBy = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.n]));
  const renewal = countsBy(renewalStats);
  const renewalDue = (renewal.renewed || 0) + (renewal.expired || 0);
  const u = utilization[0];
  res.status(200).json({
    success: true,
    generatedAt: now.toISOString(),
    licenses: { byStatus: countsBy(statusCounts), activeCustomers: customers[0]?.n || 0 },
    expiring: { within7: countsBy(expiring)["7"] || 0, within30: countsBy(expiring)["30"] || 0, within60: countsBy(expiring)["60"] || 0, within90: countsBy(expiring)["90"] || 0 },
    renewalRate90d: renewalDue ? Math.round(((renewal.renewed || 0) / renewalDue) * 100) : null,
    revenue: revenue.map((r) => ({
      month: `${r._id.y}-${String(r._id.m).padStart(2, "0")}`,
      gross: Math.round(r.gross * 100) / 100,
      refunded: Math.round(r.refunded * 100) / 100,
      net: Math.round((r.gross - r.refunded) * 100) / 100,
      gst: Math.round(r.gst * 100) / 100,
      payments: r.count,
      renewals: r.renewals,
    })),
    products: byProduct.map((p) => ({ id: String(p._id), name: p.name || "Unknown", active: p.active, total: p.total })),
    topPartners: partners.map((p) => ({ id: String(p._id), name: p.name, email: p.email, role: p.role, activeCustomers: p.customers })),
    utilization: u ? { averageUserLimitUsedPct: Math.round(u.avg * 100), licensesNearLimit: u.nearLimit, measured: u.measured } : { averageUserLimitUsedPct: null, licensesNearLimit: 0, measured: 0 },
    pools: pools.map((p) => ({
      id: String(p._id), product: p.product, plan: p.plan, total: p.totalUnits, allocated: p.allocatedUnits, remaining: p.remainingUnits,
      lowStock: p.totalUnits > 0 && p.remainingUnits / p.totalUnits < 0.1, endDate: p.endDate,
    })),
  });
});

// GET /api/reports/partners?q=&role=&organizationId=&status=&format=csv
export const partnerOverview = catchAsync(async (req, res) => {
  if (PARTNER_ROLES.includes(req.user.role)) throw new ApiError(403, "Partner overview is for the organization owner");
  const filter = { role: { $in: PARTNER_ROLES } };
  const roles = asList(req.query.role);
  if (roles.length) {
    if (roles.some((r) => !PARTNER_ROLES.includes(r))) throw new ApiError(400, "role must be distributor or channel_partner");
    filter.role = { $in: roles };
  }
  if (req.query.status === "active") filter.isDeleted = { $ne: true };
  if (req.query.status === "deactivated") filter.isDeleted = true;
  if (req.query.organizationId) {
    if (req.user.role !== "admin") throw new ApiError(403, "Only the platform admin can filter by organization");
    filter.tenantId = oid(req.query.organizationId);
    if (!filter.tenantId) throw new ApiError(400, "Invalid organizationId");
  }
  const text = String(req.query.q || "").trim().slice(0, 100);
  if (text) {
    const rx = { $regex: escapeRegex(text), $options: "i" };
    filter.$or = [{ name: rx }, { email: rx }, { orgName: rx }];
  }
  if (req.query.zone) {
    if (!ZONES.includes(req.query.zone) && req.query.zone !== "Unknown") throw new ApiError(400, "Unknown zone");
    filter.stateCode = req.query.zone === "Unknown" ? { $in: [null, ""] } : { $in: stateCodesInZone(req.query.zone) };
  }
  const partners = await User.find(filter).select("name email orgName role tenantId parentDistributor isDeleted createdAt stateCode").sort({ createdAt: -1 }).limit(1000).lean();
  const ids = partners.map((p) => p._id);

  const [held, children] = await Promise.all([
    // Pools the partner holds
    License.aggregate([
      { $match: { ownerUserId: { $in: ids }, status: { $nin: POOL_DEAD_STATUSES } } },
      { $group: { _id: "$ownerUserId", total: { $sum: "$totalUnits" }, allocated: { $sum: "$allocatedUnits" }, remaining: { $sum: "$remainingUnits" }, pools: { $sum: 1 } } },
    ]),
    // Licenses they allocated, split by recipient role
    License.aggregate([
      { $match: { parentLicenseId: { $ne: null } } },
      { $lookup: { from: "licenses", localField: "parentLicenseId", foreignField: "_id", as: "pl", pipeline: [{ $project: { ownerUserId: 1 } }] } },
      { $match: { "pl.ownerUserId": { $in: ids } } },
      { $lookup: { from: "users", localField: "ownerUserId", foreignField: "_id", as: "o", pipeline: [{ $project: { role: 1 } }] } },
      { $group: {
        _id: { $first: "$pl.ownerUserId" },
        activeCustomers: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "active"] }, { $eq: [{ $first: "$o.role" }, "customer"] }] }, 1, 0] } },
        channelPartners: { $addToSet: { $cond: [{ $eq: [{ $first: "$o.role" }, "channel_partner"] }, "$ownerUserId", "$$REMOVE"] } },
        expiringIn30: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "active"] }, { $lte: ["$endDate", new Date(Date.now() + 30 * DAY)] }] }, 1, 0] } },
        lastAllocationAt: { $max: "$createdAt" },
      } },
    ]),
  ]);

  const heldBy = new Map(held.map((h) => [String(h._id), h]));
  const childBy = new Map(children.map((c) => [String(c._id), c]));
  const orgNames = req.user.role === "admin"
    ? new Map((await mongoose.connection.db.collection("organizations").find({ _id: { $in: [...new Set(partners.map((p) => String(p.tenantId)))].map((i) => new ObjectId(i)) } }, { projection: { name: 1 } }).toArray()).map((o) => [String(o._id), o.name]))
    : null;
  const nameById = new Map(partners.map((p) => [String(p._id), p.name]));

  const rows = partners.map((p) => {
    const h = heldBy.get(String(p._id));
    const c = childBy.get(String(p._id));
    return {
      id: String(p._id),
      name: p.name,
      email: p.email,
      company: p.orgName || null,
      role: p.role,
      state: stateName(p.stateCode),
      zone: zoneOf(p.stateCode),
      status: p.isDeleted ? "deactivated" : "active",
      distributor: p.parentDistributor ? { id: String(p.parentDistributor), name: nameById.get(String(p.parentDistributor)) || null } : null,
      organization: orgNames ? { id: String(p.tenantId), name: orgNames.get(String(p.tenantId)) || null } : undefined,
      units: { total: h?.total || 0, allocated: h?.allocated || 0, remaining: h?.remaining || 0, pools: h?.pools || 0 },
      activeCustomers: c?.activeCustomers || 0,
      channelPartners: c?.channelPartners?.length || 0,
      expiringIn30: c?.expiringIn30 || 0,
      lastAllocationAt: c?.lastAllocationAt || null,
      joinedAt: p.createdAt,
    };
  });

  if (req.query.format === "csv") {
    const header = ["Name", "Email", "Company", "Role", "Status", "Distributor", "Organization", "Units total", "Units allocated", "Units remaining", "Active customers", "Channel partners", "Expiring in 30 days", "Last allocation", "Joined"];
    const lines = rows.map((r) => [r.name, r.email, r.company, r.role, r.status, r.distributor?.name || "", r.organization?.name || "", r.units.total, r.units.allocated, r.units.remaining, r.activeCustomers, r.channelPartners, r.expiringIn30, day(r.lastAllocationAt), day(r.joinedAt)]);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename=partners-${new Date().toISOString().slice(0, 10)}.csv`);
    return res.status(200).send(`﻿${toCsv(header, lines)}`);
  }
  res.status(200).json({
    success: true,
    partners: rows,
    totals: {
      distributors: rows.filter((r) => r.role === "distributor").length,
      channelPartners: rows.filter((r) => r.role === "channel_partner").length,
      activeCustomers: rows.reduce((n, r) => n + r.activeCustomers, 0),
      unitsRemaining: rows.reduce((n, r) => n + r.units.remaining, 0),
    },
  });
});
