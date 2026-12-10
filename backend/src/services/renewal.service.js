import Razorpay from "razorpay";
import License from "../models/license.model.js";
import Product from "../models/product.model.js";
import User from "../models/user.model.js";
import Transaction from "../models/transaction.model.js";
import ApiError from "../utils/ApiError.js";
import { generateLicenseKey } from "../utils/generateLicenseKey.js";
import {
  sendManualRenewalSuccessEmail,
  sendAutoRenewalSuccessEmail,
  sendAutoRenewalReminderEmail,
} from "./email/email.service.js";
import logger from "../config/logger.config.js";
import crypto from "crypto";
import axios from "axios";
import {
  assertBillingCycle,
  getLicenseUserLimit,
  priceForCycle,
  addOnsSubtotal,
  round2,
  withGst,
  toPaise,
  addBillingCycle,
} from "./pricing.service.js";
import { issueInvoice } from "./gst.service.js";

let razorpayClient;
// Test seam: the harness swaps in a fake client so no real Razorpay calls are made
export const setRazorpayClient = (client) => {
  razorpayClient = client;
};
const razorpay = () => {
  razorpayClient ||= new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
  return razorpayClient;
};

export const getRazorpay = () => razorpay(); // shared with the extras purchase (same test seam)

// Renewal price: same plan, same seat count (plan seats plus any extra seats bought), plus its add-ons
export const quoteRenewal = (license, billingCycle) => {
  const userCount = getLicenseUserLimit(license, license.licenseTypeId);
  const { subtotal } = priceForCycle(license.licenseTypeId, billingCycle, userCount);
  return { ...withGst(round2(subtotal + addOnsSubtotal(license, billingCycle))), userCount };
};

// Cancels an unpaid renewal so a fresh order can replace it
const cancelPendingRenewals = async (licenseId) => {
  const pending = await Transaction.find({ renewalFromLicenseId: licenseId, status: "PENDING" });
  for (const txn of pending) {
    if (txn.orderId) {
      try {
        await razorpay().orders.cancel(txn.orderId);
      } catch (err) {
        // Already expired or paid at Razorpay; the webhook settles a paid one
        logger.warn("Could not cancel renewal order", { orderId: txn.orderId, error: err.message });
      }
    }
    txn.status = "CANCELLED";
    txn.cancelledAt = new Date();
    txn.failureReason = "Superseded by a new renewal request";
    await txn.save();
  }
};

/**
 * Creates a renewal transaction plus its Razorpay order. The license is extended
 * only when the payment webhook confirms the payment (see activateRenewal).
 */
const createRenewalOrder = async ({ license, billingCycle, isAutoRenewal = false }) => {
  const { subtotal, gst, total, userCount } = quoteRenewal(license, billingCycle);
  if (!(total > 0)) throw new ApiError(400, "This plan is free and doesn't need a paid renewal");

  const transaction = await Transaction.create({
    userId: license.ownerUserId?._id || license.ownerUserId,
    licenseId: license._id,
    licenseTypeId: license.licenseTypeId._id,
    billingCycle,
    subtotal,
    gstAmount: gst,
    amount: total,
    currency: "INR",
    status: "PENDING",
    isRenewal: true,
    isAutoRenewal,
    renewalFromLicenseId: license._id,
    notes: { userCount },
  });

  try {
    const order = await razorpay().orders.create({
      amount: toPaise(total),
      currency: "INR",
      receipt: `renewal_${transaction._id}`,
      notes: {
        transactionId: transaction._id.toString(),
        licenseId: license._id.toString(),
        isRenewal: "true",
        isAutoRenewal: String(isAutoRenewal),
      },
    });
    transaction.orderId = order.id;
    await transaction.save();
  } catch (err) {
    transaction.status = "FAILED";
    transaction.failureReason = `Razorpay order creation failed: ${err.message || err.error?.description}`;
    await transaction.save();
    throw new ApiError(502, "Could not start the payment. Please try again.");
  }

  return transaction;
};

// ============================================================================
// MANUAL RENEWAL (User clicks "Renew Now" on dashboard)
// ============================================================================
export const initiateManualRenewal = async ({ licenseId, userId, billingCycle }) => {
  assertBillingCycle(billingCycle);

  const oldLicense = await License.findById(licenseId)
    .populate("licenseTypeId")
    .populate("productId");

  if (!oldLicense) {
    throw new ApiError(404, "License not found");
  }

  if (String(oldLicense.ownerUserId) !== String(userId)) {
    throw new ApiError(403, "Not authorized to renew this license");
  }

  if (!["active", "expired"].includes(oldLicense.status)) {
    throw new ApiError(400, "Only active or expired licenses can be renewed");
  }

  if (!oldLicense.licenseTypeId) {
    throw new ApiError(409, "This plan is no longer available for renewal");
  }

  await cancelPendingRenewals(oldLicense._id);
  const transaction = await createRenewalOrder({ license: oldLicense, billingCycle });

  logger.info("Manual renewal order created", { transactionId: transaction._id, licenseId });

  return {
    transactionId: transaction._id,
    orderId: transaction.orderId,
    amount: transaction.amount,
    amountInPaise: toPaise(transaction.amount),
    currency: "INR",
    key: process.env.RAZORPAY_KEY_ID,
    pricing: { subtotal: transaction.subtotal, gst: transaction.gstAmount, total: transaction.amount },
    licenseDetails: {
      product: oldLicense.productId?.name,
      licenseType: oldLicense.licenseTypeId.name,
      currentExpiry: oldLicense.endDate,
      billingCycle,
      renewalType: "manual",
    },
  };
};

// ============================================================================
// ENABLE / DISABLE AUTO-RENEWAL
// ============================================================================
export const enableAutoRenewal = async ({
  licenseId,
  userId,
  paymentMethodId,
  session = null
}) => {
  const license = await License.findById(licenseId).session(session);

  if (!license) {
    throw new ApiError(404, "License not found");
  }

  if (String(license.ownerUserId) !== String(userId)) {
    throw new ApiError(403, "Not authorized");
  }

  const daysRemaining = Math.ceil(
    (new Date(license.endDate) - new Date()) / (1000 * 60 * 60 * 24)
  );

  if (daysRemaining < 1) {
    throw new ApiError(400, "License already expired. Please renew manually first.");
  }

  license.autoRenew = {
    ...savedCard(license),
    enabled: true,
    paymentMethodId: paymentMethodId || null,
    reminderDays: license.autoRenew?.reminderDays || 30,
    updatedAt: new Date(),
    updatedBy: userId,
    reminderSent: false,
  };

  await license.save({ session });

  logger.info("Auto-renewal enabled", { licenseId });

  return {
    licenseId: license._id,
    autoRenewEnabled: true,
    paymentMethodSaved: license.autoRenew.mandateStatus === "active",
    autoRenewMode: autoRenewMode(),
    nextRenewalDate: license.endDate,
  };
};

export const disableAutoRenewal = async ({
  licenseId,
  userId,
  session = null
}) => {
  const license = await License.findById(licenseId).session(session);

  if (!license) {
    throw new ApiError(404, "License not found");
  }

  if (String(license.ownerUserId) !== String(userId)) {
    throw new ApiError(403, "Not authorized");
  }

  // Turning auto-renew off also deletes the saved card at Razorpay
  const { razorpayCustomerId, razorpayTokenId } = license.autoRenew || {};
  if (razorpayCustomerId && razorpayTokenId) {
    try {
      await razorpay().customers.deleteToken(razorpayCustomerId, razorpayTokenId);
    } catch (err) {
      logger.warn("Could not delete saved card token at Razorpay", { licenseId, error: err.message || err.error?.description });
    }
  }

  license.autoRenew = {
    enabled: false,
    paymentMethodId: null,
    reminderDays: license.autoRenew?.reminderDays || 30,
    updatedAt: new Date(),
    updatedBy: userId,
    reminderSent: false,
    mandateStatus: "none",
    razorpayCustomerId: razorpayCustomerId || null,
  };

  await license.save({ session });

  logger.info("Auto-renewal disabled", { licenseId });

  return {
    licenseId: license._id,
    autoRenewEnabled: false,
  };
};

// ============================================================================
// SAVED CARD FOR AUTOMATIC CHARGING (Razorpay recurring payments)
// ============================================================================
/**
 * AUTO_RENEW_MODE=charge charges a saved card 3 days before expiry. It needs
 * recurring payments (card tokenisation) enabled on the Razorpay account; test it
 * in Razorpay test mode first. Default "link": the customer gets a ready-to-pay
 * renewal by email instead.
 */
export const autoRenewMode = () => (process.env.AUTO_RENEW_MODE === "charge" ? "charge" : "link");

// Card verification charge, refunded as soon as the card is saved
const MANDATE_VERIFICATION_PAISE = 100;

const savedCard = (license) => {
  const a = license.autoRenew || {};
  return {
    mandateStatus: a.mandateStatus || "none",
    mandateOrderId: a.mandateOrderId || null,
    razorpayCustomerId: a.razorpayCustomerId || null,
    razorpayTokenId: a.razorpayTokenId || null,
    mandateEmail: a.mandateEmail || null,
    mandateContact: a.mandateContact || null,
  };
};

/**
 * Starts saving a card: a Razorpay customer plus a small verification order that
 * Checkout opens with recurring enabled. The webhook stores the card token.
 */
export const startAutoRenewMandate = async ({ licenseId, userId }) => {
  if (autoRenewMode() !== "charge") {
    throw new ApiError(400, "Automatic card charging isn't enabled. Auto-renew emails you a ready-to-pay renewal instead.");
  }
  const license = await License.findById(licenseId).populate("licenseTypeId").populate("ownerUserId", "name email");
  if (!license) throw new ApiError(404, "License not found");
  if (String(license.ownerUserId?._id) !== String(userId)) throw new ApiError(403, "Not authorized");
  if (!license.autoRenew?.enabled) throw new ApiError(400, "Turn on auto-renew first");
  if (!license.licenseTypeId) throw new ApiError(409, "This plan is no longer available for renewal");

  // Ceiling the bank lets us charge without the customer: a yearly renewal plus 20% headroom for price changes
  const yearly = quoteRenewal(license, "yearly");
  if (!(yearly.total > 0)) throw new ApiError(400, "This plan is free and doesn't need a saved card");
  const maxAmount = toPaise(Math.ceil(yearly.total * 1.2));

  let customerId = license.autoRenew.razorpayCustomerId;
  try {
    if (!customerId) {
      const customer = await razorpay().customers.create({
        name: license.ownerUserId.name,
        email: license.ownerUserId.email,
        fail_existing: "0", // returns the existing customer for this email
      });
      customerId = customer.id;
    }
    const order = await razorpay().orders.create({
      amount: MANDATE_VERIFICATION_PAISE,
      currency: "INR",
      customer_id: customerId,
      method: "card",
      payment_capture: 1,
      receipt: `mandate_${license._id}`,
      token: {
        max_amount: maxAmount,
        expire_at: Math.floor(Date.now() / 1000) + 5 * 365 * 24 * 3600,
        frequency: "as_presented",
      },
      notes: { purpose: "auto_renew_mandate", licenseId: String(license._id) },
    });

    license.autoRenew.razorpayCustomerId = customerId;
    license.autoRenew.mandateOrderId = order.id;
    license.autoRenew.mandateStatus = "pending";
    await license.save();

    return {
      orderId: order.id,
      customerId,
      key: process.env.RAZORPAY_KEY_ID,
      amountInPaise: MANDATE_VERIFICATION_PAISE,
      currency: "INR",
      recurring: "1",
      maxAmount: maxAmount / 100,
    };
  } catch (err) {
    logger.error("Saved-card setup failed", { licenseId, error: err.message || err.error?.description });
    throw new ApiError(502, "Could not start saving your card. Please try again.");
  }
};

/**
 * Webhook side of saving a card: stores the token from the verification payment
 * and refunds it. Returns null when the order isn't a card-saving order.
 */
export const completeAutoRenewMandate = async (payment) => {
  const license = await License.findOne({ "autoRenew.mandateOrderId": payment.order_id });
  if (!license) return null;

  if (!payment.token_id) {
    license.autoRenew.mandateStatus = "failed";
    license.autoRenew.mandateOrderId = null;
    await license.save();
    logger.warn("Card-saving payment came back without a token", { licenseId: license._id, paymentId: payment.id });
  } else {
    license.autoRenew.razorpayTokenId = payment.token_id;
    license.autoRenew.mandateEmail = payment.email || null;
    license.autoRenew.mandateContact = payment.contact || null;
    license.autoRenew.mandateStatus = "active";
    license.autoRenew.mandateOrderId = null;
    await license.save();
  }

  try {
    await razorpay().payments.refund(payment.id, { amount: payment.amount, notes: { reason: "Card verification for auto-renew" } });
  } catch (err) {
    logger.error("Card verification refund failed: refund it manually", { paymentId: payment.id, error: err.message || err.error?.description });
  }

  return license;
};

// Charges the saved card for a renewal order; the payment webhook then activates it
const chargeSavedCard = async (license, transaction) => {
  const card = license.autoRenew || {};
  const owner = license.ownerUserId?.email ? license.ownerUserId : await User.findById(license.ownerUserId).select("email");
  return razorpay().payments.createRecurringPayment({
    email: card.mandateEmail || owner?.email,
    contact: card.mandateContact,
    amount: toPaise(transaction.amount),
    currency: "INR",
    order_id: transaction.orderId,
    customer_id: card.razorpayCustomerId,
    token: card.razorpayTokenId,
    recurring: "1",
    description: `Licentic auto-renewal ${license.licenseKey || license._id}`,
    notes: { transactionId: String(transaction._id), licenseId: String(license._id), isRenewal: "true", isAutoRenewal: "true" },
  });
};

// ============================================================================
// AUTO-RENEWAL (triggered by cron, 3 days before expiry)
// ============================================================================
/**
 * Prepares the renewal automatically. With a saved card (AUTO_RENEW_MODE=charge)
 * the card is charged; otherwise, or if the charge fails, the customer gets the
 * ready-to-pay renewal by email.
 */
export const processAutoRenewalForLicense = async (license) => {
  if (!license.autoRenew?.enabled) return null;

  const existingRenewal = await Transaction.findOne({
    renewalFromLicenseId: license._id,
    status: { $in: ["PENDING", "PROCESSING", "PAYMENT_VERIFIED", "SUCCESS"] },
  });
  if (existingRenewal) {
    logger.info("Renewal already in progress", { licenseId: license._id, transactionId: existingRenewal._id });
    return null;
  }

  const billingCycle = license.billingPeriod || license.usageCycle?.period || "monthly";
  const transaction = await createRenewalOrder({ license, billingCycle, isAutoRenewal: true });

  if (autoRenewMode() === "charge" && license.autoRenew?.mandateStatus === "active" && license.autoRenew?.razorpayTokenId) {
    try {
      await chargeSavedCard(license, transaction);
      transaction.paymentMethod = "saved_card";
      await transaction.save();
      logger.info("Auto-renewal charged to saved card", { licenseId: license._id, transactionId: transaction._id });
      return transaction;
    } catch (err) {
      // Expired card, limit exceeded, mandate revoked: fall back to the payment link
      logger.warn("Saved-card charge failed; emailing a payment link instead", {
        licenseId: license._id,
        error: err.message || err.error?.description,
      });
    }
  }

  const owner = license.ownerUserId?.email ? license.ownerUserId : await User.findById(license.ownerUserId);
  try {
    await sendAutoRenewalReminderEmail({
      to: owner.email,
      userName: owner.name || "Customer",
      productName: license.productId?.name,
      licenseType: license.licenseTypeId?.name,
      licenseKey: license.licenseKey,
      expiryDate: license.endDate,
      renewalDate: license.endDate,
      estimatedAmount: transaction.amount,
      billingCycle,
      paymentMethod: "Complete the payment from your dashboard",
    });
  } catch (err) {
    logger.error("Auto-renewal email failed", { licenseId: license._id, error: err.message });
  }

  logger.info("Auto-renewal order created", { licenseId: license._id, transactionId: transaction._id });
  return transaction;
};

// ============================================================================
// RENEWAL ACTIVATION (called from the payment webhook, inside its DB transaction)
// ============================================================================
export const activateRenewal = async ({ transactionId, paymentId = null, session = null }) => {
  const transaction = await Transaction.findById(transactionId).session(session);

  if (!transaction || !transaction.isRenewal) {
    throw new ApiError(400, "Invalid renewal transaction");
  }

  if (transaction.createdLicenseId) {
    throw new ApiError(400, "Renewal already activated");
  }

  const oldLicense = await License.findById(transaction.renewalFromLicenseId)
    .populate("licenseTypeId")
    .populate("productId")
    .session(session);

  if (!oldLicense?.licenseTypeId) {
    throw new ApiError(404, "Original license or plan not found");
  }
  if (!["active", "expired"].includes(oldLicense.status)) {
    throw new ApiError(409, `Original license is ${oldLicense.status}; renewal can't be applied`);
  }

  const billingCycle = transaction.billingCycle || oldLicense.billingPeriod || "monthly";
  const validityDays = oldLicense.licenseTypeId.getValidityDays(billingCycle);

  // Continuous coverage: the renewal starts when the current term ends (or now, if lapsed)
  const now = new Date();
  const oldEndDate = new Date(oldLicense.endDate);
  const startDate = oldEndDate > now ? oldEndDate : now;
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + validityDays);

  // Same limits as before, including extra seats; usage counters restart
  const toObject = (m) => (m instanceof Map ? Object.fromEntries(m) : m || {});
  const newMaxLimits = toObject(oldLicense.maxLimits);
  const newUsage = Object.fromEntries(
    Object.keys(newMaxLimits).map((slug) => [slug, ["user-limit", "users", "user"].includes(slug) ? 1 : 0])
  );

  const [renewedLicense] = await License.create(
    [
      {
        licenseTypeId: oldLicense.licenseTypeId._id,
        productId: oldLicense.productId?._id || oldLicense.productId,
        ownerUserId: oldLicense.ownerUserId,
        parentLicenseId: oldLicense.parentLicenseId,
        createdBy: oldLicense.ownerUserId,

        totalUnits: 1,
        allocatedUnits: 0,
        remainingUnits: 1,

        startDate,
        endDate,
        activatedAt: now,
        billingPeriod: billingCycle,
        validityDays,

        maxLimits: newMaxLimits,
        baseAtPurchase: toObject(oldLicense.baseAtPurchase),
        purchasedExtras: toObject(oldLicense.purchasedExtras),
        hasPurchasedExtras: oldLicense.hasPurchasedExtras,
        usage: newUsage,

        usageCycle: {
          period: billingCycle,
          cycleStart: startDate,
          cycleEnd: addBillingCycle(startDate, billingCycle),
        },

        status: "active",
        isDirectPurchase: oldLicense.isDirectPurchase,
        isRenewal: true,
        renewalFromLicenseId: oldLicense._id,
        licenseKey: generateLicenseKey(),

        autoRenew: { ...(oldLicense.autoRenew?.toObject?.() || oldLicense.autoRenew || {}), reminderSent: false },

        priceSnapshot: {
          subtotal: transaction.subtotal,
          gst: transaction.gstAmount,
          finalAmount: transaction.amount,
        },
      },
    ],
    { session }
  );

  await License.updateOne(
    { _id: oldLicense._id },
    { $set: { status: "renewed", renewedAt: now, renewedToLicenseId: renewedLicense._id } },
    { session }
  );

  await User.updateOne(
    { _id: oldLicense.ownerUserId },
    { $pull: { activeLicenseId: oldLicense._id } },
    { session }
  );
  await User.updateOne(
    { _id: oldLicense.ownerUserId },
    { $addToSet: { activeLicenseId: renewedLicense._id, ownedLicenseId: renewedLicense._id } },
    { session }
  );

  transaction.status = "SUCCESS";
  if (paymentId) transaction.transactionId = paymentId;
  transaction.createdLicenseId = renewedLicense._id;
  transaction.licenseActivated = true;
  transaction.invoiceDate = transaction.invoiceDate || now;
  await issueInvoice(transaction, session);
  await transaction.save({ session });

  logger.info("Renewal activated", { transactionId: transaction._id, licenseId: renewedLicense._id });

  return { renewedLicense, oldLicense, transaction };
};

// Emails and product-dashboard webhooks; call after the activation has committed.
export const sendRenewalNotifications = async ({ renewedLicense, oldLicense, transaction }) => {
  const user = await User.findById(oldLicense.ownerUserId);
  const emailData = {
    to: user.email,
    userName: user.name || "Customer",
    productName: oldLicense.productId?.name,
    licenseType: oldLicense.licenseTypeId.name,
    licenseKey: renewedLicense.licenseKey,
    oldExpiryDate: oldLicense.endDate,
    newExpiryDate: renewedLicense.endDate,
    billingCycle: transaction.billingCycle,
    transactionId: transaction._id.toString(),
    invoiceUrl: `${process.env.DASHBOARD_URL}/invoices/${transaction._id}`,
  };

  try {
    if (transaction.isAutoRenewal) {
      await sendAutoRenewalSuccessEmail({
        ...emailData,
        amountCharged: transaction.amount,
        paymentMethod: "Razorpay",
      });
    } else {
      await sendManualRenewalSuccessEmail({
        ...emailData,
        amountPaid: transaction.amount,
      });
    }
  } catch (err) {
    logger.error("Renewal email failed", { transactionId: transaction._id, error: err.message });
  }

  await notifyExternalDashboards({
    event: "license.renewed",
    oldLicenseId: oldLicense._id,
    newLicenseId: renewedLicense._id,
    userId: oldLicense.ownerUserId,
    productId: oldLicense.productId,
    expiryDate: renewedLicense.endDate,
    isAutoRenewal: transaction.isAutoRenewal || false,
  });
};

// ============================================================================
// NOTIFY EXTERNAL DASHBOARDS
// ============================================================================
const notifyExternalDashboards = async (eventData) => {
  try {
    const license = await License.findById(eventData.newLicenseId)
      .populate("productId")
      .populate("licenseTypeId");

    const user = await User.findById(eventData.userId);
    const dashboardWebhooks = await getDashboardWebhooks(license.productId);

    for (const webhookUrl of dashboardWebhooks) {
      try {
        const payload = {
          event: eventData.event,
          licenseId: eventData.newLicenseId.toString(),
          licenseKey: license.licenseKey,
          userId: user.email,
          productId: license.productId._id.toString(),
          productName: license.productId.name,
          planName: license.licenseTypeId.name,
          expiryDate: eventData.expiryDate.toISOString(),
          isAutoRenewal: eventData.isAutoRenewal,
          timestamp: new Date().toISOString(),
        };

        const signature = generateWebhookSignature(payload);

        await axios.post(webhookUrl, payload, {
          headers: {
            "Content-Type": "application/json",
            "X-LMS-Signature": signature,
          },
          timeout: 10000,
        });

        logger.info(`Notified dashboard: ${webhookUrl}`);
      } catch (webhookError) {
        logger.error(`Failed to notify ${webhookUrl}: ${webhookError.message}`);
      }
    }
  } catch (error) {
    logger.error(`Dashboard notification failed: ${error.message}`);
  }
};

const getDashboardWebhooks = async (productId) => {
  if (!productId) return [];
  const product = await Product.findById(
    productId?._id || productId
  ).select("dashboardWebhooks");
  const webhooks = product?.dashboardWebhooks || [];
  return webhooks.filter(Boolean);
};

const generateWebhookSignature = (payload) => {
  const secret = process.env.LMS_WEBHOOK_SECRET;
  if (!secret) throw new Error("LMS_WEBHOOK_SECRET is not configured");
  return crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify(payload))
    .digest("hex");
};

export default {
  initiateManualRenewal,
  enableAutoRenewal,
  disableAutoRenewal,
  processAutoRenewalForLicense,
  activateRenewal,
  sendRenewalNotifications,
  quoteRenewal,
};
