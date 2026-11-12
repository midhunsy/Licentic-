/**
 * Partner wallets: prepaid credit.
 *
 * A partner buys credit at a discount (₹10,000 of credit for ₹5,000 + GST at 50%) and spends it
 * at list price, before GST, to activate customers. Every change is a line in the ledger
 * (WalletEntry) and moves the balance in the same database transaction.
 *
 * Licenses come from the organization's pool: each activation moves one unit into the partner's
 * "wallet pool" and allocates it from there, so customers sit under the partner as usual.
 */
import Transaction from "../models/transaction.model.js";
import License from "../models/license.model.js";
import { WalletSettings, Wallet, WalletEntry } from "../models/wallet.model.js";
import { withGst, round2, toPaise, priceForCycle } from "./pricing.service.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { issueInvoice } from "./gst.service.js";
import ApiError from "../utils/ApiError.js";

export const DEFAULT_SETTINGS = {
  enabled: false,
  scope: "all",
  partnerIds: [],
  defaultDiscount: { distributor: 0, channel_partner: 0 },
  minTopUp: 10000,
  topUpMultiple: 10000,
  reversalDays: 3,
  lowBalance: 5000,
  partnerTerms: [],
  cpFunding: "distributor",
  volumeTiers: [],
  bonusMonths: { monthly: 0, quarterly: 0, "half-yearly": 0, yearly: 0 },
};

const sameId = (a, b) => String(a?._id || a || "") === String(b?._id || b || "");
const rupees = (paise) => round2((paise || 0) / 100);

export const getWalletSettings = async (tenantId) => {
  const doc = await withoutTenantScope(() => WalletSettings.findOne({ tenantId }).lean());
  return doc
    ? {
        ...DEFAULT_SETTINGS,
        ...doc,
        defaultDiscount: { ...DEFAULT_SETTINGS.defaultDiscount, ...doc.defaultDiscount },
        bonusMonths: { ...DEFAULT_SETTINGS.bonusMonths, ...(doc.bonusMonths || {}) },
        volumeTiers: doc.volumeTiers || [],
        cpFunding: doc.cpFunding || DEFAULT_SETTINGS.cpFunding,
      }
    : { ...DEFAULT_SETTINGS, tenantId };
};

const termsFor = (settings, partnerId) => (settings.partnerTerms || []).find((t) => sameId(t.partnerId, partnerId));

// A partner's own discount wins over the rate for their role
export const discountFor = (settings, partner) => {
  const own = termsFor(settings, partner._id)?.discount;
  return typeof own === "number" ? own : Number(settings.defaultDiscount?.[partner.role]) || 0;
};

export const creditLimitFor = (settings, partnerId) => Number(termsFor(settings, partnerId)?.creditLimit) || 0;

/** A channel partner under a distributor gets credit from that distributor (unless the organization says otherwise). */
export const fundedByDistributor = (settings, partner) =>
  partner?.role === "channel_partner" && !!partner.parentDistributor && settings.cpFunding !== "direct";

/**
 * A channel partner's discount on credit from their distributor: what the distributor set for them,
 * else the organization's channel-partner rate; never above the distributor's own discount, so the
 * distributor never sells credit below what it cost them.
 */
export const cpDiscountFromDistributor = (settings, distributor, cpWallet) => {
  const ceiling = discountFor(settings, distributor);
  const own = cpWallet?.discountFromDistributor;
  const wanted = typeof own === "number" ? own : Number(settings.defaultDiscount?.channel_partner) || 0;
  return Math.min(wanted, ceiling);
};

/** The volume discount for activating this many users at once (the best tier reached). */
export const volumeDiscountFor = (settings, users) =>
  (settings.volumeTiers || []).reduce((best, t) => (users >= t.minUsers && t.discount > best ? t.discount : best), 0);

/**
 * What an activation takes from a wallet: the plan's list price for that many users and billing
 * cycle, less any volume discount. Bonus months come with it for free.
 */
export const priceActivation = ({ settings, plan, billingCycle, users, planUsers }) => {
  const list = priceForCycle(plan, billingCycle, users).subtotal;
  const volumeDiscount = users > planUsers ? volumeDiscountFor(settings, users) : 0;
  return {
    list,
    volumeDiscount,
    amount: round2(list * (1 - volumeDiscount / 100)),
    bonusMonths: Number(settings.bonusMonths?.[billingCycle]) || 0,
  };
};

export const canUseWallet = (settings, partnerId) =>
  !!settings.enabled && (settings.scope !== "selected" || (settings.partnerIds || []).some((id) => sameId(id, partnerId)));

/** What a partner pays for an amount of credit: the discounted price, then GST on that. */
export const quoteTopUp = (settings, partner, credit) => {
  const value = Number(credit);
  if (!Number.isFinite(value) || value <= 0) throw new ApiError(400, "Enter the amount of credit to buy");
  if (value < settings.minTopUp) throw new ApiError(400, `The minimum top-up is ₹${settings.minTopUp.toLocaleString("en-IN")} of credit`);
  if (settings.topUpMultiple > 0 && value % settings.topUpMultiple !== 0) {
    throw new ApiError(400, `Credit is sold in multiples of ₹${settings.topUpMultiple.toLocaleString("en-IN")}`);
  }
  return priceCredit(value, discountFor(settings, partner));
};

export const priceCredit = (credit, discount) => {
  const { subtotal, gst, total } = withGst(round2(credit * (1 - discount / 100)));
  return { credit, discount, subtotal, gst, total };
};

export const balanceOf = async (tenantId, partnerId) => {
  const wallet = await withoutTenantScope(() => Wallet.findOne({ tenantId, partnerId }).lean());
  return rupees(wallet?.balancePaise);
};

/**
 * Posts one line to a wallet and moves the balance, atomically. `key` names what the line is for:
 * posting the same key again changes nothing. Spending is refused past the balance plus any credit
 * limit, unless `force` is set (a refund must take back what was refunded, whatever is left).
 * Pass a session: the caller's database transaction covers the line and the balance together.
 */
export const postEntry = async ({ tenantId, partner, type, amount, key, session = null, creditLimit = 0, force = false, ...details }) => {
  const existing = await WalletEntry.findOne({ tenantId, key }).session(session);
  if (existing) return existing;

  const paise = toPaise(amount);
  const filter = { tenantId, partnerId: partner._id };
  if (paise < 0 && !force) filter.balancePaise = { $gte: -paise - toPaise(creditLimit) };

  const wallet = await Wallet.findOneAndUpdate(
    filter,
    { $inc: { balancePaise: paise }, $setOnInsert: { partnerRole: partner.role }, ...(paise > 0 ? { $set: { lowBalanceNotifiedAt: null } } : {}) },
    { new: true, upsert: paise >= 0 || force, session }
  );
  if (!wallet) {
    const balance = await Wallet.findOne({ tenantId, partnerId: partner._id }).session(session).lean();
    throw new ApiError(
      402,
      `Not enough credit: this needs ₹${(-amount).toLocaleString("en-IN")}, your balance is ₹${rupees(balance?.balancePaise).toLocaleString("en-IN")}. Top up your wallet first.`
    );
  }

  const [entry] = await WalletEntry.create(
    [{ tenantId, partnerId: partner._id, type, amount: round2(amount), balanceAfter: rupees(wallet.balancePaise), key, ...details }],
    { session }
  );
  return entry;
};

/** A paid top-up: called from the payment webhook, inside its database transaction. */
export const fulfilTopUp = async ({ transactionId, paymentId, session }) => {
  const txn = await Transaction.findById(transactionId).session(session);
  const { credit, role } = txn.notes?.wallet || {};
  const entry = await postEntry({
    tenantId: txn.tenantId,
    partner: { _id: txn.userId, role },
    type: "topup",
    amount: credit,
    key: `topup:${txn._id}`,
    transactionId: txn._id,
    reference: paymentId,
    session,
  });
  txn.status = "SUCCESS";
  txn.transactionId = paymentId;
  txn.invoiceDate = txn.invoiceDate || new Date();
  await issueInvoice(txn, session);
  await txn.save({ session });
  return { transaction: txn, entry };
};

/** A refunded top-up takes back the matching share of its credit (the balance may go below zero). */
export const refundTopUp = async ({ transaction, refundId, refundAmount, session = null }) => {
  const { credit, role } = transaction.notes?.wallet || {};
  if (!credit) return null;
  const share = Math.min(1, Number(refundAmount) / Number(transaction.amount || 1));
  return postEntry({
    tenantId: transaction.tenantId,
    partner: { _id: transaction.userId, role },
    type: "refund",
    amount: -round2(credit * share),
    key: `refund:${refundId}`,
    transactionId: transaction._id,
    reference: refundId,
    note: "Top-up refunded",
    force: true,
    session,
  });
};

/**
 * Moves one unit of a plan from the organization's pool into the partner's wallet pool and returns
 * that pool, ready to allocate from. Runs inside the caller's database transaction.
 */
export const reserveUnit = async ({ tenantId, partner, licenseTypeId, session }) => {
  const now = new Date();
  const candidates = await License.find({
    tenantId,
    licenseTypeId,
    parentLicenseId: null,
    remainingUnits: { $gte: 1 },
    endDate: { $gt: now },
    status: { $nin: ["revoked", "suspended", "expired"] },
  })
    .sort({ remainingUnits: -1 })
    .limit(5)
    .session(session);

  let root = null;
  for (const pool of candidates) {
    root = await License.findOneAndUpdate(
      { _id: pool._id, remainingUnits: { $gte: 1 } },
      { $inc: { allocatedUnits: 1, remainingUnits: -1 } },
      { new: true, session }
    );
    if (root) break;
  }
  if (!root) throw new ApiError(409, "This plan is out of stock. Please contact your organization.");

  const existing = await License.findOneAndUpdate(
    { tenantId, ownerUserId: partner._id, licenseTypeId, walletPool: true, parentLicenseId: root._id, status: { $in: ["inactive", "active"] } },
    { $inc: { totalUnits: 1, remainingUnits: 1 }, $max: { endDate: root.endDate } },
    { new: true, session }
  );
  if (existing) return existing;

  const [pool] = await License.create(
    [
      {
        tenantId,
        licenseTypeId,
        productId: root.productId,
        ownerUserId: partner._id,
        parentLicenseId: root._id,
        createdBy: root.createdBy,
        maxLimits: root.maxLimits,
        totalUnits: 1,
        allocatedUnits: 0,
        remainingUnits: 1,
        startDate: now,
        endDate: root.endDate,
        billingPeriod: root.billingPeriod,
        validityDays: root.validityDays,
        status: "inactive",
        walletPool: true,
      },
    ],
    { session }
  );
  return pool;
};
