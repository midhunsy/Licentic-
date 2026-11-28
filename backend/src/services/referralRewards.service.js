/**
 * Referral rewards: what a partner earns when a client they referred pays.
 *
 * Settings (one per organization): rewards on/off; a rule (a % of the pre-GST amount, or a fixed
 * amount per payment) with partner and product overrides (most specific wins: partner, product,
 * default); whether it pays on the client's first payment only or on every payment for N months;
 * a hold period (the refund window) before a reward can be paid; TDS deducted at payout.
 *
 * Each referred payment earns one reward line ("accrued", payable after the hold). A refund cancels
 * an unpaid reward in full, or adds a negative line that the next payout absorbs. A payout marks the
 * ready lines "paid" in one database transaction, optionally crediting the partner's wallet.
 */
import mongoose from "mongoose";
import { ReferralSettings, ReferralReward, ReferralPayout, ReferralEvent } from "../models/referral.model.js";
import ApiError from "../utils/ApiError.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { baseAmountOf } from "./commission.service.js";

const DAY = 86_400_000;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const DEFAULT_REFERRAL_SETTINGS = {
  enabled: false,
  reward: { type: "percent", value: 10 },
  appliesTo: "first",
  recurringMonths: 12,
  holdDays: 14,
  tdsRate: 0,
  productRules: [],
  partnerRules: [],
  terms: "",
};

export const getReferralSettings = async (tenantId) => {
  const doc = await withoutTenantScope(() => ReferralSettings.findOne({ tenantId }).lean());
  return { ...DEFAULT_REFERRAL_SETTINGS, ...(doc || {}), reward: { ...DEFAULT_REFERRAL_SETTINGS.reward, ...(doc?.reward || {}) } };
};

/** The reward rule for a partner and product: partner, then product, then the default. */
export const ruleFor = (settings, partnerId, productId) => {
  const partner = (settings.partnerRules || []).find((r) => String(r.partnerId) === String(partnerId));
  if (partner) return { type: partner.type, value: partner.value, source: "partner" };
  const product = productId && (settings.productRules || []).find((r) => String(r.productId) === String(productId));
  if (product) return { type: product.type, value: product.value, source: "product" };
  return { type: settings.reward.type, value: settings.reward.value, source: "default" };
};

export const rewardFor = (rule, baseAmount) => {
  if (!rule || !(rule.value > 0) || !(baseAmount > 0)) return 0;
  // A fixed reward never exceeds the payment it rewards
  return rule.type === "fixed" ? round2(Math.min(rule.value, baseAmount)) : round2((baseAmount * rule.value) / 100);
};

/** Plain words for a rule, as partners see it. */
export const describeRule = (rule, settings) => {
  if (!rule || !(rule.value > 0)) return "No reward";
  const what = rule.type === "fixed" ? `₹${Number(rule.value).toLocaleString("en-IN")} per payment` : `${rule.value}% of each payment (before GST)`;
  const when = settings.appliesTo === "first" ? "on the client's first purchase" : settings.recurringMonths > 0 ? `on every payment for ${settings.recurringMonths} months after their first purchase` : "on every payment the client makes";
  const hold = Number(settings.holdDays) || 0;
  const payable = hold > 0 ? `payable ${hold} day${hold === 1 ? "" : "s"} after the payment` : "payable straight away";
  return `${what}, ${when}, ${payable}`;
};

/**
 * A referred client paid: work out and record the partner's reward. Returns the reward, or null when
 * the program is off, the payment doesn't qualify, or the rule pays nothing.
 */
export const accrueReferralReward = async ({ txn, partnerId, linkId, customerId, productId, firstPurchase, now = new Date() }) => {
  const settings = await getReferralSettings(txn.tenantId);
  if (!settings.enabled) return null;

  if (settings.appliesTo === "first" && !firstPurchase) return null;
  if (settings.appliesTo === "recurring" && settings.recurringMonths > 0 && !firstPurchase) {
    const first = await withoutTenantScope(() => ReferralEvent.findOne({ customerId, type: "purchase", firstPurchase: true }).select("createdAt").lean());
    const until = first ? new Date(first.createdAt.getTime() + settings.recurringMonths * 30.44 * DAY) : null;
    if (until && now > until) return null;
  }

  const rule = ruleFor(settings, partnerId, productId);
  const baseAmount = baseAmountOf(txn);
  const amount = rewardFor(rule, baseAmount);
  if (!(amount > 0)) return null;

  try {
    return await withoutTenantScope(() =>
      ReferralReward.create({
        tenantId: txn.tenantId,
        partnerId,
        kind: "purchase",
        transactionId: txn._id,
        linkId: linkId || null,
        customerId,
        productId: productId || null,
        baseAmount,
        rule,
        amount,
        firstPurchase: !!firstPurchase,
        earnedAt: now,
        availableAt: new Date(now.getTime() + (Number(settings.holdDays) || 0) * DAY),
      })
    );
  } catch (err) {
    if (err.code === 11000) return null; // already rewarded (a retried webhook)
    throw err;
  }
};

/**
 * A referred payment was refunded: cancel its unpaid reward when refunded in full, otherwise take
 * the refunded share back with a negative line (offset against the next payout).
 */
export const reverseReferralReward = async ({ transactionId, refundId, refundAmount, paidAmount, full, now = new Date() }) => {
  const reward = await withoutTenantScope(() => ReferralReward.findOne({ transactionId, kind: "purchase" }).lean());
  if (!reward || reward.status === "reversed") return null;

  if (full && reward.status === "accrued") {
    await withoutTenantScope(() => ReferralReward.updateOne({ _id: reward._id, status: "accrued" }, { $set: { status: "reversed", reversedAt: now } }));
    return { cancelled: reward._id };
  }
  const share = full ? 1 : Math.min(1, Math.max(0, (Number(refundAmount) || 0) / (Number(paidAmount) || refundAmount || 1)));
  const amount = -round2(reward.amount * share);
  if (!(amount < 0)) return null;
  try {
    return await withoutTenantScope(() =>
      ReferralReward.create({
        tenantId: reward.tenantId,
        partnerId: reward.partnerId,
        kind: "refund",
        transactionId,
        linkId: reward.linkId,
        customerId: reward.customerId,
        productId: reward.productId,
        baseAmount: -round2(reward.baseAmount * share),
        rule: reward.rule,
        amount,
        earnedAt: now,
        availableAt: now,
        refundId: refundId || `refund-${now.getTime()}`,
      })
    );
  } catch (err) {
    if (err.code === 11000) return null;
    throw err;
  }
};

export const stageOf = (reward, now = new Date()) => {
  if (reward.status !== "accrued") return reward.status;
  return new Date(reward.availableAt) <= now ? "payable" : "waiting";
};

/** Per partner: earned, refunds, waiting (in the hold period), payable, paid. */
export const rewardTotals = async (match, now = new Date()) => {
  const rows = await ReferralReward.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$partnerId",
        earned: { $sum: { $cond: [{ $and: [{ $gt: ["$amount", 0] }, { $ne: ["$status", "reversed"] }] }, "$amount", 0] } },
        refunds: { $sum: { $cond: [{ $and: [{ $lt: ["$amount", 0] }, { $ne: ["$status", "reversed"] }] }, "$amount", 0] } },
        waiting: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "accrued"] }, { $gt: ["$availableAt", now] }] }, "$amount", 0] } },
        payable: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "accrued"] }, { $lte: ["$availableAt", now] }] }, "$amount", 0] } },
        paid: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, "$amount", 0] } },
        rewards: { $sum: { $cond: [{ $and: [{ $eq: ["$kind", "purchase"] }, { $ne: ["$status", "reversed"] }] }, 1, 0] } },
        lastAt: { $max: "$earnedAt" },
      },
    },
    { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u", pipeline: [{ $project: { name: 1, role: 1, email: 1 } }] } },
    { $sort: { payable: -1, earned: -1 } },
  ]);
  return rows.map((r) => ({
    partnerId: r._id,
    name: r.u?.[0]?.name || "Removed partner",
    role: r.u?.[0]?.role || null,
    earned: round2(r.earned),
    refunds: round2(r.refunds),
    waiting: round2(r.waiting),
    payable: round2(r.payable),
    paid: round2(r.paid),
    rewards: r.rewards,
    lastAt: r.lastAt,
  }));
};

/** Pays a partner everything ready, after TDS, in one database transaction (no double payment). */
export const createReferralPayout = async ({ tenantId, partnerId, reference, method, note, paidAt, createdBy, onPaid, now = new Date() }) => {
  const session = await mongoose.startSession();
  try {
    let payout;
    await session.withTransaction(async () => {
      const lines = await ReferralReward.find({ tenantId, partnerId, status: "accrued", availableAt: { $lte: now } }).session(session).lean();
      const gross = round2(lines.reduce((s, r) => s + r.amount, 0));
      if (!lines.length || !(gross > 0)) throw new ApiError(400, "No referral rewards are ready to pay for this partner");
      const settings = await getReferralSettings(tenantId);
      const tdsRate = Number(settings.tdsRate) || 0;
      const tds = round2((gross * tdsRate) / 100);
      [payout] = await ReferralPayout.create(
        [{ tenantId, partnerId, rewardIds: lines.map((r) => r._id), gross, tdsRate, tds, net: round2(gross - tds), method, reference, note, paidAt: paidAt || now, createdBy }],
        { session }
      );
      const res = await ReferralReward.updateMany({ _id: { $in: lines.map((r) => r._id) }, status: "accrued" }, { $set: { status: "paid", payoutId: payout._id } }, { session });
      if (res.modifiedCount !== lines.length) throw new ApiError(409, "Some of these rewards were just paid by someone else; reload and try again");
      if (onPaid) await onPaid(payout, session);
    });
    return payout;
  } finally {
    session.endSession();
  }
};
