import mongoose from "mongoose";
import User from "../models/user.model.js";
import Product from "../models/product.model.js";
import Organization from "../models/organization.model.js";
import { CommissionSettings, CommissionEntry, CommissionPayout } from "../models/commission.model.js";
import {
  PARTNER_ROLES,
  getSettings,
  rateFor,
  partnerTotals,
  createPayout,
  recalculate,
  stageOf,
} from "../services/commission.service.js";
import { getWalletSettings, canUseWallet, postEntry } from "../services/wallet.service.js";
import { recordAudit } from "../services/audit.service.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { round2 } from "../services/pricing.service.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/ApiError.js";

/**
 * Partner commissions.
 *   organization (and staff with Payments)   settings, overview, earnings, payouts for its partners
 *   platform admin                           the same across every organization (?tenantId= for one)
 *   distributor / channel partner            GET /me: what they earned, what's waiting, what was paid
 */
const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const PAYOUT_METHODS = ["bank_transfer", "upi", "cheque", "cash", "other", "wallet"];
const KINDS = ["sale", "renewal", "upgrade", "seats", "refund"];

// The organization a request acts on: the caller's own, or (platform admin) the one named
const tenantOf = (req, { required = true } = {}) => {
  if (req.user.role === "admin") {
    const t = oid(req.query.tenantId || req.body?.tenantId);
    if (!t && required) throw new ApiError(400, "Choose an organization (tenantId)");
    return t;
  }
  return oid(req.user.tenantId);
};

// Platform admin reads across organizations, so tenant scoping is lifted for them
const scoped = (req, fn) => (req.user.role === "admin" ? withoutTenantScope(fn) : fn());

const percent = (v, label) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new ApiError(400, `${label} must be between 0 and 100`);
  return round2(n);
};

const publicSettings = (s) => ({
  enabled: !!s.enabled,
  defaultRates: { distributor: s.defaultRates?.distributor || 0, channel_partner: s.defaultRates?.channel_partner || 0 },
  earnOn: s.earnOn,
  holdDays: s.holdDays,
  tdsRate: s.tdsRate,
  productRates: (s.productRates || []).map((r) => ({ productId: r.productId, distributor: r.distributor ?? null, channel_partner: r.channel_partner ?? null })),
  partnerRates: (s.partnerRates || []).map((r) => ({ partnerId: r.partnerId, productId: r.productId || null, rate: r.rate })),
  updatedAt: s.updatedAt || null,
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
export const getCommissionSettings = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req);
  const settings = await getSettings(tenantId);
  const [products, partners] = await withoutTenantScope(() =>
    Promise.all([
      Product.find({ tenantId, isDeleted: { $ne: true } }).select("name").sort({ name: 1 }).lean(),
      User.find({ tenantId, role: { $in: PARTNER_ROLES }, isDeleted: { $ne: true } }).select("name email role parentDistributor").sort({ name: 1 }).lean(),
    ])
  );
  sendResponse(res, 200, "Commission settings", {
    settings: publicSettings(settings),
    products: products.map((p) => ({ id: p._id, name: p.name })),
    partners: partners.map((p) => ({ id: p._id, name: p.name, email: p.email, role: p.role, parentDistributor: p.parentDistributor || null })),
  });
});

export const updateCommissionSettings = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req);
  const body = req.body || {};
  const before = await getSettings(tenantId);

  const holdDays = body.holdDays === undefined ? before.holdDays : Number(body.holdDays);
  if (!Number.isInteger(holdDays) || holdDays < 0 || holdDays > 365) throw new ApiError(400, "Hold period must be 0 to 365 days");
  const tdsRate = body.tdsRate === undefined ? before.tdsRate : Number(body.tdsRate);
  if (!Number.isFinite(tdsRate) || tdsRate < 0 || tdsRate > 30) throw new ApiError(400, "TDS must be between 0 and 30%");

  const defaultRates = {
    distributor: percent(body.defaultRates?.distributor ?? before.defaultRates.distributor, "Distributor rate") || 0,
    channel_partner: percent(body.defaultRates?.channel_partner ?? before.defaultRates.channel_partner, "Channel partner rate") || 0,
  };
  const earnOn = {
    renewal: body.earnOn?.renewal === undefined ? before.earnOn.renewal : !!body.earnOn.renewal,
    upgrade: body.earnOn?.upgrade === undefined ? before.earnOn.upgrade : !!body.earnOn.upgrade,
    seats: body.earnOn?.seats === undefined ? before.earnOn.seats : !!body.earnOn.seats,
  };

  // Product and partner overrides must belong to this organization
  let productRates = before.productRates;
  if (Array.isArray(body.productRates)) {
    if (body.productRates.length > 500) throw new ApiError(400, "Too many product rates");
    const ids = [...new Set(body.productRates.map((r) => String(r.productId)))];
    const known = await withoutTenantScope(() => Product.find({ _id: { $in: ids.filter(oid) }, tenantId }).select("_id").lean());
    if (known.length !== ids.length) throw new ApiError(400, "A product rate names a product that isn't in this organization");
    const seen = new Set();
    productRates = body.productRates
      .map((r) => ({ productId: oid(r.productId), distributor: percent(r.distributor, "Product distributor rate"), channel_partner: percent(r.channel_partner, "Product channel partner rate") }))
      .filter((r) => (r.distributor !== null || r.channel_partner !== null) && !seen.has(String(r.productId)) && seen.add(String(r.productId)));
  }

  let partnerRates = before.partnerRates;
  if (Array.isArray(body.partnerRates)) {
    if (body.partnerRates.length > 2000) throw new ApiError(400, "Too many partner rates");
    const partnerIds = [...new Set(body.partnerRates.map((r) => String(r.partnerId)))];
    const productIds = [...new Set(body.partnerRates.filter((r) => r.productId).map((r) => String(r.productId)))];
    const [partners, products] = await withoutTenantScope(() =>
      Promise.all([
        User.find({ _id: { $in: partnerIds.filter(oid) }, tenantId, role: { $in: PARTNER_ROLES } }).select("_id").lean(),
        Product.find({ _id: { $in: productIds.filter(oid) }, tenantId }).select("_id").lean(),
      ])
    );
    if (partners.length !== partnerIds.length) throw new ApiError(400, "A partner rate names someone who isn't a partner in this organization");
    if (products.length !== productIds.length) throw new ApiError(400, "A partner rate names a product that isn't in this organization");
    const seen = new Set();
    partnerRates = [];
    for (const r of body.partnerRates) {
      const rate = percent(r.rate, "Partner rate");
      if (rate === null) continue;
      const key = `${r.partnerId}:${r.productId || "*"}`;
      if (seen.has(key)) continue;
      seen.add(key);
      partnerRates.push({ partnerId: oid(r.partnerId), productId: r.productId ? oid(r.productId) : null, rate });
    }
  }

  const next = {
    enabled: body.enabled === undefined ? !!before.enabled : !!body.enabled,
    defaultRates,
    earnOn,
    holdDays,
    tdsRate: round2(tdsRate),
    productRates,
    partnerRates,
    updatedBy: req.user.staff?.id || req.user.userid,
  };
  const saved = await withoutTenantScope(() =>
    CommissionSettings.findOneAndUpdate({ tenantId }, { $set: { ...next, tenantId } }, { upsert: true, new: true, runValidators: true }).lean()
  );

  await recordAudit({
    action: "commission.settings_updated",
    entityType: "commission_settings",
    entityId: saved._id,
    tenantId,
    entityLabel: "Commission rates",
    before: publicSettings(before),
    after: publicSettings(saved),
  });
  sendResponse(res, 200, "Commission settings saved", { settings: publicSettings(saved) });
});

// ---------------------------------------------------------------------------
// Overview: who earned how much
// ---------------------------------------------------------------------------
export const commissionOverview = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req, { required: false });
  const now = new Date();
  const match = tenantId ? { tenantId } : {};
  if (req.query.from || req.query.to) {
    match.earnedAt = {};
    if (req.query.from) match.earnedAt.$gte = new Date(req.query.from);
    if (req.query.to) match.earnedAt.$lte = new Date(`${req.query.to}T23:59:59.999`);
    if (Object.values(match.earnedAt).some((d) => Number.isNaN(d.getTime()))) throw new ApiError(400, "Invalid date range");
  }

  const result = await scoped(req, async () => {
    const rows = await partnerTotals(match, now);
    // Every partner in the organization is listed, even before their first earning
    const partnerFilter = tenantId
      ? { tenantId, role: { $in: PARTNER_ROLES }, isDeleted: { $ne: true } }
      : { _id: { $in: rows.map((r) => r.partnerId) } };
    const [partners, monthly, byProduct, orgs, settings] = await Promise.all([
      withoutTenantScope(() => User.find(partnerFilter).select("name email role parentDistributor tenantId isActive").lean()),
      CommissionEntry.aggregate([
        { $match: { ...match, status: { $ne: "reversed" }, earnedAt: { $gte: new Date(now.getFullYear(), now.getMonth() - 11, 1), ...(match.earnedAt || {}) } } },
        {
          $group: {
            _id: { y: { $year: { date: "$earnedAt", timezone: "Asia/Kolkata" } }, m: { $month: { date: "$earnedAt", timezone: "Asia/Kolkata" } } },
            earned: { $sum: { $cond: [{ $gt: ["$amount", 0] }, "$amount", 0] } },
            refunds: { $sum: { $cond: [{ $lt: ["$amount", 0] }, "$amount", 0] } },
          },
        },
        { $sort: { "_id.y": 1, "_id.m": 1 } },
      ]),
      CommissionEntry.aggregate([
        { $match: { ...match, status: { $ne: "reversed" } } },
        { $group: { _id: "$productId", earned: { $sum: "$amount" }, sales: { $sum: { $cond: [{ $ne: ["$kind", "refund"] }, 1, 0] } } } },
        { $sort: { earned: -1 } },
        { $limit: 10 },
      ]),
      tenantId ? [] : withoutTenantScope(() => Organization.find({ _id: { $in: [...new Set(rows.map((r) => String(r.tenantId)))] } }).select("name").lean()),
      tenantId ? getSettings(tenantId) : null,
    ]);
    const products = await withoutTenantScope(() => Product.find({ _id: { $in: byProduct.map((p) => p._id).filter(Boolean) } }).select("name").lean());
    return { rows, partners, monthly, byProduct, products, orgs, settings };
  });

  const { rows, partners, monthly, byProduct, products, orgs, settings } = result;
  const byId = new Map(rows.map((r) => [String(r.partnerId), r]));
  const orgName = new Map(orgs.map((o) => [String(o._id), o.name]));
  const productName = new Map(products.map((p) => [String(p._id), p.name]));
  const empty = { earned: 0, refunds: 0, cancelled: 0, waiting: 0, payable: 0, paid: 0, sales: 0, salesValue: 0, lastAt: null };

  const list = partners.map((p) => {
    const t = byId.get(String(p._id)) || empty;
    const rate = settings ? rateFor(settings, p._id, p.role, null) : null;
    return {
      partner: { id: p._id, name: p.name, email: p.email, role: p.role, parentDistributor: p.parentDistributor || null, active: p.isActive !== false },
      organization: tenantId ? null : { id: p.tenantId, name: orgName.get(String(p.tenantId)) || "—" },
      ...t,
      partnerId: undefined,
      tenantId: undefined,
      role: undefined,
      net: round2(t.earned + t.refunds),
      rate: rate ? { value: rate.rate, source: rate.source } : null,
    };
  });
  list.sort((a, b) => b.net - a.net || String(a.partner.name).localeCompare(String(b.partner.name)));

  const sum = (key) => round2(list.reduce((s, r) => s + (r[key] || 0), 0));
  sendResponse(res, 200, "Commission overview", {
    scope: tenantId ? "organization" : "platform",
    settings: settings ? publicSettings(settings) : null,
    totals: {
      earned: sum("earned"),
      refunds: sum("refunds"),
      net: sum("net"),
      waiting: sum("waiting"),
      payable: sum("payable"),
      paid: sum("paid"),
      salesValue: sum("salesValue"),
      partners: list.length,
      earningPartners: list.filter((r) => r.earned > 0).length,
    },
    partners: list,
    monthly: monthly.map((m) => ({ month: `${m._id.y}-${String(m._id.m).padStart(2, "0")}`, earned: round2(m.earned), refunds: round2(m.refunds) })),
    byProduct: byProduct.map((p) => ({ productId: p._id, name: productName.get(String(p._id)) || "—", earned: round2(p.earned), sales: p.sales })),
    ...(tenantId
      ? {}
      : {
          organizations: Object.values(
            list.reduce((acc, r) => {
              const key = String(r.organization.id);
              acc[key] ||= { id: r.organization.id, name: r.organization.name, partners: 0, net: 0, payable: 0, paid: 0 };
              acc[key].partners += 1;
              acc[key].net = round2(acc[key].net + r.net);
              acc[key].payable = round2(acc[key].payable + r.payable);
              acc[key].paid = round2(acc[key].paid + r.paid);
              return acc;
            }, {})
          ).sort((a, b) => b.net - a.net),
        }),
  });
});

// ---------------------------------------------------------------------------
// Earnings lines
// ---------------------------------------------------------------------------
const entryFilter = (req, { partnerId, tenantId }) => {
  const now = new Date();
  const f = {};
  if (tenantId) f.tenantId = tenantId;
  if (partnerId) f.partnerId = partnerId;
  const stage = req.query.stage || req.query.status;
  if (stage === "waiting") Object.assign(f, { status: "accrued", availableAt: { $gt: now } });
  else if (stage === "payable") Object.assign(f, { status: "accrued", availableAt: { $lte: now } });
  else if (["paid", "reversed"].includes(stage)) f.status = stage;
  if (KINDS.includes(req.query.kind)) f.kind = req.query.kind;
  if (oid(req.query.payoutId)) f.payoutId = oid(req.query.payoutId);
  if (req.query.from || req.query.to) {
    f.earnedAt = {};
    if (req.query.from) f.earnedAt.$gte = new Date(req.query.from);
    if (req.query.to) f.earnedAt.$lte = new Date(`${req.query.to}T23:59:59.999`);
    if (Object.values(f.earnedAt).some((d) => Number.isNaN(d.getTime()))) throw new ApiError(400, "Invalid date range");
  }
  return f;
};

const presentEntry = (e, { forPartner = false } = {}) => ({
  id: e._id,
  at: e.earnedAt || e.createdAt,
  kind: e.kind,
  stage: stageOf(e),
  availableAt: e.availableAt,
  partner: forPartner ? undefined : e.partnerId ? { id: e.partnerId._id, name: e.partnerId.name, email: e.partnerId.email, role: e.partnerRole } : null,
  customer: e.customerId ? { id: e.customerId._id, name: e.customerId.name, ...(forPartner ? {} : { email: e.customerId.email }) } : null,
  product: e.productId ? { id: e.productId._id, name: e.productId.name } : null,
  planName: e.planName,
  invoiceNumber: e.invoiceNumber,
  licenseKey: e.licenseId?.licenseKey || null,
  baseAmount: e.baseAmount,
  rate: e.rate,
  rateSource: forPartner ? undefined : e.rateSource,
  amount: e.amount,
  payoutId: e.payoutId || null,
  note: e.note,
  transactionId: forPartner ? undefined : e.transactionId,
});

const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const sendEntries = async (req, res, filter, { forPartner = false } = {}) => {
  const populate = (q) =>
    q
      .populate("partnerId", "name email")
      .populate("customerId", "name email")
      .populate("productId", "name")
      .populate("licenseId", "licenseKey");

  if (req.query.format === "csv") {
    const rows = await populate(CommissionEntry.find(filter).sort({ earnedAt: -1, _id: -1 }).limit(10000)).lean();
    const head = ["Date (IST)", ...(forPartner ? [] : ["Partner", "Partner email", "Role"]), "Type", "Status", "Customer", ...(forPartner ? [] : ["Customer email"]), "Product", "Plan", "Invoice", "Sale value (ex GST)", "Rate %", "Commission", "Payable from"];
    const lines = rows.map((r) => {
      const e = presentEntry(r, { forPartner });
      return [
        new Date(e.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        ...(forPartner ? [] : [e.partner?.name, e.partner?.email, e.partner?.role]),
        e.kind,
        e.stage,
        e.customer?.name,
        ...(forPartner ? [] : [e.customer?.email]),
        e.product?.name,
        e.planName,
        e.invoiceNumber,
        e.baseAmount,
        e.rate,
        e.amount,
        new Date(e.availableAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }),
      ].map(csvCell).join(",");
    });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="commissions-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.send([head.join(","), ...lines].join("\n"));
  }

  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 25));
  const [total, rows] = await Promise.all([
    CommissionEntry.countDocuments(filter),
    populate(CommissionEntry.find(filter).sort({ earnedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit)).lean(),
  ]);
  sendResponse(res, 200, "Commission entries", {
    entries: rows.map((r) => presentEntry(r, { forPartner })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
};

export const listCommissionEntries = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req, { required: false });
  const filter = entryFilter(req, { tenantId, partnerId: oid(req.query.partnerId) });
  await scoped(req, () => sendEntries(req, res, filter));
});

// ---------------------------------------------------------------------------
// Payouts
// ---------------------------------------------------------------------------
const presentPayout = (p, { forPartner = false } = {}) => ({
  id: p._id,
  partner: forPartner ? undefined : p.partnerId ? { id: p.partnerId._id, name: p.partnerId.name, email: p.partnerId.email, role: p.partnerId.role } : null,
  gross: p.gross,
  tdsRate: p.tdsRate,
  tds: p.tds,
  net: p.net,
  method: p.method,
  reference: p.reference,
  note: p.note,
  paidAt: p.paidAt,
  lines: p.entryIds?.length || 0,
  recordedBy: forPartner ? undefined : p.createdBy ? { id: p.createdBy._id, name: p.createdBy.name } : null,
  tenantId: forPartner ? undefined : p.tenantId,
});

export const listPayouts = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req, { required: false });
  const filter = {};
  if (tenantId) filter.tenantId = tenantId;
  if (oid(req.query.partnerId)) filter.partnerId = oid(req.query.partnerId);
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 25));
  const [total, rows] = await scoped(req, () =>
    Promise.all([
      CommissionPayout.countDocuments(filter),
      CommissionPayout.find(filter).populate("partnerId", "name email role").populate("createdBy", "name").sort({ paidAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ])
  );
  sendResponse(res, 200, "Payouts", { payouts: rows.map((p) => presentPayout(p)), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
});

export const recordPayout = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req);
  const { partnerId, entryIds, reference, method = "bank_transfer", note, paidAt } = req.body || {};
  if (!oid(partnerId)) throw new ApiError(400, "Choose the partner being paid");
  if (!PAYOUT_METHODS.includes(method)) throw new ApiError(400, "Unknown payment method");
  const toWallet = method === "wallet"; // credited to the partner's wallet, so there's no bank reference
  const ref = toWallet ? `WALLET-${Date.now()}` : String(reference || "").trim();
  if (ref.length < 3 || ref.length > 100) throw new ApiError(400, "Enter the bank / UPI reference (UTR) for this payment");
  const when = paidAt ? new Date(paidAt) : new Date();
  if (Number.isNaN(when.getTime()) || when > new Date(Date.now() + 60 * 1000)) throw new ApiError(400, "Payment date can't be in the future");
  if (entryIds !== undefined && (!Array.isArray(entryIds) || entryIds.some((id) => !oid(id)))) throw new ApiError(400, "entryIds must be a list of earning ids");

  const partner = await withoutTenantScope(() => User.findOne({ _id: partnerId, tenantId, role: { $in: PARTNER_ROLES } }).select("name email role").lean());
  if (!partner) throw new ApiError(404, "Partner not found in this organization");
  if (toWallet && !canUseWallet(await getWalletSettings(tenantId), partner._id)) {
    throw new ApiError(400, "This partner has no wallet. Turn wallets on for them first.");
  }

  const payout = await withoutTenantScope(() =>
    createPayout({
      tenantId,
      partnerId: partner._id,
      entryIds: entryIds?.map(oid),
      reference: ref,
      method,
      note: note ? String(note).slice(0, 500) : null,
      paidAt: when,
      createdBy: req.user.staff?.id || req.user.userid,
      onPaid: toWallet
        ? (paid, session) =>
            postEntry({ tenantId, partner, type: "margin", amount: paid.net, key: `margin:${paid._id}`, payoutId: paid._id, note: "Commission credited to wallet", createdBy: req.user.staff?.id || req.user.userid, session })
        : undefined,
    })
  );

  await recordAudit({
    action: "commission.payout_recorded",
    entityType: "commission_payout",
    entityId: payout._id,
    tenantId,
    entityLabel: `${partner.name} · ${ref}`,
    after: { partnerId: partner._id, gross: payout.gross, tds: payout.tds, net: payout.net, method, reference: ref, lines: payout.entryIds.length },
    subjectUserIds: [partner._id],
  });
  sendResponse(res, 201, `Payout of ₹${payout.net.toLocaleString("en-IN")} recorded for ${partner.name}`, {
    payout: presentPayout({ ...payout.toObject(), partnerId: partner, createdBy: null }),
  });
});

export const recalculateCommissions = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req);
  const settings = await getSettings(tenantId);
  if (!settings.enabled) throw new ApiError(400, "Turn commissions on first");
  const from = req.body?.from ? new Date(req.body.from) : null;
  const to = req.body?.to ? new Date(`${req.body.to}T23:59:59.999`) : null;
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) throw new ApiError(400, "Invalid date range");
  const result = await recalculate(tenantId, { from, to });
  await recordAudit({ action: "commission.recalculated", entityType: "commission_settings", tenantId, entityLabel: "Past payments", meta: { from, to, ...result } });
  sendResponse(res, 200, result.created ? `Added ${result.created} earning${result.created === 1 ? "" : "s"} from past payments` : "No missing earnings found", result);
});

// ---------------------------------------------------------------------------
// Partner's own earnings
// ---------------------------------------------------------------------------
export const myCommissions = catchAsync(async (req, res) => {
  const partnerId = oid(req.user.userid);
  const tenantId = oid(req.user.tenantId);

  if (req.query.view === "entries" || req.query.format === "csv") {
    return sendEntries(req, res, entryFilter(req, { partnerId, tenantId }), { forPartner: true });
  }

  const [settings, me, products] = await Promise.all([
    getSettings(tenantId),
    User.findById(partnerId).select("role").lean(),
    withoutTenantScope(() => Product.find({ tenantId, isDeleted: { $ne: true } }).select("name").sort({ name: 1 }).lean()),
  ]);
  const [totals] = await partnerTotals({ partnerId, tenantId });
  const [received] = await CommissionPayout.aggregate([
    { $match: { partnerId, tenantId } },
    { $group: { _id: null, net: { $sum: "$net" }, tds: { $sum: "$tds" } } },
  ]);
  const [recent, payouts] = await Promise.all([
    CommissionEntry.find({ partnerId, tenantId })
      .populate("customerId", "name")
      .populate("productId", "name")
      .populate("licenseId", "licenseKey")
      .sort({ earnedAt: -1, _id: -1 })
      .limit(10)
      .lean(),
    CommissionPayout.find({ partnerId, tenantId }).sort({ paidAt: -1 }).limit(20).lean(),
  ]);
  const t = totals || { earned: 0, refunds: 0, waiting: 0, payable: 0, paid: 0, sales: 0, salesValue: 0 };

  sendResponse(res, 200, "Your earnings", {
    enabled: !!settings.enabled,
    holdDays: settings.holdDays,
    tdsRate: settings.tdsRate,
    earnOn: settings.earnOn,
    totals: {
      earned: t.earned,
      refunds: t.refunds,
      net: round2(t.earned + t.refunds),
      waiting: t.waiting,
      payable: t.payable,
      paid: t.paid,
      received: round2(received?.net || 0),
      tdsDeducted: round2(received?.tds || 0),
      sales: t.sales,
      salesValue: t.salesValue,
    },
    rates: settings.enabled ? products.map((p) => ({ productId: p._id, name: p.name, rate: rateFor(settings, partnerId, me?.role, p._id).rate })) : [],
    recent: recent.map((e) => presentEntry(e, { forPartner: true })),
    payouts: payouts.map((p) => presentPayout(p, { forPartner: true })),
  });
});
