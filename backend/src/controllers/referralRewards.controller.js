/**
 * Referral rewards (see services/referralRewards.service.js).
 *
 *   GET  /api/referrals/program           the program as the caller sees it: rules, terms (partners: their own reward)
 *   PUT  /api/referrals/program           organization: turn rewards on/off, rules, hold, TDS, terms
 *   GET  /api/referrals/rewards           reward lines (?partnerId&status=waiting|payable|paid|reversed&page)
 *   GET  /api/referrals/rewards/totals    per partner: earned, refunds, waiting, payable, paid
 *   GET  /api/referrals/payouts           payouts made
 *   POST /api/referrals/payouts           organization: pay a partner what is ready { partnerId, method, reference?, note?, paidAt? }
 */
import mongoose from "mongoose";
import { ReferralSettings, ReferralReward, ReferralPayout } from "../models/referral.model.js";
import User from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { recordAudit } from "../services/audit.service.js";
import { getWalletSettings, canUseWallet, postEntry } from "../services/wallet.service.js";
import { PARTNER_ROLES, referralScope } from "../services/referral.service.js";
import {
  DEFAULT_REFERRAL_SETTINGS,
  createReferralPayout,
  describeRule,
  getReferralSettings,
  rewardTotals,
  ruleFor,
  stageOf,
} from "../services/referralRewards.service.js";

const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const tenantOf = (req) => new mongoose.Types.ObjectId(String(req.user.tenantId));
const isOrg = (req) => !PARTNER_ROLES.includes(req.user.role);
const PAYOUT_METHODS = ["bank_transfer", "upi", "cheque", "cash", "other", "wallet"];

const scopeFilter = async (req) => {
  const scope = await referralScope(req.user);
  const asked = oid(req.query.partnerId);
  if (asked && scope && !scope.some((id) => String(id) === String(asked))) throw new ApiError(403, "That partner's rewards aren't yours to see");
  return asked ? { partnerId: asked } : scope ? { partnerId: { $in: scope } } : {};
};

// ---------------------------------------------------------------- program

export const getProgram = catchAsync(async (req, res) => {
  const settings = await getReferralSettings(tenantOf(req));
  if (isOrg(req)) {
    return sendResponse(res, 200, "Referral program", { settings, defaults: DEFAULT_REFERRAL_SETTINGS });
  }
  // A partner sees whether rewards are on, their own reward and the terms
  const rule = ruleFor(settings, req.user.userid, null);
  sendResponse(res, 200, "Referral program", {
    program: {
      enabled: settings.enabled,
      reward: rule,
      appliesTo: settings.appliesTo,
      recurringMonths: settings.recurringMonths,
      holdDays: settings.holdDays,
      tdsRate: settings.tdsRate,
      summary: settings.enabled ? describeRule(rule, settings) : "Rewards are not on yet: your referrals are tracked.",
      productRules: (settings.productRules || []).length > 0 && !(settings.partnerRules || []).some((r) => String(r.partnerId) === String(req.user.userid)),
      terms: settings.terms || "",
    },
  });
});

const cleanRule = (r, label) => {
  const type = r?.type === "fixed" ? "fixed" : "percent";
  const value = Number(r?.value);
  if (!Number.isFinite(value) || value < 0) throw new ApiError(400, `${label}: the reward must be 0 or more`);
  if (type === "percent" && value > 100) throw new ApiError(400, `${label}: a percentage can't be over 100`);
  if (type === "fixed" && value > 10_000_000) throw new ApiError(400, `${label}: that fixed amount is too large`);
  return { type, value: Math.round(value * 100) / 100 };
};

export const saveProgram = catchAsync(async (req, res) => {
  const b = req.body || {};
  const tenantId = tenantOf(req);
  const update = {
    enabled: b.enabled === true,
    reward: cleanRule(b.reward, "Default reward"),
    appliesTo: b.appliesTo === "recurring" ? "recurring" : "first",
    recurringMonths: Math.min(120, Math.max(0, parseInt(b.recurringMonths, 10) || 0)),
    holdDays: Math.min(365, Math.max(0, parseInt(b.holdDays, 10) || 0)),
    tdsRate: Math.min(30, Math.max(0, Number(b.tdsRate) || 0)),
    terms: String(b.terms || "").trim().slice(0, 3000),
    updatedBy: req.user.staff?.id || req.user.userid,
  };
  const productRules = [];
  for (const r of Array.isArray(b.productRules) ? b.productRules.slice(0, 200) : []) {
    if (!oid(r.productId)) continue;
    productRules.push({ productId: oid(r.productId), ...cleanRule(r, "Product reward") });
  }
  const partnerRules = [];
  for (const r of Array.isArray(b.partnerRules) ? b.partnerRules.slice(0, 500) : []) {
    if (!oid(r.partnerId)) continue;
    partnerRules.push({ partnerId: oid(r.partnerId), ...cleanRule(r, "Partner reward") });
  }
  // Only this organization's partners
  if (partnerRules.length) {
    const ok = new Set((await User.find({ _id: { $in: partnerRules.map((r) => r.partnerId) }, role: { $in: PARTNER_ROLES } }).select("_id").lean()).map((u) => String(u._id)));
    if (partnerRules.some((r) => !ok.has(String(r.partnerId)))) throw new ApiError(400, "A partner reward names someone who isn't one of your partners");
  }
  update.productRules = productRules;
  update.partnerRules = partnerRules;

  const before = await getReferralSettings(tenantId);
  const doc = await withoutTenantScope(() => ReferralSettings.findOneAndUpdate({ tenantId }, { $set: { ...update, tenantId } }, { new: true, upsert: true, setDefaultsOnInsert: true }).lean());
  await recordAudit({
    action: "referral.program_update",
    entityType: "referral_settings",
    entityId: doc._id,
    entityLabel: update.enabled ? "Rewards on" : "Rewards off",
    before: { enabled: before.enabled, reward: before.reward, appliesTo: before.appliesTo, holdDays: before.holdDays },
    after: { enabled: doc.enabled, reward: doc.reward, appliesTo: doc.appliesTo, holdDays: doc.holdDays },
    req,
  });
  sendResponse(res, 200, update.enabled ? "Referral rewards are on" : "Referral program saved (rewards off)", { settings: doc });
});

// ---------------------------------------------------------------- rewards and payouts

export const listRewards = catchAsync(async (req, res) => {
  const now = new Date();
  const filter = await scopeFilter(req);
  const st = String(req.query.status || "");
  if (st === "waiting") Object.assign(filter, { status: "accrued", availableAt: { $gt: now } });
  else if (st === "payable") Object.assign(filter, { status: "accrued", availableAt: { $lte: now } });
  else if (["paid", "reversed"].includes(st)) filter.status = st;
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const [total, rows] = await Promise.all([
    ReferralReward.countDocuments(filter),
    ReferralReward.find(filter)
      .sort({ earnedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("partnerId", "name role")
      .populate("customerId", "name email")
      .populate("productId", "name")
      .lean(),
  ]);
  sendResponse(res, 200, "Referral rewards", {
    rewards: rows.map((r) => ({
      id: r._id,
      partner: r.partnerId ? { id: r.partnerId._id, name: r.partnerId.name, role: r.partnerId.role } : null,
      client: r.customerId ? { id: r.customerId._id, name: r.customerId.name, email: r.customerId.email } : null,
      product: r.productId?.name || null,
      kind: r.kind,
      firstPurchase: r.firstPurchase,
      baseAmount: r.baseAmount,
      rule: r.rule,
      amount: r.amount,
      stage: stageOf(r, now),
      earnedAt: r.earnedAt,
      availableAt: r.availableAt,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

export const rewardTotalsHandler = catchAsync(async (req, res) => {
  const filter = await scopeFilter(req);
  const partners = await rewardTotals(filter);
  const sum = (k) => Math.round(partners.reduce((s, p) => s + p[k], 0) * 100) / 100;
  sendResponse(res, 200, "Referral reward totals", {
    totals: { earned: sum("earned"), refunds: sum("refunds"), waiting: sum("waiting"), payable: sum("payable"), paid: sum("paid") },
    partners,
  });
});

export const listPayouts = catchAsync(async (req, res) => {
  const filter = await scopeFilter(req);
  const rows = await ReferralPayout.find(filter).sort({ paidAt: -1 }).limit(200).populate("partnerId", "name role").populate("createdBy", "name").lean();
  sendResponse(res, 200, "Referral payouts", {
    payouts: rows.map((p) => ({
      id: p._id,
      partner: p.partnerId ? { id: p.partnerId._id, name: p.partnerId.name, role: p.partnerId.role } : null,
      rewards: p.rewardIds.length,
      gross: p.gross,
      tdsRate: p.tdsRate,
      tds: p.tds,
      net: p.net,
      method: p.method,
      reference: p.reference,
      note: p.note,
      paidAt: p.paidAt,
      by: p.createdBy?.name || null,
    })),
  });
});

export const recordReferralPayout = catchAsync(async (req, res) => {
  const tenantId = tenantOf(req);
  const { partnerId, reference, method = "bank_transfer", note, paidAt } = req.body || {};
  if (!oid(partnerId)) throw new ApiError(400, "Choose the partner being paid");
  if (!PAYOUT_METHODS.includes(method)) throw new ApiError(400, "Unknown payment method");
  const toWallet = method === "wallet";
  const ref = toWallet ? `WALLET-${Date.now()}` : String(reference || "").trim();
  if (ref.length < 3 || ref.length > 100) throw new ApiError(400, "Enter the bank / UPI reference (UTR) for this payment");
  const when = paidAt ? new Date(paidAt) : new Date();
  if (Number.isNaN(when.getTime()) || when > new Date(Date.now() + 60 * 1000)) throw new ApiError(400, "Payment date can't be in the future");

  const partner = await withoutTenantScope(() => User.findOne({ _id: partnerId, tenantId, role: { $in: PARTNER_ROLES } }).select("name email role").lean());
  if (!partner) throw new ApiError(404, "Partner not found in this organization");
  if (toWallet && !canUseWallet(await getWalletSettings(tenantId), partner._id)) {
    throw new ApiError(400, "This partner has no wallet. Turn wallets on for them first, or pay by bank or UPI.");
  }
  const by = req.user.staff?.id || req.user.userid;

  const payout = await withoutTenantScope(() =>
    createReferralPayout({
      tenantId,
      partnerId: partner._id,
      reference: ref,
      method,
      note: note ? String(note).slice(0, 500) : null,
      paidAt: when,
      createdBy: by,
      onPaid: toWallet
        ? (paid, session) => postEntry({ tenantId, partner, type: "referral", amount: paid.net, key: `referral:${paid._id}`, note: "Referral rewards credited to wallet", createdBy: by, session })
        : undefined,
    })
  );
  await recordAudit({
    action: "referral.payout_recorded",
    entityType: "referral_payout",
    entityId: payout._id,
    tenantId,
    entityLabel: `${partner.name} · ${ref}`,
    after: { gross: payout.gross, tds: payout.tds, net: payout.net, method, rewards: payout.rewardIds.length },
    subjectUserIds: [partner._id],
    req,
  });
  const money = `₹${payout.net.toLocaleString("en-IN")}`;
  sendResponse(res, 201, toWallet ? `${money} credited to ${partner.name}'s wallet` : `${money} paid to ${partner.name}`, {
    payout: { id: payout._id, gross: payout.gross, tds: payout.tds, net: payout.net, method, reference: ref, rewards: payout.rewardIds.length },
  });
});
