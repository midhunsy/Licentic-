import mongoose from "mongoose";
import User from "../models/user.model.js";
import License from "../models/license.model.js";
import LicenseType from "../models/licenseType.model.js";
import Transaction from "../models/transaction.model.js";
import { WalletSettings, Wallet, WalletEntry } from "../models/wallet.model.js";
import {
  getWalletSettings,
  discountFor,
  creditLimitFor,
  canUseWallet,
  fundedByDistributor,
  cpDiscountFromDistributor,
  priceActivation,
  quoteTopUp,
  priceCredit,
  balanceOf,
  postEntry,
  reserveUnit,
} from "../services/wallet.service.js";
import { priceForCycle, getPlanUserLimit, BILLING_CYCLES, GST_RATE, round2, toPaise } from "../services/pricing.service.js";
import SalesPerson from "../models/salesPerson.model.js";
import { issueInvoice } from "../services/gst.service.js";
import { recordAudit } from "../services/audit.service.js";
import { emitLicenseEvent } from "../services/webhook.service.js";
import { sendWalletLowBalanceEmail } from "../services/email/email.service.js";
import { allocationHandler } from "./license/allocation.controller.js";
import { razorpay } from "./payment/shared.js";
import { calculateUpgradeCredit } from "../utils/planComparison.js";
import { quoteExtraUsers, applyExtraUsers } from "../services/seats.service.js";
import { licenseUnderPartner } from "../services/partnerScope.service.js";
import { withTransaction, afterCommit } from "../utils/transaction.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/ApiError.js";
import logger from "../config/logger.config.js";

/**
 * Partner wallets (prepaid credit).
 *   organization (and staff with Payments)  terms, every partner's balance, bank top-ups, corrections
 *   platform admin                          the same, across organizations (?tenantId= for one)
 *   distributor / channel partner           their balance, top-ups, activating customers from credit
 */
const PARTNER_ROLES = ["distributor", "channel_partner"];
const OFFLINE_METHODS = ["bank_transfer", "upi", "cheque", "cash", "other"];
const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const actorId = (req) => req.user.staff?.id || req.user.userid;

const tenantOf = (req, { required = true } = {}) => {
  if (req.user.role === "admin") {
    const t = oid(req.query.tenantId || req.body?.tenantId);
    if (!t && required) throw new ApiError(400, "Choose an organization (tenantId)");
    return t;
  }
  return oid(req.user.tenantId);
};

const publicSettings = (s) => ({
  enabled: !!s.enabled,
  scope: s.scope,
  partnerIds: s.partnerIds || [],
  defaultDiscount: s.defaultDiscount,
  minTopUp: s.minTopUp,
  topUpMultiple: s.topUpMultiple,
  reversalDays: s.reversalDays,
  lowBalance: s.lowBalance,
  partnerTerms: (s.partnerTerms || []).map((t) => ({ partnerId: t.partnerId, discount: t.discount ?? null, creditLimit: t.creditLimit || 0 })),
  cpFunding: s.cpFunding || "distributor",
  volumeTiers: (s.volumeTiers || []).map((t) => ({ minUsers: t.minUsers, discount: t.discount })),
  bonusMonths: s.bonusMonths,
  updatedAt: s.updatedAt || null,
});

const DAY = 24 * 60 * 60 * 1000;
const undoable = (e, reversalDays) =>
  ["activation", "renewal"].includes(e.type) && !e.reversedAt && Date.now() - new Date(e.createdAt).getTime() <= reversalDays * DAY;

const presentEntry = (e, { forPartner = false, reversalDays } = {}) => ({
  id: e._id,
  at: e.createdAt,
  type: e.type,
  amount: e.amount,
  balanceAfter: e.balanceAfter,
  partner: forPartner ? undefined : e.partnerId ? { id: e.partnerId._id, name: e.partnerId.name, email: e.partnerId.email } : null,
  customer: e.customerId ? { id: e.customerId._id, name: e.customerId.name } : null,
  product: e.productId ? { id: e.productId._id, name: e.productId.name } : null,
  planName: e.planName,
  billingCycle: e.billingCycle,
  licenseKey: e.licenseId?.licenseKey || null,
  reference: e.reference,
  note: e.note,
  transactionId: e.transactionId,
  reversedAt: e.reversedAt,
  users: e.users ?? null,
  salesPerson: e.salesPersonId ? { id: e.salesPersonId._id, name: e.salesPersonId.name } : null,
  counterparty: e.counterpartyId ? { id: e.counterpartyId._id, name: e.counterpartyId.name } : null,
  transferId: e.transferId || null,
  transfer: e.transfer?.price != null ? e.transfer : null,
  renewedBeforeExpiry: e.renewedBeforeExpiry ?? null,
  ...(reversalDays === undefined ? {} : { canUndo: undoable(e, reversalDays) }),
});

const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const sendEntries = async (req, res, filter, { forPartner = false, reversalDays } = {}) => {
  const populate = (q) =>
    q
      .populate("partnerId", "name email")
      .populate("customerId", "name")
      .populate("productId", "name")
      .populate("licenseId", "licenseKey")
      .populate("salesPersonId", "name")
      .populate("counterpartyId", "name");
  if (req.query.format === "csv") {
    const rows = await populate(WalletEntry.find(filter).sort({ createdAt: -1 }).limit(10000)).lean();
    const head = ["Date (IST)", ...(forPartner ? [] : ["Partner"]), "Type", "Customer / partner", "Product", "Plan", "Users", "Sales person", "Comment", "Reference", "Amount", "Balance after"];
    const lines = rows.map((r) => {
      const e = presentEntry(r, { forPartner });
      return [
        new Date(e.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        ...(forPartner ? [] : [e.partner?.name]),
        e.type,
        e.customer?.name || e.counterparty?.name,
        e.product?.name,
        e.planName,
        e.users,
        e.salesPerson?.name,
        e.note,
        e.reference,
        e.amount,
        e.balanceAfter,
      ].map(csvCell).join(",");
    });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="wallet-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.send([head.join(","), ...lines].join("\n"));
  }
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 25));
  const [total, rows] = await Promise.all([
    WalletEntry.countDocuments(filter),
    populate(WalletEntry.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)).lean(),
  ]);
  sendResponse(res, 200, "Wallet statement", {
    entries: rows.map((r) => presentEntry(r, { forPartner, reversalDays })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
};

const entryFilter = (req, base) => {
  const f = { ...base };
  if (req.query.type) f.type = String(req.query.type);
  if (oid(req.query.salesPersonId)) f.salesPersonId = oid(req.query.salesPersonId);
  const from = req.query.from && !Number.isNaN(Date.parse(req.query.from)) ? new Date(req.query.from) : null;
  const to = req.query.to && !Number.isNaN(Date.parse(req.query.to)) ? new Date(req.query.to) : null;
  if (from || to) f.createdAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  return f;
};

// ---------------------------------------------------------------------------
// Organization: terms and oversight
// ---------------------------------------------------------------------------
export const getSettings = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req);
  const [settings, partners] = await Promise.all([
    getWalletSettings(tenantId),
    withoutTenantScope(() => User.find({ tenantId, role: { $in: PARTNER_ROLES }, isDeleted: { $ne: true } }).select("name email role").sort({ name: 1 }).lean()),
  ]);
  sendResponse(res, 200, "Wallet settings", {
    settings: publicSettings(settings),
    partners: partners.map((p) => ({ id: p._id, name: p.name, email: p.email, role: p.role })),
  });
});

const number = (v, label, { min = 0, max = Infinity, integer = false } = {}) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) throw new ApiError(400, `${label} must be ${integer ? "a whole number " : ""}from ${min}${max === Infinity ? " up" : ` to ${max}`}`);
  return n;
};

export const updateSettings = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req);
  const body = req.body || {};
  const before = await getWalletSettings(tenantId);

  const next = {
    enabled: body.enabled === undefined ? !!before.enabled : !!body.enabled,
    scope: body.scope === undefined ? before.scope : body.scope,
    defaultDiscount: {
      distributor: number(body.defaultDiscount?.distributor ?? before.defaultDiscount.distributor, "Distributor discount", { max: 100 }),
      channel_partner: number(body.defaultDiscount?.channel_partner ?? before.defaultDiscount.channel_partner, "Channel partner discount", { max: 100 }),
    },
    minTopUp: number(body.minTopUp ?? before.minTopUp, "Minimum top-up", { min: 1 }),
    topUpMultiple: number(body.topUpMultiple ?? before.topUpMultiple, "Top-up multiple", { min: 1 }),
    reversalDays: number(body.reversalDays ?? before.reversalDays, "Days to undo an activation", { max: 90, integer: true }),
    lowBalance: number(body.lowBalance ?? before.lowBalance, "Low-balance warning"),
    cpFunding: body.cpFunding === undefined ? before.cpFunding : body.cpFunding,
    bonusMonths: Object.fromEntries(
      BILLING_CYCLES.map((c) => [c, number(body.bonusMonths?.[c] ?? before.bonusMonths?.[c] ?? 0, `Bonus months (${c})`, { max: 12, integer: true })])
    ),
    updatedBy: actorId(req),
  };
  if (!["all", "selected"].includes(next.scope)) throw new ApiError(400, "scope must be all or selected");
  if (!["distributor", "direct"].includes(next.cpFunding)) throw new ApiError(400, "cpFunding must be distributor or direct");
  const tiers = Array.isArray(body.volumeTiers) ? body.volumeTiers : before.volumeTiers || [];
  if (tiers.length > 10) throw new ApiError(400, "At most 10 volume tiers");
  next.volumeTiers = tiers
    .map((t) => ({ minUsers: number(t.minUsers, "Tier: from users", { min: 2, max: 100000, integer: true }), discount: number(t.discount, "Tier discount", { max: 90 }) }))
    .sort((a, b) => a.minUsers - b.minUsers);
  if (new Set(next.volumeTiers.map((t) => t.minUsers)).size !== next.volumeTiers.length) throw new ApiError(400, "Two volume tiers start at the same number of users");

  const partnerIds = Array.isArray(body.partnerIds) ? [...new Set(body.partnerIds.map(String))] : (before.partnerIds || []).map(String);
  const terms = Array.isArray(body.partnerTerms) ? body.partnerTerms : before.partnerTerms || [];
  const named = [...new Set([...partnerIds, ...terms.map((t) => String(t.partnerId))])];
  const known = await withoutTenantScope(() => User.countDocuments({ _id: { $in: named.filter(oid) }, tenantId, role: { $in: PARTNER_ROLES } }));
  if (known !== named.length) throw new ApiError(400, "Someone named here isn't a partner in this organization");

  next.partnerIds = partnerIds.map(oid);
  const seen = new Set();
  next.partnerTerms = [];
  for (const t of terms) {
    const key = String(t.partnerId);
    if (seen.has(key)) throw new ApiError(400, "A partner is listed twice");
    seen.add(key);
    next.partnerTerms.push({
      partnerId: oid(t.partnerId),
      discount: t.discount === null || t.discount === undefined || t.discount === "" ? null : number(t.discount, "Partner discount", { max: 100 }),
      creditLimit: number(t.creditLimit || 0, "Credit limit"),
    });
  }

  const saved = await withoutTenantScope(() => WalletSettings.findOneAndUpdate({ tenantId }, { $set: { ...next, tenantId } }, { upsert: true, new: true, runValidators: true }).lean());
  await recordAudit({ action: "wallet.settings_updated", entityType: "wallet_settings", entityId: saved._id, tenantId, entityLabel: "Wallet terms", before: publicSettings(before), after: publicSettings(saved) });
  sendResponse(res, 200, "Wallet settings saved", { settings: publicSettings(saved) });
});

// GET /api/wallet/overview — every partner's balance, and what they bought and spent
export const walletOverview = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req, { required: false });
  const match = tenantId ? { tenantId } : {};

  const [flows, wallets, partners] = await Promise.all([
    WalletEntry.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$partnerId",
          bought: { $sum: { $cond: [{ $eq: ["$type", "topup"] }, "$amount", 0] } },
          spent: { $sum: { $cond: [{ $in: ["$type", ["activation", "renewal", "upgrade", "seats"]] }, { $multiply: ["$amount", -1] }, 0] } },
          reversed: { $sum: { $cond: [{ $eq: ["$type", "reversal"] }, "$amount", 0] } },
          activations: { $sum: { $cond: [{ $and: [{ $in: ["$type", ["activation", "renewal", "upgrade"]] }, { $eq: ["$reversedAt", null] }] }, 1, 0] } },
          received: { $sum: { $cond: [{ $eq: ["$type", "transfer_in"] }, "$amount", 0] } },
          transferred: { $sum: { $cond: [{ $eq: ["$type", "transfer_out"] }, { $multiply: ["$amount", -1] }, 0] } },
          backIn: { $sum: { $cond: [{ $and: [{ $eq: ["$type", "transfer_back"] }, { $gt: ["$amount", 0] }] }, "$amount", 0] } },
          backOut: { $sum: { $cond: [{ $and: [{ $eq: ["$type", "transfer_back"] }, { $lt: ["$amount", 0] }] }, "$amount", 0] } },
          lastAt: { $max: "$createdAt" },
        },
      },
    ]),
    Wallet.find(match).lean(),
    withoutTenantScope(() => User.find({ ...match, role: { $in: PARTNER_ROLES }, isDeleted: { $ne: true } }).select("name email role tenantId").sort({ name: 1 }).lean()),
  ]);

  const flowOf = new Map(flows.map((f) => [String(f._id), f]));
  const balanceOfPartner = new Map(wallets.map((w) => [String(w.partnerId), round2(w.balancePaise / 100)]));
  const settings = tenantId ? await getWalletSettings(tenantId) : null;

  const rows = partners
    .map((p) => {
      const f = flowOf.get(String(p._id)) || {};
      return {
        partner: { id: p._id, name: p.name, email: p.email, role: p.role, tenantId: p.tenantId },
        balance: balanceOfPartner.get(String(p._id)) || 0,
        bought: round2(f.bought || 0),
        // Credit moved inside the network: received from a distributor, or passed on to channel partners
        received: round2((f.received || 0) + (f.backOut || 0)),
        transferred: round2((f.transferred || 0) - (f.backIn || 0)),
        spent: round2((f.spent || 0) - (f.reversed || 0)),
        activations: f.activations || 0,
        lastAt: f.lastAt || null,
        ...(settings ? { discount: discountFor(settings, p), creditLimit: creditLimitFor(settings, p._id), allowed: canUseWallet(settings, p._id) } : {}),
      };
    })
    .filter((r) => tenantId || r.balance || r.bought || r.received)
    .sort((a, b) => b.balance - a.balance || String(a.partner.name).localeCompare(String(b.partner.name)));

  const sum = (key) => round2(rows.reduce((s, r) => s + (r[key] || 0), 0));
  sendResponse(res, 200, "Wallet overview", {
    scope: tenantId ? "organization" : "platform",
    settings: settings ? publicSettings(settings) : null,
    totals: { balance: sum("balance"), bought: sum("bought"), spent: sum("spent"), activations: rows.reduce((s, r) => s + r.activations, 0), partners: rows.length },
    partners: rows,
  });
});

export const listEntries = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req, { required: false });
  const base = tenantId ? { tenantId } : {};
  if (oid(req.query.partnerId)) base.partnerId = oid(req.query.partnerId);
  await sendEntries(req, res, entryFilter(req, base));
});

// POST /api/wallet/record-payment — a partner paid by bank; their credit and GST invoice follow
export const recordBankTopUp = withTransaction(async (req, res, next, session) => {
  const tenantId = tenantOf(req);
  const { partnerId, credit, method = "bank_transfer", note } = req.body || {};
  const reference = String(req.body?.reference || "").trim();
  if (reference.length < 3 || reference.length > 100) throw new ApiError(400, "Enter the bank reference (UTR or cheque number)");
  if (!OFFLINE_METHODS.includes(method)) throw new ApiError(400, "Unknown payment method");

  const partner = await User.findOne({ _id: oid(partnerId), tenantId, role: { $in: PARTNER_ROLES } }).select("name role").session(session).lean();
  if (!partner) throw new ApiError(404, "Partner not found in this organization");

  const settings = await getWalletSettings(tenantId);
  const quote = priceCredit(number(credit, "Credit", { min: 1 }), discountFor(settings, partner));
  const [transaction] = await Transaction.create(
    [
      {
        tenantId,
        userId: partner._id,
        transactionType: "WALLET_TOPUP",
        transactionId: reference,
        paymentMethod: method,
        amount: quote.total,
        subtotal: quote.subtotal,
        gstAmount: quote.gst,
        currency: "INR",
        status: "SUCCESS",
        invoiceDate: new Date(),
        notes: { wallet: { credit: quote.credit, discount: quote.discount, role: partner.role, offline: true } },
      },
    ],
    { session }
  );
  await issueInvoice(transaction, session);
  await transaction.save({ session });
  const entry = await postEntry({
    tenantId,
    partner,
    type: "topup",
    amount: quote.credit,
    key: `topup:${transaction._id}`,
    transactionId: transaction._id,
    reference,
    note: note ? String(note).slice(0, 300) : `Paid by ${method.replace("_", " ")}`,
    createdBy: actorId(req),
    session,
  });
  await recordAudit({ action: "wallet.topup_recorded", entityType: "wallet", entityId: partner._id, tenantId, entityLabel: `${partner.name} · ${reference}`, after: { ...quote, reference, invoiceNumber: transaction.invoiceNumber }, subjectUserIds: [partner._id] });
  sendResponse(res, 201, `₹${quote.credit.toLocaleString("en-IN")} of credit added for ${partner.name}`, { quote, balance: entry.balanceAfter, transactionId: transaction._id, invoiceNumber: transaction.invoiceNumber });
});

// POST /api/wallet/adjust — a correction with a reason (no invoice)
export const adjustWallet = withTransaction(async (req, res, next, session) => {
  const tenantId = tenantOf(req);
  const { partnerId, reason } = req.body || {};
  const amount = round2(Number(req.body?.amount));
  if (!Number.isFinite(amount) || amount === 0) throw new ApiError(400, "Enter the amount to add or take off");
  const why = String(reason || "").trim();
  if (why.length < 5) throw new ApiError(400, "Give a reason (at least 5 characters)");
  const partner = await User.findOne({ _id: oid(partnerId), tenantId, role: { $in: PARTNER_ROLES } }).select("name role").session(session).lean();
  if (!partner) throw new ApiError(404, "Partner not found in this organization");

  const entry = await postEntry({
    tenantId,
    partner,
    type: "adjustment",
    amount,
    key: `adjustment:${new mongoose.Types.ObjectId()}`,
    note: why.slice(0, 300),
    createdBy: actorId(req),
    session,
  });
  await recordAudit({ action: "wallet.adjusted", entityType: "wallet", entityId: partner._id, tenantId, entityLabel: partner.name, after: { amount, reason: why }, subjectUserIds: [partner._id] });
  sendResponse(res, 201, "Wallet corrected", { balance: entry.balanceAfter });
});

// ---------------------------------------------------------------------------
// Partner: balance, top-ups, activating customers
// ---------------------------------------------------------------------------
const loadPartner = async (req, session = null) => {
  const tenantId = oid(req.user.tenantId);
  const settings = await getWalletSettings(tenantId);
  if (!canUseWallet(settings, req.user.userid)) throw new ApiError(403, "Wallets aren't turned on for your account yet");
  const partner = await User.findById(req.user.userid).select("name email role parentDistributor").session(session).lean();
  return { tenantId, settings, partner };
};

export const myWallet = catchAsync(async (req, res) => {
  const partnerId = oid(req.user.userid);
  const tenantId = oid(req.user.tenantId);
  const settings = await getWalletSettings(tenantId);
  const allowed = canUseWallet(settings, partnerId);
  const partner = await User.findById(partnerId).select("role parentDistributor").lean();
  const balance = await balanceOf(tenantId, partnerId);
  // A channel partner under a distributor gets credit from that distributor, at the distributor's terms
  let fundedBy = null;
  let discount = discountFor(settings, { _id: partnerId, role: partner.role });
  if (allowed && fundedByDistributor(settings, partner)) {
    const [dist, ownWallet] = await Promise.all([
      User.findById(partner.parentDistributor).select("name email role").lean(),
      Wallet.findOne({ tenantId, partnerId }).lean(),
    ]);
    if (dist) {
      fundedBy = { id: dist._id, name: dist.name, email: dist.email };
      discount = cpDiscountFromDistributor(settings, dist, ownWallet);
    }
  }
  sendResponse(res, 200, "Your wallet", {
    enabled: allowed,
    balance,
    role: partner.role,
    ...(allowed
      ? {
          fundedBy,
          canTopUp: !fundedBy,
          volumeTiers: settings.volumeTiers || [],
          bonusMonths: settings.bonusMonths,
          discount,
          creditLimit: creditLimitFor(settings, partnerId),
          minTopUp: settings.minTopUp,
          topUpMultiple: settings.topUpMultiple,
          reversalDays: settings.reversalDays,
          lowBalance: settings.lowBalance,
          gstRate: Math.round(GST_RATE * 100),
        }
      : {}),
  });
});

export const myEntries = catchAsync(async (req, res) => {
  const tenantId = oid(req.user.tenantId);
  const { reversalDays } = await getWalletSettings(tenantId);
  await sendEntries(req, res, entryFilter(req, { tenantId, partnerId: oid(req.user.userid) }), { forPartner: true, reversalDays });
});

// GET /api/wallet/catalog — plans a partner can activate, with what each costs in credit
export const walletCatalog = catchAsync(async (req, res) => {
  const { tenantId, settings } = await loadPartner(req);
  const [plans, pools] = await Promise.all([
    LicenseType.find({ tenantId }).select("name price discountConfig productId features").populate("productId", "name").sort({ name: 1 }).lean(),
    License.find({ tenantId, parentLicenseId: null, remainingUnits: { $gte: 1 }, endDate: { $gt: new Date() }, status: { $nin: ["revoked", "suspended", "expired"] } }).select("licenseTypeId").lean(),
  ]);
  const inStock = new Set(pools.map((p) => String(p.licenseTypeId)));
  sendResponse(res, 200, "Plans", {
    plans: plans
      .filter((p) => p.productId && (p.price?.amount || 0) > 0 && inStock.has(String(p._id)))
      .map((p) => ({
        id: p._id,
        name: p.name,
        product: { id: p.productId._id, name: p.productId.name },
        users: getPlanUserLimit(p),
        cost: Object.fromEntries(BILLING_CYCLES.map((c) => [c, priceForCycle(p, c).subtotal])),
        // Each user beyond the plan's own costs the same per user (before any volume discount)
        perUser: Object.fromEntries(BILLING_CYCLES.map((c) => [c, priceForCycle(p, c, 1).subtotal])),
      })),
    volumeTiers: settings.volumeTiers || [],
    bonusMonths: settings.bonusMonths,
  });
});

// POST /api/wallet/top-up — { credit } starts a Razorpay payment; the webhook adds the credit
export const startTopUp = catchAsync(async (req, res) => {
  const { tenantId, settings, partner } = await loadPartner(req);
  if (fundedByDistributor(settings, partner)) {
    const dist = await User.findById(partner.parentDistributor).select("name").lean();
    throw new ApiError(403, `Your wallet credit comes from your distributor${dist ? `, ${dist.name}` : ""}. Ask them to transfer credit to you.`);
  }
  const quote = quoteTopUp(settings, partner, req.body?.credit);

  const transaction = await Transaction.create({
    tenantId,
    userId: partner._id,
    transactionType: "WALLET_TOPUP",
    amount: quote.total,
    subtotal: quote.subtotal,
    gstAmount: quote.gst,
    currency: "INR",
    status: "PENDING",
    notes: { wallet: { credit: quote.credit, discount: quote.discount, role: partner.role } },
  });
  try {
    const order = await razorpay.orders.create({
      amount: toPaise(quote.total),
      currency: "INR",
      receipt: `wallet_${transaction._id}`,
      notes: { transactionId: String(transaction._id), purpose: "wallet_topup" },
    });
    transaction.orderId = order.id;
    await transaction.save();
    await recordAudit({ action: "wallet.topup_started", entityType: "wallet", entityId: partner._id, tenantId, entityLabel: partner.name, after: quote, subjectUserIds: [partner._id] });
    sendResponse(res, 201, "Top-up started", {
      key: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: quote.total,
      amountInPaise: toPaise(quote.total),
      currency: "INR",
      transactionId: transaction._id,
      quote,
    });
  } catch (err) {
    transaction.status = "FAILED";
    transaction.failureReason = `Razorpay order creation failed: ${err.message || err.error?.description}`;
    await transaction.save();
    throw new ApiError(502, "Could not start the payment. Please try again.");
  }
});

/**
 * POST /api/wallet/activate — { customerId, licenseTypeId, billingCycle }
 * Runs the normal allocation (a new license; a customer who already has an active license for the
 * product is refused) from the partner's wallet pool, and charges the plan's list price to the wallet in
 * the same database transaction. Not enough credit rolls the whole thing back.
 */
export const activateCustomer = withTransaction(async (req, res, next, session) => {
  const { tenantId, settings, partner } = await loadPartner(req, session);
  const { customerId, licenseTypeId, billingCycle, salesPersonId } = req.body || {};
  const comment = req.body?.note ? String(req.body.note).trim().slice(0, 300) : "";
  if (!oid(customerId)) throw new ApiError(400, "Choose the customer");
  if (!oid(licenseTypeId)) throw new ApiError(400, "Choose a plan");
  if (!BILLING_CYCLES.includes(billingCycle)) throw new ApiError(400, `billingCycle must be one of: ${BILLING_CYCLES.join(", ")}`);

  const [plan, customer] = await Promise.all([
    LicenseType.findOne({ _id: licenseTypeId, tenantId }).session(session),
    User.findOne({ _id: customerId, tenantId, role: "customer", isDeleted: { $ne: true } }).select("name email").session(session).lean(),
  ]);
  if (!plan) throw new ApiError(404, "Plan not found");
  if (!customer) throw new ApiError(404, "Customer not found");
  // How many users (devices): the plan's own, or more at the same price per user
  const planUsers = getPlanUserLimit(plan);
  const users = req.body?.users === undefined || req.body?.users === null || req.body?.users === "" ? planUsers : Number(req.body.users);
  if (!Number.isInteger(users) || users < planUsers || users > 100000) throw new ApiError(400, `Users must be a whole number from ${planUsers} (the plan's own) up`);
  const price = priceActivation({ settings, plan, billingCycle, users, planUsers });
  const listPrice = price.amount;
  if (!(listPrice > 0)) throw new ApiError(400, "This plan is free and needs no credit");
  let salesPerson = null;
  if (salesPersonId) {
    salesPerson = oid(salesPersonId) ? await SalesPerson.findOne({ _id: salesPersonId, ownerId: partner._id, active: true }).select("name").session(session).lean() : null;
    if (!salesPerson) throw new ApiError(400, "Choose one of your own active sales people");
  }

  const pool = await reserveUnit({ tenantId, partner, licenseTypeId: plan._id, session });

  res.locals.onAllocated = async ({ childLicense, childStatus, isUpgrade, existingLicense, parent }) => {
    const type = isUpgrade ? "upgrade" : childStatus === "queued" ? "renewal" : "activation";
    // A renewal arranged while the old license still runs counts as "before expiry"
    const renewedBeforeExpiry = type === "renewal" && existingLicense?.endDate ? new Date(existingLicense.endDate) > new Date() : null;
    // Upgrading: the unused part of the old plan comes off, as at checkout, down to 10% of the price
    const credit = isUpgrade ? calculateUpgradeCredit(existingLicense).creditAmount : 0;
    const amount = round2(Math.max(listPrice - credit, listPrice * 0.1));

    const entry = await postEntry({
      tenantId,
      partner,
      type,
      amount: -amount,
      key: `license:${childLicense._id}`,
      creditLimit: creditLimitFor(settings, partner._id),
      licenseId: childLicense._id,
      customerId: customer._id,
      productId: parent.productId?._id || parent.productId,
      planName: plan.name,
      billingCycle,
      users,
      salesPersonId: salesPerson?._id || null,
      renewedBeforeExpiry,
      note:
        [
          comment,
          credit > 0 ? `After ₹${credit.toLocaleString("en-IN")} credit for the unused part of the old plan` : "",
          price.volumeDiscount ? `${price.volumeDiscount}% volume discount for ${users} users` : "",
          price.bonusMonths ? `includes ${price.bonusMonths} bonus month${price.bonusMonths === 1 ? "" : "s"}` : "",
        ]
          .filter(Boolean)
          .join(" · ") || null,
      createdBy: partner._id,
      session,
    });
    childLicense.priceSnapshot = { subtotal: amount, gst: 0, finalAmount: amount };
    childLicense.walletEntryId = entry._id;
    // Bonus months come free on top of the paid period
    if (price.bonusMonths && childLicense.endDate) {
      const end = new Date(childLicense.endDate);
      end.setMonth(end.getMonth() + price.bonusMonths);
      childLicense.endDate = end;
    }
    await childLicense.save({ session });
    // More users than the plan's own: the license allows them from the start
    if (users > planUsers) await applyExtraUsers(childLicense, { newLimit: users, subtotal: 0 }, session);

    await recordAudit({
      action: `wallet.${type}`,
      entityType: "license",
      entityId: childLicense._id,
      tenantId,
      entityLabel: `${customer.name} · ${plan.name}`,
      after: { amount, billingCycle, users, balance: entry.balanceAfter, salesPerson: salesPerson?.name || null },
      subjectUserIds: [customer._id],
      req,
    });

    // Warn once as the balance crosses the line; a top-up arms it again
    if (entry.balanceAfter < settings.lowBalance) {
      const flagged = await Wallet.findOneAndUpdate(
        { tenantId, partnerId: partner._id, lowBalanceNotifiedAt: null },
        { $set: { lowBalanceNotifiedAt: new Date() } },
        { session }
      );
      if (flagged) {
        afterCommit(res, () =>
          sendWalletLowBalanceEmail({ to: partner.email, userName: partner.name, balance: entry.balanceAfter }).catch((err) =>
            logger.error("Low-balance email failed", { partnerId: String(partner._id), error: err.message })
          )
        );
      }
    }
  };

  req.body = { licenseId: pool._id, newOwnerId: customer._id, units: 1, billingPeriod: billingCycle };
  await allocationHandler(req, res, next, session);
});

/**
 * POST /api/wallet/entries/:id/reverse — undoes an activation or renewal: the license is revoked,
 * the unit returns to the partner's wallet pool and the credit comes back. A partner can do this
 * for `reversalDays`; the organization at any time. Upgrades replaced an older license, so they
 * are corrected by hand.
 */
export const reverseActivation = withTransaction(async (req, res, next, session) => {
  if (!oid(req.params.id)) throw new ApiError(404, "Wallet line not found");
  const entry = await WalletEntry.findById(req.params.id).session(session);
  if (!entry) throw new ApiError(404, "Wallet line not found");

  const isOrg = ["company", "admin"].includes(req.user.role);
  if (!isOrg && String(entry.partnerId) !== String(req.user.userid)) throw new ApiError(403, "This isn't your wallet");
  if (!["activation", "renewal"].includes(entry.type)) throw new ApiError(400, "Only activations and renewals can be undone");
  if (entry.reversedAt) throw new ApiError(409, "This was already undone");

  const settings = await getWalletSettings(entry.tenantId);
  if (!isOrg && !undoable(entry, settings.reversalDays)) {
    throw new ApiError(403, `Activations can be undone for ${settings.reversalDays} day${settings.reversalDays === 1 ? "" : "s"}. Please contact your organization.`);
  }

  const now = new Date();
  const license = await License.findOneAndUpdate(
    { _id: entry.licenseId, status: { $in: ["active", "queued"] } },
    { $set: { status: "revoked", revokedAt: now, revocationReason: "Wallet activation undone" } },
    { session }
  );
  if (!license) throw new ApiError(409, "This license has changed since (renewed, suspended or upgraded), so it can't be undone here");

  await User.updateOne({ _id: license.ownerUserId }, { $pull: { activeLicenseId: license._id } }, { session });
  await License.updateOne({ _id: license.parentLicenseId }, { $inc: { allocatedUnits: -1, remainingUnits: 1 } }, { session });

  const partner = await User.findById(entry.partnerId).select("role").session(session).lean();
  const back = await postEntry({
    tenantId: entry.tenantId,
    partner,
    type: "reversal",
    amount: -entry.amount,
    key: `reversal:${entry._id}`,
    reversalOf: entry._id,
    licenseId: entry.licenseId,
    customerId: entry.customerId,
    productId: entry.productId,
    planName: entry.planName,
    note: req.body?.reason ? String(req.body.reason).slice(0, 300) : null,
    createdBy: actorId(req),
    session,
  });
  await WalletEntry.updateOne({ _id: entry._id }, { $set: { reversedAt: now } }, { session });

  await recordAudit({ action: "wallet.reversed", entityType: "license", entityId: license._id, tenantId: entry.tenantId, entityLabel: entry.planName, after: { amount: -entry.amount, balance: back.balanceAfter }, subjectUserIds: [entry.partnerId, license.ownerUserId], req });
  afterCommit(res, () => emitLicenseEvent("license.revoked", license._id, { reason: "wallet_reversal" }));
  sendResponse(res, 200, `₹${(-entry.amount).toLocaleString("en-IN")} back in the wallet`, { balance: back.balanceAfter });
});

// A customer license of this partner's, with its plan, for adding users
const partnerLicense = async (req, licenseId, session = null) => {
  if (!oid(licenseId)) throw new ApiError(400, "Choose the customer's license");
  const license = await License.findById(licenseId).populate("licenseTypeId").populate("productId", "name").populate("ownerUserId", "name email role").session(session);
  if (!license || license.ownerUserId?.role !== "customer") throw new ApiError(404, "License not found");
  const partner = { _id: req.user.userid, role: req.user.role };
  if (!(await licenseUnderPartner(partner, license))) throw new ApiError(403, "This license isn't one of your customers'");
  return license;
};

// GET /api/wallet/extra-users/quote?licenseId=&additionalUsers= — what adding users would take from the wallet
export const quoteExtraUsersFromWallet = catchAsync(async (req, res) => {
  await loadPartner(req);
  const license = await partnerLicense(req, req.query.licenseId);
  const quote = quoteExtraUsers(license, req.query.additionalUsers);
  sendResponse(res, 200, "Quote", {
    quote,
    license: { id: license._id, licenseKey: license.licenseKey, customer: license.ownerUserId?.name, product: license.productId?.name, plan: license.licenseTypeId?.name, endDate: license.endDate },
  });
});

/**
 * POST /api/wallet/extra-users — { licenseId, additionalUsers }: raises the customer's user limit
 * until the license ends, paid from the wallet at the same price as buying them online.
 */
export const addExtraUsers = withTransaction(async (req, res, next, session) => {
  const { tenantId, settings, partner } = await loadPartner(req, session);
  const license = await partnerLicense(req, req.body?.licenseId, session);
  const quote = quoteExtraUsers(license, req.body?.additionalUsers);

  const entry = await postEntry({
    tenantId,
    partner,
    type: "seats",
    amount: -quote.subtotal,
    key: `seats:${license._id}:${quote.newLimit}`,
    creditLimit: creditLimitFor(settings, partner._id),
    licenseId: license._id,
    customerId: license.ownerUserId?._id,
    productId: license.productId?._id,
    planName: license.licenseTypeId?.name,
    note: `${quote.additionalUsers} extra user${quote.additionalUsers === 1 ? "" : "s"} (${quote.currentLimit} to ${quote.newLimit}) for ${quote.remainingDays} days`,
    createdBy: partner._id,
    session,
  });
  await applyExtraUsers(license, quote, session);

  await recordAudit({
    action: "wallet.seats",
    entityType: "license",
    entityId: license._id,
    tenantId,
    entityLabel: `${license.ownerUserId?.name} · ${license.licenseTypeId?.name}`,
    before: { userLimit: quote.currentLimit },
    after: { userLimit: quote.newLimit, amount: quote.subtotal, balance: entry.balanceAfter },
    subjectUserIds: [license.ownerUserId?._id],
    req,
  });
  afterCommit(res, () => emitLicenseEvent("license.seats_changed", license._id, { previousUserLimit: quote.currentLimit, newUserLimit: quote.newLimit, reason: "wallet" }));
  sendResponse(res, 200, `${quote.additionalUsers} user${quote.additionalUsers === 1 ? "" : "s"} added; ${license.ownerUserId?.name} now has ${quote.newLimit}`, { quote, balance: entry.balanceAfter });
});
