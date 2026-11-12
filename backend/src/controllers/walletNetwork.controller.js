/**
 * The wallet down the partner hierarchy, plus the partner's own sales tools.
 *
 *   Distributor and channel partners
 *     GET  /api/wallet/channel-partners              my channel partners: balance, discount, transferred, owed, margin
 *     PUT  /api/wallet/channel-partners/:id/terms    { discount }  their discount on credit from me (≤ mine)
 *     POST /api/wallet/transfers                     { channelPartnerId, credit, note?, salesPersonId?, paid?, reference? }
 *     POST /api/wallet/transfers/:transferId/paid    { paid, reference? }  the channel partner paid me (or not)
 *     POST /api/wallet/transfers/:transferId/take-back  unpaid credit they haven't spent comes back
 *
 *   Every partner
 *     GET  /api/wallet/quote?licenseTypeId&billingCycle&users   what an activation will cost
 *     GET  /api/wallet/renewals?window=due30|due60|due90|overdue|all&salesPersonId
 *     PUT  /api/wallet/renewals/:licenseId/follow-up  { followUpAt?, note?, salesPersonId? }
 *     GET  /api/wallet/dashboard?range=month|quarter|fy|lastfy|custom&from&to
 *
 *   Sales people (partners and the organization): /api/sales-people (salesPeople.routes.js)
 *
 * Money down the chain: the organization sells credit to a distributor at X% off. The distributor
 * passes credit to a channel partner at the discount they choose for them, Y% (never above X%).
 * The channel partner pays the distributor list − Y% (+ GST, the distributor's own invoice); the
 * distributor's margin is X − Y on every rupee passed on. Licentic records each transfer with its
 * price, margin and whether it has been paid, on both wallets' statements.
 */
import mongoose from "mongoose";
import User from "../models/user.model.js";
import License from "../models/license.model.js";
import LicenseType from "../models/licenseType.model.js";
import SalesPerson from "../models/salesPerson.model.js";
import RenewalFollowUp from "../models/renewalFollowUp.model.js";
import { Wallet, WalletEntry } from "../models/wallet.model.js";
import {
  getWalletSettings,
  canUseWallet,
  discountFor,
  cpDiscountFromDistributor,
  priceCredit,
  priceActivation,
  postEntry,
  balanceOf,
} from "../services/wallet.service.js";
import { BILLING_CYCLES, getPlanUserLimit, getLicenseUserLimit, round2 } from "../services/pricing.service.js";
import { recordAudit } from "../services/audit.service.js";
import { withTransaction } from "../utils/transaction.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/ApiError.js";

const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const DAY = 86_400_000;
const SPEND = ["activation", "renewal", "upgrade", "seats"];

const me = async (req, session = null) => {
  const tenantId = oid(req.user.tenantId);
  const settings = await getWalletSettings(tenantId);
  const user = await User.findById(req.user.userid).select("name email role parentDistributor").session(session).lean();
  return { tenantId, settings, user };
};

const myChannelPartner = async (distributorId, cpId, session = null) => {
  if (!oid(cpId)) throw new ApiError(400, "Choose a channel partner");
  const cp = await User.findOne({ _id: cpId, role: "channel_partner", parentDistributor: distributorId, isDeleted: { $ne: true } })
    .select("name email role parentDistributor")
    .session(session)
    .lean();
  if (!cp) throw new ApiError(404, "That isn't one of your channel partners");
  return cp;
};

const ownSalesPerson = async (ownerId, id, session = null) => {
  if (!id) return null;
  const sp = oid(id) ? await SalesPerson.findOne({ _id: id, ownerId, active: true }).select("name").session(session).lean() : null;
  if (!sp) throw new ApiError(400, "Choose one of your own active sales people");
  return sp;
};

// ---------------------------------------------------------------- channel partners (distributor)

export const listChannelPartners = catchAsync(async (req, res) => {
  const { tenantId, settings, user } = await me(req);
  if (user.role !== "distributor") throw new ApiError(403, "Only distributors pass credit to channel partners");
  const cps = await User.find({ role: "channel_partner", parentDistributor: user._id, isDeleted: { $ne: true } }).select("name email").sort({ name: 1 }).lean();
  const ids = cps.map((c) => c._id);
  const [wallets, flows, spend] = await Promise.all([
    Wallet.find({ tenantId, partnerId: { $in: ids } }).lean(),
    WalletEntry.aggregate([
      { $match: { tenantId, partnerId: user._id, type: "transfer_out", counterpartyId: { $in: ids } } },
      {
        $group: {
          _id: "$counterpartyId",
          transferred: { $sum: { $cond: [{ $eq: ["$transfer.takenBackAt", null] }, { $multiply: ["$amount", -1] }, 0] } },
          owed: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$transfer.paidAt", null] }, { $eq: ["$transfer.takenBackAt", null] }] },
                { $add: ["$transfer.price", { $ifNull: ["$transfer.gst", 0] }] },
                0,
              ],
            },
          },
          margin: { $sum: { $cond: [{ $eq: ["$transfer.takenBackAt", null] }, "$transfer.margin", 0] } },
          lastAt: { $max: "$createdAt" },
        },
      },
    ]),
    WalletEntry.aggregate([
      { $match: { tenantId, partnerId: { $in: ids }, type: { $in: SPEND }, reversedAt: null } },
      { $group: { _id: "$partnerId", spent: { $sum: { $multiply: ["$amount", -1] } }, activations: { $sum: 1 } } },
    ]),
  ]);
  const walletOf = new Map(wallets.map((w) => [String(w.partnerId), w]));
  const flowOf = new Map(flows.map((f) => [String(f._id), f]));
  const spendOf = new Map(spend.map((f) => [String(f._id), f]));
  const myDiscount = discountFor(settings, user);
  sendResponse(res, 200, "Channel partners", {
    myDiscount,
    walletsOn: canUseWallet(settings, user._id),
    funding: settings.cpFunding,
    channelPartners: cps.map((c) => {
      const w = walletOf.get(String(c._id));
      const f = flowOf.get(String(c._id)) || {};
      const sp = spendOf.get(String(c._id)) || {};
      return {
        id: c._id,
        name: c.name,
        email: c.email,
        walletOn: canUseWallet(settings, c._id),
        balance: round2((w?.balancePaise || 0) / 100),
        discount: cpDiscountFromDistributor(settings, user, w),
        discountSet: typeof w?.discountFromDistributor === "number",
        transferred: round2(f.transferred || 0),
        owed: round2(f.owed || 0),
        margin: round2(f.margin || 0),
        spent: round2(sp.spent || 0),
        activations: sp.activations || 0,
        lastTransferAt: f.lastAt || null,
      };
    }),
  });
});

export const setChannelPartnerTerms = catchAsync(async (req, res) => {
  const { tenantId, settings, user } = await me(req);
  if (user.role !== "distributor") throw new ApiError(403, "Only distributors set channel partner terms");
  const cp = await myChannelPartner(user._id, req.params.id);
  const ceiling = discountFor(settings, user);
  const raw = req.body?.discount;
  const discount = raw === null || raw === "" || raw === undefined ? null : Number(raw);
  if (discount !== null && (!Number.isFinite(discount) || discount < 0 || discount > ceiling)) {
    throw new ApiError(400, `The discount must be from 0 to ${ceiling}% (your own discount)`);
  }
  await Wallet.findOneAndUpdate(
    { tenantId, partnerId: cp._id },
    { $set: { discountFromDistributor: discount }, $setOnInsert: { partnerRole: "channel_partner", balancePaise: 0 } },
    { upsert: true }
  );
  await recordAudit({ action: "wallet.cp_terms", entityType: "wallet", entityId: cp._id, tenantId, entityLabel: cp.name, after: { discount }, subjectUserIds: [cp._id], req });
  sendResponse(res, 200, discount === null ? `${cp.name} gets the standard channel partner discount` : `${cp.name} now gets ${discount}% off credit from you`, { discount });
});

// ---------------------------------------------------------------- transfers (distributor → channel partner)

export const transferCredit = withTransaction(async (req, res, next, session) => {
  const { tenantId, settings, user } = await me(req, session);
  if (user.role !== "distributor") throw new ApiError(403, "Only distributors pass credit to channel partners");
  if (!canUseWallet(settings, user._id)) throw new ApiError(403, "Wallets aren't turned on for your account");
  const cp = await myChannelPartner(user._id, req.body?.channelPartnerId, session);
  if (!canUseWallet(settings, cp._id)) throw new ApiError(400, `${cp.name} can't use a wallet yet. Ask your organization to turn it on for them.`);

  const credit = round2(Number(req.body?.credit));
  if (!Number.isFinite(credit) || credit < 1 || credit > 10_000_000) throw new ApiError(400, "Enter the credit to pass on (₹1 or more)");
  const salesPerson = await ownSalesPerson(user._id, req.body?.salesPersonId, session);
  const note = req.body?.note ? String(req.body.note).trim().slice(0, 300) : null;
  const paid = req.body?.paid === true;
  const reference = req.body?.reference ? String(req.body.reference).trim().slice(0, 100) : null;

  const cpWallet = await Wallet.findOne({ tenantId, partnerId: cp._id }).session(session).lean();
  const discount = cpDiscountFromDistributor(settings, user, cpWallet);
  const myDiscount = discountFor(settings, user);
  const quote = priceCredit(credit, discount);
  const margin = round2((credit * (myDiscount - discount)) / 100);
  const transferId = new mongoose.Types.ObjectId().toString();
  const transfer = { discount, price: quote.subtotal, gst: quote.gst, margin, paidAt: paid ? new Date() : null, paidReference: paid ? reference : null, takenBackAt: null };

  // From the distributor's own balance only: credit given on trust by the organization isn't passed on
  const out = await postEntry({
    tenantId,
    partner: user,
    type: "transfer_out",
    amount: -credit,
    key: `transfer:${transferId}:out`,
    counterpartyId: cp._id,
    transferId,
    transfer,
    salesPersonId: salesPerson?._id || null,
    note,
    createdBy: req.user.staff?.id || user._id,
    session,
  });
  const inn = await postEntry({
    tenantId,
    partner: cp,
    type: "transfer_in",
    amount: credit,
    key: `transfer:${transferId}:in`,
    counterpartyId: user._id,
    transferId,
    transfer,
    note,
    createdBy: req.user.staff?.id || user._id,
    session,
  });
  await recordAudit({
    action: "wallet.transfer",
    entityType: "wallet",
    entityId: cp._id,
    tenantId,
    entityLabel: `${user.name} → ${cp.name}`,
    after: { credit, discount, price: quote.subtotal, gst: quote.gst, margin, paid },
    subjectUserIds: [user._id, cp._id],
    req,
  });
  sendResponse(res, 201, `₹${credit.toLocaleString("en-IN")} of credit passed to ${cp.name}`, {
    transferId,
    credit,
    discount,
    price: quote.subtotal,
    gst: quote.gst,
    total: quote.total,
    margin,
    balance: out.balanceAfter,
    theirBalance: inn.balanceAfter,
  });
});

const ownTransfer = async (tenantId, distributorId, transferId, session = null) => {
  if (!/^[a-f0-9]{24}$/.test(String(transferId || ""))) throw new ApiError(404, "Transfer not found");
  const out = await WalletEntry.findOne({ tenantId, transferId, type: "transfer_out", partnerId: distributorId }).session(session);
  if (!out) throw new ApiError(404, "Transfer not found");
  return out;
};

export const markTransferPaid = catchAsync(async (req, res) => {
  const { tenantId, user } = await me(req);
  const out = await ownTransfer(tenantId, user._id, req.params.transferId);
  if (out.transfer?.takenBackAt) throw new ApiError(409, "This transfer was taken back");
  const paid = req.body?.paid !== false;
  const reference = paid && req.body?.reference ? String(req.body.reference).trim().slice(0, 100) : null;
  // Payment status is the one thing that changes on a transfer line (amounts never do)
  await WalletEntry.updateMany(
    { tenantId, transferId: out.transferId },
    { $set: { "transfer.paidAt": paid ? new Date() : null, "transfer.paidReference": reference } }
  );
  await recordAudit({ action: paid ? "wallet.transfer_paid" : "wallet.transfer_unpaid", entityType: "wallet", entityId: out.counterpartyId, tenantId, entityLabel: out.transferId, after: { reference }, req });
  sendResponse(res, 200, paid ? "Marked as paid" : "Marked as not paid", { paid });
});

export const takeBackTransfer = withTransaction(async (req, res, next, session) => {
  const { tenantId, user } = await me(req, session);
  const out = await ownTransfer(tenantId, user._id, req.params.transferId, session);
  if (out.transfer?.takenBackAt) throw new ApiError(409, "This transfer was already taken back");
  if (out.transfer?.paidAt) throw new ApiError(409, "This transfer is marked as paid. Mark it as not paid first, or settle it with the channel partner.");
  const credit = -out.amount;
  const cp = await User.findById(out.counterpartyId).select("name role").session(session).lean();

  // Only credit they haven't spent can come back (no going below zero)
  await postEntry({ tenantId, partner: cp, type: "transfer_back", amount: -credit, key: `transfer:${out.transferId}:back:cp`, counterpartyId: user._id, transferId: out.transferId, note: "Taken back by the distributor", createdBy: user._id, session }).catch((err) => {
    if (err.statusCode === 402) throw new ApiError(409, `${cp.name} has already spent part of this credit, so it can't all come back`);
    throw err;
  });
  const back = await postEntry({ tenantId, partner: user, type: "transfer_back", amount: credit, key: `transfer:${out.transferId}:back:dist`, counterpartyId: cp._id, transferId: out.transferId, note: `Taken back from ${cp.name}`, createdBy: user._id, session });
  await WalletEntry.updateMany({ tenantId, transferId: out.transferId, type: { $in: ["transfer_out", "transfer_in"] } }, { $set: { "transfer.takenBackAt": new Date() } }, { session });
  await recordAudit({ action: "wallet.transfer_taken_back", entityType: "wallet", entityId: cp._id, tenantId, entityLabel: `${cp.name} → ${user.name}`, after: { credit }, subjectUserIds: [user._id, cp._id], req });
  sendResponse(res, 200, `₹${credit.toLocaleString("en-IN")} back in your wallet`, { balance: back.balanceAfter });
});

// ---------------------------------------------------------------- quote

export const quoteActivation = catchAsync(async (req, res) => {
  const { tenantId, settings } = await me(req);
  const { licenseTypeId, billingCycle } = req.query;
  if (!oid(licenseTypeId)) throw new ApiError(400, "Choose a plan");
  if (!BILLING_CYCLES.includes(billingCycle)) throw new ApiError(400, `billingCycle must be one of: ${BILLING_CYCLES.join(", ")}`);
  const plan = await LicenseType.findOne({ _id: licenseTypeId, tenantId }).lean();
  if (!plan) throw new ApiError(404, "Plan not found");
  const planUsers = getPlanUserLimit(plan);
  const users = req.query.users ? Number(req.query.users) : planUsers;
  if (!Number.isInteger(users) || users < planUsers) throw new ApiError(400, `Users must be a whole number from ${planUsers}`);
  sendResponse(res, 200, "Quote", { planUsers, users, ...priceActivation({ settings, plan, billingCycle, users, planUsers }) });
});

// ---------------------------------------------------------------- renewals worklist

// The customer licenses a partner serves: under their pools (and, for a distributor, under their
// channel partners' pools), a few levels down
const customerLicensesUnder = async (tenantId, partner) => {
  const team = [partner._id];
  if (partner.role === "distributor") {
    const cps = await User.find({ parentDistributor: partner._id, role: "channel_partner" }).select("_id").lean();
    team.push(...cps.map((c) => c._id));
  }
  let frontier = await License.find({ tenantId, ownerUserId: { $in: team } }).distinct("_id");
  const found = [];
  for (let depth = 0; frontier.length && depth < 4; depth++) {
    const children = await License.find({ tenantId, parentLicenseId: { $in: frontier } })
      .select("ownerUserId productId licenseTypeId status endDate startDate billingPeriod maxLimits lastSeenAt licenseKey parentLicenseId")
      .populate("ownerUserId", "name email role")
      .populate("productId", "name")
      .populate("licenseTypeId", "name price discountConfig features")
      .lean();
    for (const c of children) if (c.ownerUserId?.role === "customer") found.push(c);
    frontier = children.filter((c) => c.ownerUserId?.role !== "customer").map((c) => c._id);
  }
  return found;
};

const WINDOWS = { due30: [0, 30], due60: [0, 60], due90: [0, 90], overdue: [-90, 0], all: [-90, 90] };

export const renewalsWorklist = catchAsync(async (req, res) => {
  const { tenantId, settings, user } = await me(req);
  if (!["distributor", "channel_partner"].includes(user.role)) throw new ApiError(403, "For partners");
  const [fromDays, toDays] = WINDOWS[req.query.window] || WINDOWS.due30;
  const now = Date.now();
  const all = await customerLicensesUnder(tenantId, user);

  // Already arranged: a queued (or newer active) license for the same customer and product
  const nextByKey = new Set(
    all.filter((l) => l.status === "queued").map((l) => `${l.ownerUserId._id}:${l.productId?._id}`)
  );
  const rows = all.filter((l) => {
    if (!["active", "expired"].includes(l.status) || !l.endDate) return false;
    const days = (new Date(l.endDate).getTime() - now) / DAY;
    return days >= fromDays && days <= toDays;
  });
  const followUps = await RenewalFollowUp.find({ tenantId, partnerId: user._id, licenseId: { $in: rows.map((r) => r._id) } })
    .populate("salesPersonId", "name")
    .lean();
  const fuOf = new Map(followUps.map((f) => [String(f.licenseId), f]));
  const spFilter = oid(req.query.salesPersonId) ? String(req.query.salesPersonId) : null;

  const items = rows
    .map((l) => {
      const fu = fuOf.get(String(l._id));
      const users = getLicenseUserLimit(l, l.licenseTypeId);
      const planUsers = getPlanUserLimit(l.licenseTypeId);
      const cycle = BILLING_CYCLES.includes(l.billingPeriod) ? l.billingPeriod : "yearly";
      let renewCost = null;
      try {
        renewCost = priceActivation({ settings, plan: l.licenseTypeId, billingCycle: cycle, users: Math.max(users, planUsers), planUsers }).amount;
      } catch {
        renewCost = null;
      }
      return {
        licenseId: l._id,
        licenseKey: l.licenseKey,
        customer: { id: l.ownerUserId._id, name: l.ownerUserId.name, email: l.ownerUserId.email },
        product: l.productId ? { id: l.productId._id, name: l.productId.name } : null,
        plan: l.licenseTypeId ? { id: l.licenseTypeId._id, name: l.licenseTypeId.name } : null,
        billingCycle: cycle,
        users: Math.max(users, planUsers),
        status: l.status,
        endDate: l.endDate,
        daysLeft: Math.ceil((new Date(l.endDate).getTime() - now) / DAY),
        lastSeenAt: l.lastSeenAt || null,
        idle: !l.lastSeenAt || now - new Date(l.lastSeenAt).getTime() > 30 * DAY, // not used in 30 days
        renewalArranged: nextByKey.has(`${l.ownerUserId._id}:${l.productId?._id}`),
        renewCost,
        followUp: fu ? { at: fu.followUpAt, note: fu.note, salesPerson: fu.salesPersonId ? { id: fu.salesPersonId._id, name: fu.salesPersonId.name } : null } : null,
      };
    })
    .filter((r) => !spFilter || String(r.followUp?.salesPerson?.id || "") === spFilter)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  sendResponse(res, 200, "Renewals", {
    window: req.query.window || "due30",
    summary: {
      due: items.filter((i) => i.daysLeft >= 0 && !i.renewalArranged).length,
      overdue: items.filter((i) => i.daysLeft < 0 && !i.renewalArranged).length,
      arranged: items.filter((i) => i.renewalArranged).length,
      notUsed: items.filter((i) => i.idle).length,
    },
    items,
  });
});

export const saveFollowUp = catchAsync(async (req, res) => {
  const { tenantId, user } = await me(req);
  if (!["distributor", "channel_partner"].includes(user.role)) throw new ApiError(403, "For partners");
  if (!oid(req.params.licenseId)) throw new ApiError(404, "License not found");
  const mine = await customerLicensesUnder(tenantId, user);
  if (!mine.some((l) => String(l._id) === String(req.params.licenseId))) throw new ApiError(403, "This license isn't one of your customers'");
  const at = req.body?.followUpAt ? new Date(req.body.followUpAt) : null;
  if (at && Number.isNaN(at.getTime())) throw new ApiError(400, "That follow-up date isn't valid");
  const sp = await ownSalesPerson(user._id, req.body?.salesPersonId);
  const fu = await RenewalFollowUp.findOneAndUpdate(
    { tenantId, partnerId: user._id, licenseId: req.params.licenseId },
    { $set: { followUpAt: at, note: req.body?.note ? String(req.body.note).trim().slice(0, 500) : null, salesPersonId: sp?._id || null, updatedBy: req.user.staff?.id || user._id } },
    { upsert: true, new: true }
  ).lean();
  sendResponse(res, 200, "Follow-up saved", { followUp: { at: fu.followUpAt, note: fu.note, salesPersonId: fu.salesPersonId } });
});

// ---------------------------------------------------------------- dashboard

// Indian financial year: April to March
const fyStart = (d) => new Date(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1, 3, 1);
const rangeOf = (q) => {
  const now = new Date();
  switch (q.range) {
    case "quarter": {
      const m = now.getMonth() - (now.getMonth() % 3);
      return { from: new Date(now.getFullYear(), m, 1), to: now, label: "This quarter" };
    }
    case "fy":
      return { from: fyStart(now), to: now, label: "This financial year" };
    case "lastfy": {
      const start = fyStart(now);
      return { from: new Date(start.getFullYear() - 1, 3, 1), to: new Date(start.getTime() - 1), label: "Last financial year" };
    }
    case "custom": {
      const from = q.from && !Number.isNaN(Date.parse(q.from)) ? new Date(q.from) : new Date(now.getFullYear(), now.getMonth(), 1);
      const to = q.to && !Number.isNaN(Date.parse(q.to)) ? new Date(new Date(q.to).getTime() + DAY - 1) : now;
      return { from, to, label: "Custom" };
    }
    default:
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now, label: "This month" };
  }
};

export const partnerDashboard = catchAsync(async (req, res) => {
  const { tenantId, user } = await me(req);
  if (!["distributor", "channel_partner"].includes(user.role)) throw new ApiError(403, "For partners");
  const { from, to, label } = rangeOf(req.query);
  const inRange = { tenantId, partnerId: user._id, createdAt: { $gte: from, $lte: to } };

  const [byType, monthly, bySales, balance] = await Promise.all([
    WalletEntry.aggregate([
      { $match: inRange },
      {
        $group: {
          _id: "$type",
          amount: { $sum: { $cond: [{ $eq: ["$reversedAt", null] }, "$amount", 0] } },
          count: { $sum: { $cond: [{ $eq: ["$reversedAt", null] }, 1, 0] } },
          users: { $sum: { $cond: [{ $eq: ["$reversedAt", null] }, { $ifNull: ["$users", 0] }, 0] } },
          before: { $sum: { $cond: [{ $and: [{ $eq: ["$reversedAt", null] }, { $eq: ["$renewedBeforeExpiry", true] }] }, 1, 0] } },
          after: { $sum: { $cond: [{ $and: [{ $eq: ["$reversedAt", null] }, { $eq: ["$renewedBeforeExpiry", false] }] }, 1, 0] } },
          margin: { $sum: { $cond: [{ $eq: ["$transfer.takenBackAt", null] }, { $ifNull: ["$transfer.margin", 0] }, 0] } },
          owed: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$transfer.paidAt", null] }, { $eq: ["$transfer.takenBackAt", null] }, { $ne: ["$transfer.price", null] }] },
                { $add: [{ $ifNull: ["$transfer.price", 0] }, { $ifNull: ["$transfer.gst", 0] }] },
                0,
              ],
            },
          },
        },
      },
    ]),
    WalletEntry.aggregate([
      { $match: { ...inRange, type: { $in: SPEND }, reversedAt: null } },
      { $group: { _id: { m: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "Asia/Kolkata" } }, t: "$type" }, amount: { $sum: { $multiply: ["$amount", -1] } } } },
    ]),
    WalletEntry.aggregate([
      { $match: { ...inRange, type: { $in: [...SPEND, "transfer_out"] }, reversedAt: null, "transfer.takenBackAt": null } },
      { $group: { _id: "$salesPersonId", amount: { $sum: { $multiply: ["$amount", -1] } }, count: { $sum: 1 } } },
      { $lookup: { from: "salespeople", localField: "_id", foreignField: "_id", as: "sp", pipeline: [{ $project: { name: 1 } }] } },
      { $sort: { amount: -1 } },
    ]),
    balanceOf(tenantId, user._id),
  ]);

  const t = Object.fromEntries(byType.map((x) => [x._id, x]));
  const spent = (k) => round2(-(t[k]?.amount || 0));
  const months = {};
  for (const m of monthly) {
    months[m._id.m] ||= { month: m._id.m, activation: 0, renewal: 0, upgrade: 0, seats: 0 };
    months[m._id.m][m._id.t] = round2(m.amount);
  }

  // A distributor also sees what their channel partners did with the credit
  let network = null;
  if (user.role === "distributor") {
    const cpIds = await User.find({ parentDistributor: user._id, role: "channel_partner" }).distinct("_id");
    const [cpSpend] = await WalletEntry.aggregate([
      { $match: { tenantId, partnerId: { $in: cpIds }, type: { $in: SPEND }, reversedAt: null, createdAt: { $gte: from, $lte: to } } },
      { $group: { _id: null, amount: { $sum: { $multiply: ["$amount", -1] } }, count: { $sum: 1 } } },
    ]);
    network = {
      channelPartners: cpIds.length,
      transferred: round2(-(t.transfer_out?.amount || 0) - Math.max(0, t.transfer_back?.amount || 0)),
      margin: round2(t.transfer_out?.margin || 0),
      owed: round2(t.transfer_out?.owed || 0),
      cpRevenue: round2(cpSpend?.amount || 0),
      cpActivations: cpSpend?.count || 0,
    };
  }

  const renewals = t.renewal || {};
  sendResponse(res, 200, "Dashboard", {
    range: { from, to, label },
    balance,
    creditAdded: round2((t.topup?.amount || 0) + (t.transfer_in?.amount || 0)),
    newRevenue: spent("activation"),
    renewalRevenue: spent("renewal"),
    upgradeRevenue: spent("upgrade"),
    seatsRevenue: spent("seats"),
    newActivations: t.activation?.count || 0,
    renewals: renewals.count || 0,
    usersSold: (t.activation?.users || 0) + (t.renewal?.users || 0) + (t.upgrade?.users || 0),
    renewalsBeforeExpiry: renewals.before || 0,
    renewalsAfterExpiry: renewals.after || 0,
    monthly: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)),
    bySalesPerson: bySales.map((x) => ({ id: x._id, name: x._id ? x.sp?.[0]?.name || "Removed" : "Not assigned", amount: round2(x.amount), count: x.count })),
    network,
  });
});
