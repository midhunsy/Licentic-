/**
 * Partner referrals (track only). See models/referral.model.js.
 *
 * Flow: a partner shares https://<dashboard>/r/<code>. The page records the click and sends the
 * visitor on to the link's landing (Licentic checkout for a plan, or the product's website) with
 * ?ref=<code>. The checkout page, the pricing widget and product backends pass that code to
 * POST /api/lms/purchase-license, which ties the purchase (and a new customer) to the partner.
 * Each paid purchase, renewal and refund of a referred customer is recorded afterwards.
 */
import crypto from "crypto";
import mongoose from "mongoose";
import logger from "../config/logger.config.js";
import { ReferralLink, ReferralEvent } from "../models/referral.model.js";
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import Transaction from "../models/transaction.model.js";
import ApiError from "../utils/ApiError.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { getCorsOrigins, normalizeOrigin } from "./corsStore.js";
import { accrueReferralReward, reverseReferralReward } from "./referralRewards.service.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
const CODE_RE = /^[A-Z2-9]{6,12}$/;
export const PARTNER_ROLES = ["distributor", "channel_partner"];

const newCode = () => Array.from(crypto.randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join("");
export const isReferralCode = (code) => CODE_RE.test(String(code || "").trim().toUpperCase());

/** The partners whose referrals a person may see: everyone (organization), a distributor's team, or themself. */
export const referralScope = async (user) => {
  if (!PARTNER_ROLES.includes(user.role)) return null; // organization / staff: all partners
  const ids = [new mongoose.Types.ObjectId(String(user.userid || user._id))];
  if (user.role === "distributor") {
    const cps = await User.find({ parentDistributor: ids[0], role: "channel_partner" }).select("_id").lean();
    ids.push(...cps.map((c) => c._id));
  }
  return ids;
};

const dashboardBase = () => String(process.env.FRONTEND_URL || process.env.CLIENT_URL || "").replace(/\/+$/, "");
export const shareUrl = (code) => `${dashboardBase()}/r/${code}`;

/** Where a link sends people, with ?ref=<code> so the purchase can be credited. */
export const landingUrl = (link) => {
  const base = link.landing?.type === "checkout" ? `${dashboardBase()}/buy/${link.landing.licenseId}` : link.landing?.url;
  if (!base) return null;
  const url = new URL(base);
  url.searchParams.set("ref", link.code);
  return url.toString();
};

/** A plan's pool that can be bought, for a checkout landing. */
const checkoutPool = (productId, licenseId) =>
  License.findOne({ _id: licenseId, productId, parentLicenseId: null, status: { $nin: ["revoked", "suspended", "expired"] } })
    .select("_id licenseTypeId")
    .lean();

/** Checks a landing and returns it as stored. Website landings must be on the allowed-websites list. */
export const cleanLanding = async (productId, landing = {}) => {
  if (landing.type === "checkout") {
    if (!mongoose.isValidObjectId(landing.licenseId)) throw new ApiError(400, "Pick the plan the link opens at checkout");
    const pool = await checkoutPool(productId, landing.licenseId);
    if (!pool) throw new ApiError(400, "That plan isn't on sale for this product");
    return { type: "checkout", licenseId: pool._id, url: null };
  }
  if (landing.type === "website") {
    let url;
    try {
      url = new URL(String(landing.url || "").trim());
    } catch {
      throw new ApiError(400, "Enter the full website address, e.g. https://geotrack.example/pricing");
    }
    if (!["http:", "https:"].includes(url.protocol)) throw new ApiError(400, "The website address must start with https://");
    // Only sites the platform trusts: a referral link must never become a way to send people anywhere
    if (!getCorsOrigins().includes(normalizeOrigin(url.origin))) {
      throw new ApiError(400, `${url.origin} isn't on the allowed websites list (System Settings). Ask your organization to add it.`);
    }
    url.searchParams.delete("ref");
    return { type: "website", licenseId: null, url: url.toString().slice(0, 500) };
  }
  throw new ApiError(400, "Choose where the link opens: checkout or website");
};

export const createReferralLink = async ({ partnerId, productId, label, landing, createdBy }) => {
  const clean = await cleanLanding(productId, landing);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await ReferralLink.create({
        code: newCode(),
        partnerId,
        productId,
        label: label ? String(label).trim().slice(0, 80) : null,
        landing: clean,
        createdBy,
      });
    } catch (err) {
      if (err.code !== 11000) throw err; // code taken: try another
    }
  }
  throw new ApiError(500, "Could not create a unique code; please try again");
};

/** Public: a click on /r/<code>. Returns where to send the visitor, or null when the link is off. */
export const recordVisit = async (code, { visitorId, referrerUrl } = {}) => {
  const clean = String(code || "").trim().toUpperCase();
  if (!isReferralCode(clean)) return null;
  const link = await withoutTenantScope(() =>
    ReferralLink.findOneAndUpdate({ code: clean, active: true }, { $inc: { clicks: 1 }, $set: { lastClickAt: new Date() } }, { new: true }).lean()
  );
  if (!link) return null;
  await withoutTenantScope(() =>
    ReferralEvent.create({
      tenantId: link.tenantId,
      type: "click",
      linkId: link._id,
      code: link.code,
      partnerId: link.partnerId,
      productId: link.productId,
      visitorId: visitorId ? String(visitorId).replace(/[^\w-]/g, "").slice(0, 64) : null,
      referrerUrl: referrerUrl && /^https?:\/\//i.test(referrerUrl) ? String(referrerUrl).slice(0, 300) : null,
    })
  ).catch((err) => logger.warn("Referral click not recorded", { error: err.message }));
  return landingUrl(link);
};

/** The active link for a code, when it may credit a purchase of this product in this organization. */
export const findReferralLink = async ({ code, tenantId, productId }) => {
  const clean = String(code || "").trim().toUpperCase();
  if (!isReferralCode(clean)) return null;
  return withoutTenantScope(() =>
    ReferralLink.findOne({ code: clean, active: true, tenantId, productId }).select("_id code partnerId productId tenantId").lean()
  );
};

/**
 * A purchase is starting: decide which referral it carries. A referral link credits a new
 * customer (first touch); a customer who already has a referrer keeps theirs.
 */
export const referralForPurchase = async ({ user, isNewUser, code, tenantId, productId }) => {
  if (user.referredBy?.partnerId) {
    return { linkId: user.referredBy.linkId, partnerId: user.referredBy.partnerId, code: user.referredBy.code };
  }
  const link = code ? await findReferralLink({ code, tenantId, productId }) : null;
  if (!link) return null;
  // A partner's own account buying through their link isn't a referral
  if (String(link.partnerId) === String(user._id)) return null;
  const at = new Date();
  await withoutTenantScope(() =>
    User.updateOne(
      { _id: user._id, "referredBy.partnerId": { $exists: false } },
      { $set: { referredBy: { partnerId: link.partnerId, linkId: link._id, code: link.code, at } } }
    )
  );
  if (isNewUser) {
    await withoutTenantScope(() =>
      ReferralEvent.create({ tenantId, type: "signup", linkId: link._id, code: link.code, partnerId: link.partnerId, productId, customerId: user._id })
    ).catch((err) => logger.warn("Referral sign-up not recorded", { error: err.message }));
  }
  return { linkId: link._id, partnerId: link.partnerId, code: link.code };
};

/** After a payment succeeds (new license, renewal, upgrade, extra users): credit the referrer. Never throws. */
export const recordReferralPayment = async (transactionId) => {
  try {
    const txn = await withoutTenantScope(() =>
      Transaction.findById(transactionId).select("userId licenseId createdLicenseId amount subtotal gstAmount referral tenantId status").lean()
    );
    if (!txn || !txn.userId || !(txn.amount > 0)) return null;
    let referral = txn.referral?.partnerId ? txn.referral : null;
    if (!referral) {
      const customer = await withoutTenantScope(() => User.findById(txn.userId).select("referredBy").lean());
      if (customer?.referredBy?.partnerId) referral = customer.referredBy;
    }
    if (!referral) return null;
    const pool = txn.licenseId ? await withoutTenantScope(() => License.findById(txn.licenseId).select("productId").lean()) : null;
    const earlier = await withoutTenantScope(() => ReferralEvent.exists({ customerId: txn.userId, type: "purchase" }));
    const event = await withoutTenantScope(() =>
      ReferralEvent.create({
        tenantId: txn.tenantId,
        type: "purchase",
        linkId: referral.linkId || null,
        code: referral.code || null,
        partnerId: referral.partnerId,
        productId: pool?.productId || null,
        customerId: txn.userId,
        transactionId: txn._id,
        licenseId: txn.createdLicenseId || null,
        amount: txn.amount,
        firstPurchase: !earlier,
      })
    );
    // The partner's reward, when the organization's referral program pays one
    await accrueReferralReward({
      txn,
      partnerId: referral.partnerId,
      linkId: referral.linkId || null,
      customerId: txn.userId,
      productId: pool?.productId || null,
      firstPurchase: !earlier,
    }).catch((err) => logger.warn("Referral reward not recorded", { transactionId: String(transactionId), error: err.message }));
    return event;
  } catch (err) {
    if (err.code !== 11000) logger.warn("Referral purchase not recorded", { transactionId: String(transactionId), error: err.message });
    return null;
  }
};

/** After a refund: take it off the referrer's revenue, and cancel or reduce their reward. Never throws. */
export const recordReferralRefund = async (transactionId, refundAmount, { refundId = null, full = false } = {}) => {
  try {
    const purchase = await withoutTenantScope(() => ReferralEvent.findOne({ transactionId, type: "purchase" }).lean());
    if (!purchase || !(refundAmount > 0)) return null;
    if (refundId && (await withoutTenantScope(() => ReferralEvent.exists({ refundId })))) return null; // already recorded
    await reverseReferralReward({ transactionId, refundId, refundAmount, paidAmount: purchase.amount, full }).catch((err) =>
      logger.warn("Referral reward not reversed", { transactionId: String(transactionId), error: err.message })
    );
    return await withoutTenantScope(() =>
      ReferralEvent.create({
        tenantId: purchase.tenantId,
        type: "refund",
        linkId: purchase.linkId,
        code: purchase.code,
        partnerId: purchase.partnerId,
        productId: purchase.productId,
        customerId: purchase.customerId,
        licenseId: purchase.licenseId,
        amount: -Math.abs(refundAmount),
        refundId: refundId || null,
      })
    );
  } catch (err) {
    if (err.code === 11000) return null; // a retried webhook racing the first
    logger.warn("Referral refund not recorded", { transactionId: String(transactionId), error: err.message });
    return null;
  }
};
