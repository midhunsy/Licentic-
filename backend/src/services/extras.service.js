/**
 * Buying more on an active license from the customer portal: more of the plan's own quantity
 * (its users / seats, e.g. "WhatsApp numbers") at the plan price, or more of a plan add-on
 * (e.g. extra dashboard users) at the add-on's price. Priced for the days left in the term;
 * the Razorpay webhook raises the limit once the payment is captured.
 */
import License from "../models/license.model.js";
import Transaction from "../models/transaction.model.js";
import ApiError from "../utils/ApiError.js";
import logger from "../config/logger.config.js";
import { getFeatureRegistryDoc } from "./featureRegistryStore.js";
import { getLicenseUserLimit, getPlanUserLimit, round2, toPaise, withGst } from "./pricing.service.js";
import { getRazorpay } from "./renewal.service.js";

const DAY = 24 * 60 * 60 * 1000;
export const MAX_EXTRA_AT_ONCE = 100;
export const MAIN_SLUG = "user-limit";
const read = (m, k) => (m instanceof Map ? m.get(k) : m?.[k]);

/** Price of one unit for one day: a fixed-length plan's prices are for its whole term, others per month */
export const perDay = (plan, price, perDayUnit = false) =>
  perDayUnit ? price : plan?.fixedDays ? price / plan.fixedDays : price / 30;

/** What a customer can buy more of on this license, with the current count of each */
export const buyableItems = async (license) => {
  const plan = license.licenseTypeId;
  const items = [];
  const price = Number(plan?.price?.amount) || 0;
  if (price > 0) {
    const registry = await getFeatureRegistryDoc(license.productId?._id || license.productId).catch(() => null);
    const feature = (registry?.features || []).find((f) => ["user-limit", "users", "user"].includes(f.featureSlug));
    items.push({
      slug: MAIN_SLUG,
      label: feature?.displayName || "Users",
      unitPrice: price,
      perDayUnit: plan.price?.priceUnit === "per_user_per_day",
      included: getPlanUserLimit(plan),
      current: getLicenseUserLimit(license, plan),
    });
  }
  for (const a of plan?.addOns || []) {
    if (!(Number(a.price) > 0)) continue;
    const live = Number(read(license.maxLimits, a.slug));
    items.push({
      slug: a.slug,
      label: a.label || a.slug,
      unitPrice: Number(a.price),
      perDayUnit: false,
      included: Number(a.included) || 0,
      current: Number.isFinite(live) && live > 0 ? live : Number(a.included) || 0,
    });
  }
  return items;
};

/** Pre-GST price of `add` more units of an item until the license ends */
export const quoteItem = (license, item, add, now = new Date()) => {
  const n = Number(add);
  if (!Number.isInteger(n) || n < 1) throw new ApiError(400, "Add at least one");
  if (n > MAX_EXTRA_AT_ONCE) throw new ApiError(400, `Add at most ${MAX_EXTRA_AT_ONCE} at a time`);
  if (license.status !== "active") throw new ApiError(400, `This license is ${license.status}; you can add to an active license only`);
  const remainingDays = Math.ceil((new Date(license.endDate) - now) / DAY);
  if (remainingDays <= 0) throw new ApiError(400, "This license has ended. Renew it first.");
  // never more than a full term per unit, even when a renewal queued days beyond it
  const termDays = license.licenseTypeId?.fixedDays || Math.ceil((new Date(license.endDate) - new Date(license.startDate)) / DAY) || remainingDays;
  const days = Math.min(remainingDays, Math.max(termDays, 1));
  const perUnit = round2(perDay(license.licenseTypeId, item.unitPrice, item.perDayUnit) * days);
  const subtotal = Math.max(round2(perUnit * n), 1);
  return { add: n, perUnit, remainingDays, currentLimit: item.current, newLimit: item.current + n, ...withGst(subtotal) };
};

const loadOwned = async (licenseId, userId) => {
  const license = await License.findById(licenseId).populate("licenseTypeId").populate("productId");
  if (!license) throw new ApiError(404, "License not found");
  if (String(license.ownerUserId) !== String(userId)) throw new ApiError(403, "This license is not yours");
  if (!license.licenseTypeId) throw new ApiError(409, "This plan is no longer available");
  return license;
};

/** Items with today's price of one more, for the portal */
export const listExtras = async ({ licenseId, userId }) => {
  const license = await loadOwned(licenseId, userId);
  const items = await buyableItems(license);
  const active = license.status === "active" && new Date(license.endDate) > new Date();
  return {
    licenseId: license._id,
    status: license.status,
    endDate: license.endDate,
    fixedDays: license.licenseTypeId.fixedDays || null,
    items: items.map((it) => ({
      slug: it.slug, label: it.label, unitPrice: it.unitPrice, included: it.included, current: it.current,
      oneMore: active ? quoteItem(license, it, 1) : null,
    })),
  };
};

/** Creates the pending purchase and its Razorpay order; the webhook applies it once paid */
export const startExtraOrder = async ({ licenseId, userId, slug, add }) => {
  const license = await loadOwned(licenseId, userId);
  const item = (await buyableItems(license)).find((i) => i.slug === slug);
  if (!item) throw new ApiError(400, "This plan has nothing like that to add");
  const q = quoteItem(license, item, add);

  // an unpaid earlier order for this license is replaced
  const pending = await Transaction.find({ licenseId: license._id, transactionType: "USER_LIMIT_UPGRADE", status: "PENDING" });
  for (const t of pending) {
    if (t.orderId) await getRazorpay().orders.cancel?.(t.orderId).catch(() => {});
    t.status = "CANCELLED"; t.cancelledAt = new Date(); t.failureReason = "Superseded by a new order";
    await t.save();
  }

  const transaction = await Transaction.create({
    transactionType: "USER_LIMIT_UPGRADE",
    userId: license.ownerUserId,
    licenseId: license._id,
    licenseTypeId: license.licenseTypeId._id,
    subtotal: q.subtotal,
    gstAmount: q.gst,
    amount: q.total,
    currency: "INR",
    status: "PENDING",
    upgradeMetadata: {
      currentUserLimit: q.currentLimit,
      newUserLimit: q.newLimit,
      additionalUsers: q.add,
      remainingDays: q.remainingDays,
      proratedCostPerUser: q.perUnit,
      limitKey: item.slug,
      limitLabel: item.label,
      included: item.included,
    },
  });
  try {
    const order = await getRazorpay().orders.create({
      amount: toPaise(q.total),
      currency: "INR",
      receipt: `extras_${transaction._id}`,
      notes: { transactionId: transaction._id.toString(), licenseId: license._id.toString(), limitKey: item.slug, add: String(q.add) },
    });
    transaction.orderId = order.id;
    await transaction.save();
  } catch (err) {
    transaction.status = "FAILED";
    transaction.failureReason = `Razorpay order creation failed: ${err.message || err.error?.description}`;
    await transaction.save();
    throw new ApiError(502, "Could not start the payment. Please try again.");
  }
  logger.info("Extras order created", { transactionId: transaction._id, licenseId, slug, add: q.add });
  return {
    transactionId: transaction._id,
    orderId: transaction.orderId,
    amount: q.total,
    amountInPaise: toPaise(q.total),
    currency: "INR",
    key: process.env.RAZORPAY_KEY_ID,
    pricing: { subtotal: q.subtotal, gst: q.gst, total: q.total, perUnit: q.perUnit, remainingDays: q.remainingDays },
    item: { slug: item.slug, label: item.label, from: q.currentLimit, to: q.newLimit },
    licenseDetails: { product: license.productId?.name, licenseType: license.licenseTypeId.name },
  };
};

/**
 * Applies a paid add-on purchase (not the plan's own quantity, which the webhook's seat-upgrade
 * path handles) inside the caller's DB transaction. Throws when it no longer applies.
 */
export const applyAddOnPurchase = async (license, transaction, session) => {
  const meta = transaction.upgradeMetadata || {};
  const key = meta.limitKey;
  const live = Number(read(license.maxLimits, key));
  const current = Number.isFinite(live) && live > 0 ? live : Number(meta.currentUserLimit) || 0;
  if (!(meta.newUserLimit > current)) throw new ApiError(409, `${meta.limitLabel || key} is already ${current}`);
  if (!(license.maxLimits instanceof Map)) license.maxLimits = new Map(Object.entries(license.maxLimits || {}));
  license.maxLimits.set(key, meta.newUserLimit);
  if (!(license.purchasedExtras instanceof Map)) license.purchasedExtras = new Map(Object.entries(license.purchasedExtras || {}));
  license.purchasedExtras.set(key, Math.max(0, meta.newUserLimit - (Number(meta.included) || 0)));
  license.hasPurchasedExtras = true;
  license.priceSnapshot = {
    subtotal: round2((license.priceSnapshot?.subtotal || 0) + (transaction.subtotal || 0)),
    gst: round2((license.priceSnapshot?.gst || 0) + (transaction.gstAmount || 0)),
    finalAmount: round2((license.priceSnapshot?.finalAmount || 0) + (transaction.amount || 0)),
  };
  license.markModified("maxLimits");
  license.markModified("purchasedExtras");
  license.markModified("priceSnapshot");
  await license.save({ session });
  return { key, previous: current, value: meta.newUserLimit };
};
