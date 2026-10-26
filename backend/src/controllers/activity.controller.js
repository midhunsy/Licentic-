import mongoose from "mongoose";
import AuditLog from "../models/auditLog.model.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/ApiError.js";

/**
 * GET /api/activity — the activity log for whoever is signed in:
 *   platform admin   every organization (optionally ?tenantId=)
 *   organization     its whole organization (staff need the Settings section)
 *   distributor      themselves, their channel partners and their customers
 *   channel partner  themselves and their customers
 *   customer         their own account
 * Filters: q (license key, person, product… or action), category (action prefix, e.g. "license."),
 * outcome (success|failed), source (action|request), userId (by or about a person), entityId,
 * actorId, from, to; page, limit. ?format=csv downloads up to 5,000 matching rows.
 */
const ORG_ROLES = ["admin", "company"];
const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);

const buildFilter = (req) => {
  const { role, userid } = req.user;
  const and = [];
  if (!ORG_ROLES.includes(role)) and.push({ visibleTo: oid(userid) });
  if (role === "admin" && oid(req.query.tenantId)) and.push({ tenantId: oid(req.query.tenantId) });

  if (req.query.category) {
    // One or more action prefixes, comma-separated ("api_key.,webhook.")
    const prefixes = String(req.query.category).split(",").map((p) => p.trim()).filter(Boolean).slice(0, 8);
    and.push({ $or: prefixes.map((p) => ({ action: new RegExp(`^${escape(p.slice(0, 40))}`) })) });
  }
  if (req.query.q) {
    const re = new RegExp(escape(String(req.query.q).trim().slice(0, 100)), "i");
    and.push({ $or: [{ entityLabel: re }, { action: re }] });
  }
  if (["success", "failed"].includes(req.query.outcome)) and.push({ outcome: req.query.outcome });
  if (["action", "request"].includes(req.query.source)) and.push({ source: req.query.source });
  if (oid(req.query.actorId)) and.push({ actorId: oid(req.query.actorId) });
  if (oid(req.query.entityId)) and.push({ entityId: oid(req.query.entityId) });
  if (oid(req.query.userId)) {
    const u = oid(req.query.userId);
    and.push({ $or: [{ actorId: u }, { entityId: u }, { visibleTo: u }] });
  }
  const range = {};
  for (const [key, op] of [["from", "$gte"], ["to", "$lte"]]) {
    if (!req.query[key]) continue;
    const d = new Date(req.query[key]);
    if (Number.isNaN(d.getTime())) throw new ApiError(400, `${key} is not a valid date`);
    if (key === "to" && /^\d{4}-\d{2}-\d{2}$/.test(req.query[key])) d.setHours(23, 59, 59, 999);
    range[op] = d;
  }
  if (Object.keys(range).length) and.push({ createdAt: range });
  return and.length ? { $and: and } : {};
};

// Partners and customers see what happened to them, not other people's IPs or internal fields
const present = (entry, viewer) => {
  const orgView = ORG_ROLES.includes(viewer.role);
  const own = String(entry.actorId?._id || entry.actorId || "") === String(viewer.userid);
  const actor = entry.actorId
    ? { id: entry.actorId._id, name: entry.actorId.name, role: entry.actorId.role, ...(orgView || own ? { email: entry.actorId.email } : {}) }
    : null;
  return {
    id: entry._id,
    at: entry.createdAt,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    entityLabel: entry.entityLabel,
    outcome: entry.outcome || "success",
    source: entry.source || "action",
    actor,
    actorRole: entry.actorRole,
    ...(orgView || own ? { ip: entry.ip, userAgent: entry.userAgent } : {}),
    ...(orgView ? { before: entry.before, after: entry.after, meta: entry.meta, route: entry.route, statusCode: entry.statusCode, requestId: entry.requestId, tenantId: entry.tenantId } : {}),
  };
};

const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const listActivity = catchAsync(async (req, res) => {
  const filter = buildFilter(req);

  if (req.query.format === "csv") {
    const rows = await AuditLog.find(filter).populate("actorId", "name email role").sort({ createdAt: -1 }).limit(5000).lean();
    const head = ["Date (IST)", "Action", "About", "Outcome", "By", "Role", "IP"];
    const lines = rows.map((r) => {
      const e = present(r, req.user);
      return [
        new Date(e.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        e.action,
        e.entityLabel || e.entityType,
        e.outcome,
        e.actor ? `${e.actor.name}${e.actor.email ? ` <${e.actor.email}>` : ""}` : e.actorRole || "system",
        e.actor?.role || e.actorRole || "",
        e.ip || "",
      ].map(csvCell).join(",");
    });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="activity-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.send([head.join(","), ...lines].join("\n"));
  }

  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 25));
  const [total, rows] = await Promise.all([
    AuditLog.countDocuments(filter),
    AuditLog.find(filter).populate("actorId", "name email role").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
  ]);

  sendResponse(res, 200, "Activity fetched", {
    scope: req.user.role === "admin" ? "platform" : req.user.role === "company" ? "organization" : req.user.role === "customer" ? "account" : "network",
    entries: rows.map((r) => present(r, req.user)),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});
