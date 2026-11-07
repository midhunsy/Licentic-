/**
 * Partner commissions.
 *
 * When a customer pays, every partner above the customer's license (their channel partner,
 * and that partner's distributor) earns a percentage of the pre-GST amount. Sales straight
 * from the organization's own pool earn nothing. Earnings wait out a hold period (the refund
 * window) before they can be paid; a refund takes back the matching share.
 *
 * Rates: partner + product, then partner, then product, then the role default (most specific wins).
 */
import mongoose from "mongoose";
import Transaction from "../models/transaction.model.js";
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import LicenseType from "../models/licenseType.model.js";
import { CommissionSettings, CommissionEntry, CommissionPayout } from "../models/commission.model.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { GST_RATE, round2 } from "./pricing.service.js";
import { recordAudit } from "./audit.service.js";
import ApiError from "../utils/ApiError.js";
import logger from "../config/logger.config.js";

export const PARTNER_ROLES = ["distributor", "channel_partner"];
// Paid and fulfilled ("PAYMENT_VERIFIED" alone can mean the browser verified it before the webhook ran)
const FULFILLED = { $or: [{ status: "SUCCESS" }, { status: "PAYMENT_VERIFIED", licenseActivated: true }] };
const isFulfilled = (t) => t.status === "SUCCESS" || (t.status === "PAYMENT_VERIFIED" && t.licenseActivated === true);
const DAY = 24 * 60 * 60 * 1000;

export const DEFAULT_SETTINGS = {
  enabled: false,
  defaultRates: { distributor: 0, channel_partner: 0 },
  earnOn: { renewal: true, upgrade: true, seats: true },
  holdDays: 14,
  tdsRate: 0,
  productRates: [],
  partnerRates: [],
};

const sameId = (a, b) => String(a?._id || a || "") === String(b?._id || b || "");

export const getSettings = async (tenantId) => {
  const doc = await withoutTenantScope(() => CommissionSettings.findOne({ tenantId }).lean());
  return doc ? { ...DEFAULT_SETTINGS, ...doc, defaultRates: { ...DEFAULT_SETTINGS.defaultRates, ...doc.defaultRates }, earnOn: { ...DEFAULT_SETTINGS.earnOn, ...doc.earnOn } } : { ...DEFAULT_SETTINGS, tenantId };
};

/** The rate a partner earns on a product, and which setting it came from. */
export const rateFor = (settings, partnerId, partnerRole, productId) => {
  const mine = (settings.partnerRates || []).filter((r) => sameId(r.partnerId, partnerId));
  const exact = mine.find((r) => r.productId && sameId(r.productId, productId));
  if (exact) return { rate: exact.rate, source: "partner+product" };
  const anyProduct = mine.find((r) => !r.productId);
  if (anyProduct) return { rate: anyProduct.rate, source: "partner" };
  const product = (settings.productRates || []).find((r) => sameId(r.productId, productId));
  if (product && typeof product[partnerRole] === "number") return { rate: product[partnerRole], source: "product" };
  return { rate: Number(settings.defaultRates?.[partnerRole]) || 0, source: "default" };
};

export const kindOf = (txn) => {
  if (txn.transactionType === "USER_LIMIT_UPGRADE") return "seats";
  if (txn.isRenewal) return "renewal";
  if (txn.isUpgrade) return "upgrade";
  return "sale";
};

// Pre-GST value of a payment (older and product-site payments may not have a subtotal)
export const baseAmountOf = (txn) => {
  if (Number(txn.subtotal) > 0) return round2(txn.subtotal);
  if (Number(txn.gstAmount) > 0) return round2(txn.amount - txn.gstAmount);
  return round2((Number(txn.amount) || 0) / (1 + GST_RATE));
};

/**
 * The partners above a customer's license, nearest first. Walks up the pool tree from the
 * license the customer holds; the chain stops at the organization's own pool.
 */
export const partnerChain = async (txn) => {
  const startId = txn.createdLicenseId || txn.licenseId;
  if (!startId) return { partners: [], license: null };
  let license = await License.findById(startId).select("ownerUserId parentLicenseId productId licenseTypeId licenseKey").lean();
  if (!license) return { partners: [], license: null };
  const customerLicense = sameId(license.ownerUserId, txn.userId) ? license : null;
  let poolId = customerLicense ? license.parentLicenseId : license._id;

  const partners = [];
  const seen = new Set();
  for (let depth = 0; poolId && depth < 6; depth++) {
    const pool = await License.findById(poolId).select("ownerUserId parentLicenseId").lean();
    if (!pool) break;
    const owner = await User.findById(pool.ownerUserId).select("role name email").lean();
    if (!owner || !PARTNER_ROLES.includes(owner.role)) break; // organization pool: the chain ends
    if (!seen.has(String(owner._id)) && !sameId(owner._id, txn.userId)) {
      seen.add(String(owner._id));
      partners.push(owner);
    }
    poolId = pool.parentLicenseId;
  }
  return { partners, license: customerLicense || license };
};

/**
 * Records what each partner earned on a successful payment. Safe to call more than once for
 * the same payment (one line per partner, payment and kind). Never throws: a commission problem
 * must not fail the payment it belongs to; `recalculate` can fill gaps later.
 */
export const accrueCommissions = async (transactionId, { now = new Date() } = {}) => {
  try {
    return await withoutTenantScope(async () => {
      const txn = await Transaction.findById(transactionId).lean();
      if (!txn || txn.transactionType === "WALLET_TOPUP" || !isFulfilled(txn) || !(Number(txn.amount) > 0)) return [];

      const settings = await getSettings(txn.tenantId);
      if (!settings.enabled) return [];
      const kind = kindOf(txn);
      if (kind !== "sale" && settings.earnOn?.[kind] === false) return [];

      const { partners, license } = await partnerChain(txn);
      if (!partners.length) return [];

      const baseAmount = baseAmountOf(txn);
      const paidAt = new Date(txn.invoiceDate || txn.updatedAt || txn.createdAt || now);
      const productId = license?.productId || null;
      const plan = await LicenseType.findById(license?.licenseTypeId || txn.licenseTypeId).select("name").lean();
      const created = [];
      for (const partner of partners) {
        const { rate, source } = rateFor(settings, partner._id, partner.role, productId);
        if (!(rate > 0)) continue;
        const amount = round2((baseAmount * rate) / 100);
        if (!(amount > 0)) continue;
        const res = await CommissionEntry.updateOne(
          { transactionId: txn._id, partnerId: partner._id, kind, refundId: null },
          {
            $setOnInsert: {
              tenantId: txn.tenantId,
              partnerRole: partner.role,
              licenseId: license?._id || null,
              customerId: txn.userId || null,
              productId,
              planName: plan?.name || null,
              invoiceNumber: txn.invoiceNumber || null,
              baseAmount,
              rate,
              rateSource: source,
              amount,
              status: "accrued",
              earnedAt: paidAt,
              availableAt: new Date(paidAt.getTime() + (Number(settings.holdDays) || 0) * DAY),
            },
          },
          { upsert: true }
        );
        if (res.upsertedCount) created.push({ partner, rate, amount });
      }

      if (created.length) {
        await recordAudit({
          action: "commission.accrued",
          entityType: "transaction",
          entityId: txn._id,
          tenantId: txn.tenantId,
          actorId: null,
          actorRole: "system",
          entityLabel: txn.invoiceNumber || license?.licenseKey || null,
          meta: { kind, baseAmount, partners: created.map((c) => ({ id: c.partner._id, name: c.partner.name, rate: c.rate, amount: c.amount })) },
          subjectUserIds: created.map((c) => c.partner._id),
        });
      }
      return created;
    });
  } catch (err) {
    logger.error("Commission accrual failed", { transactionId: String(transactionId), error: err.message });
    return [];
  }
};

/**
 * Takes back commission for a refund. A full refund cancels earnings that were not paid yet;
 * anything already paid (or a partial refund) becomes a negative line that comes off the
 * partner's next payout. Idempotent per refund.
 */
export const reverseCommissions = async (transactionId, { refundId, refundAmount, full }) => {
  try {
    return await withoutTenantScope(async () => {
      const txn = await Transaction.findById(transactionId).lean();
      if (!txn) return 0;
      const entries = await CommissionEntry.find({ transactionId: txn._id, status: { $ne: "reversed" } }).lean();
      if (!entries.length) return 0;

      const byPartner = new Map();
      for (const e of entries) {
        const key = String(e.partnerId);
        if (!byPartner.has(key)) byPartner.set(key, []);
        byPartner.get(key).push(e);
      }

      const share = full ? 1 : Math.min(1, Math.max(0, Number(refundAmount) / Number(txn.amount || 1)));
      const now = new Date();
      let changed = 0;
      for (const list of byPartner.values()) {
        const earned = list.filter((e) => e.kind !== "refund");
        if (!earned.length) continue;
        const net = round2(list.reduce((s, e) => s + e.amount, 0));
        if (!(net > 0)) continue;

        if (full && list.every((e) => e.status === "accrued")) {
          const r = await CommissionEntry.updateMany(
            { _id: { $in: list.map((e) => e._id) }, status: "accrued" },
            { $set: { status: "reversed", reversedAt: now, note: `Refunded (${refundId})` } }
          );
          changed += r.modifiedCount;
          continue;
        }
        const takeBack = full ? net : Math.min(net, round2(earned.reduce((s, e) => s + e.amount, 0) * share));
        if (!(takeBack > 0)) continue;
        const first = earned[0];
        const res = await CommissionEntry.updateOne(
          { transactionId: txn._id, partnerId: first.partnerId, kind: "refund", refundId: String(refundId) },
          {
            $setOnInsert: {
              tenantId: txn.tenantId,
              partnerRole: first.partnerRole,
              licenseId: first.licenseId,
              customerId: first.customerId,
              productId: first.productId,
              planName: first.planName,
              invoiceNumber: first.invoiceNumber,
              baseAmount: -round2(first.baseAmount * share),
              rate: first.rate,
              rateSource: first.rateSource,
              amount: -takeBack,
              status: "accrued",
              earnedAt: now,
              availableAt: now,
              note: full ? "Full refund" : `Partial refund of ₹${round2(refundAmount)}`,
            },
          },
          { upsert: true }
        );
        changed += res.upsertedCount;
      }

      if (changed) {
        await recordAudit({
          action: "commission.reversed",
          entityType: "transaction",
          entityId: txn._id,
          tenantId: txn.tenantId,
          actorId: null,
          actorRole: "system",
          entityLabel: txn.invoiceNumber || null,
          meta: { refundId, refundAmount, full: !!full },
          subjectUserIds: [...byPartner.keys()],
        });
      }
      return changed;
    });
  } catch (err) {
    logger.error("Commission reversal failed", { transactionId: String(transactionId), refundId, error: err.message });
    return 0;
  }
};

/** Re-runs accrual for paid payments in a date range (after enabling commissions, or to fill gaps). */
export const recalculate = async (tenantId, { from, to } = {}) => {
  const filter = { tenantId, amount: { $gt: 0 }, ...FULFILLED };
  if (from || to) filter.updatedAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  const ids = await withoutTenantScope(() => Transaction.find(filter).select("_id").limit(5000).lean());
  let created = 0;
  for (const { _id } of ids) created += (await accrueCommissions(_id)).length;
  return { checked: ids.length, created };
};

// Status of an unpaid line right now
export const stageOf = (entry, now = new Date()) => {
  if (entry.status !== "accrued") return entry.status;
  return new Date(entry.availableAt) <= now ? "payable" : "waiting";
};

/**
 * Totals per partner: earned (all positive lines not cancelled), refunds (negative lines),
 * waiting (in the hold period), payable (ready to pay, after refunds), paid.
 */
export const partnerTotals = async (match, now = new Date()) => {
  const rows = await CommissionEntry.aggregate([
    { $match: match },
    {
      $group: {
        _id: { partnerId: "$partnerId", tenantId: "$tenantId" },
        role: { $first: "$partnerRole" },
        earned: { $sum: { $cond: [{ $and: [{ $gt: ["$amount", 0] }, { $ne: ["$status", "reversed"] }] }, "$amount", 0] } },
        refunds: { $sum: { $cond: [{ $and: [{ $lt: ["$amount", 0] }, { $ne: ["$status", "reversed"] }] }, "$amount", 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ["$status", "reversed"] }, "$amount", 0] } },
        waiting: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "accrued"] }, { $gt: ["$availableAt", now] }] }, "$amount", 0] } },
        payable: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "accrued"] }, { $lte: ["$availableAt", now] }] }, "$amount", 0] } },
        paid: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, "$amount", 0] } },
        sales: { $sum: { $cond: [{ $and: [{ $ne: ["$kind", "refund"] }, { $ne: ["$status", "reversed"] }] }, 1, 0] } },
        salesValue: { $sum: { $cond: [{ $and: [{ $ne: ["$kind", "refund"] }, { $ne: ["$status", "reversed"] }] }, "$baseAmount", 0] } },
        lastAt: { $max: "$earnedAt" },
      },
    },
  ]);
  return rows.map((r) => ({
    partnerId: r._id.partnerId,
    tenantId: r._id.tenantId,
    role: r.role,
    earned: round2(r.earned),
    refunds: round2(r.refunds),
    cancelled: round2(r.cancelled),
    waiting: round2(r.waiting),
    payable: round2(r.payable),
    paid: round2(r.paid),
    sales: r.sales,
    salesValue: round2(r.salesValue),
    lastAt: r.lastAt,
  }));
};

/**
 * Pays a partner everything that is ready (or the given lines), after TDS. All lines are
 * marked paid in one database transaction, so two people paying at once can't pay twice.
 */
export const createPayout = async ({ tenantId, partnerId, entryIds, reference, method, note, paidAt, createdBy, onPaid, now = new Date() }) => {
  const session = await mongoose.startSession();
  try {
    let payout;
    await session.withTransaction(async () => {
      const filter = { tenantId, partnerId, status: "accrued", availableAt: { $lte: now } };
      if (entryIds?.length) filter._id = { $in: entryIds };
      const lines = await CommissionEntry.find(filter).session(session).lean();
      const gross = round2(lines.reduce((s, e) => s + e.amount, 0));
      if (!lines.length || !(gross > 0)) {
        throw new ApiError(400, "Nothing is ready to pay for this partner");
      }
      const settings = await getSettings(tenantId);
      const tdsRate = Number(settings.tdsRate) || 0;
      const tds = round2((gross * tdsRate) / 100);
      [payout] = await CommissionPayout.create(
        [{ tenantId, partnerId, entryIds: lines.map((e) => e._id), gross, tdsRate, tds, net: round2(gross - tds), method, reference, note, paidAt: paidAt || now, createdBy }],
        { session }
      );
      const res = await CommissionEntry.updateMany(
        { _id: { $in: lines.map((e) => e._id) }, status: "accrued" },
        { $set: { status: "paid", payoutId: payout._id } },
        { session }
      );
      if (res.modifiedCount !== lines.length) {
        throw new ApiError(409, "Some of these earnings were just paid by someone else; reload and try again");
      }
      if (onPaid) await onPaid(payout, session); // e.g. credit it to the partner's wallet, in this transaction
    });
    return payout;
  } finally {
    session.endSession();
  }
};
