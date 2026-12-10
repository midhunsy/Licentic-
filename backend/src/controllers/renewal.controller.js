import crypto from "crypto";
import mongoose from "mongoose";
import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";
import ApiError from "../utils/ApiError.js";
import { withTransaction } from "../utils/transaction.js";
import License from "../models/license.model.js";
import Transaction from "../models/transaction.model.js";
import {
  initiateManualRenewal,
  enableAutoRenewal,
  disableAutoRenewal,
  autoRenewMode,
  startAutoRenewMandate,
} from "../services/renewal.service.js";
import { BILLING_CYCLES, quoteLicenseCycles } from "../services/pricing.service.js";
import { listExtras, startExtraOrder } from "../services/extras.service.js";

// ============================================================================
// DASHBOARD ACTION: "RENEW NOW" BUTTON
// ============================================================================
export const renewNow = catchAsync(async (req, res, next) => {
  const { licenseId, billingCycle } = req.body;
  const userId = req.user.userid;

  if (!BILLING_CYCLES.includes(billingCycle)) {
    return next(new ApiError(400, `Invalid billing cycle. Choose: ${BILLING_CYCLES.join(", ")}`));
  }
  if (!mongoose.isValidObjectId(licenseId)) {
    return next(new ApiError(400, "Invalid license ID"));
  }

  // Creates the renewal transaction and its Razorpay order; the webhook activates it
  const result = await initiateManualRenewal({ licenseId, userId, billingCycle });

  sendResponse(res, 200, "Renewal initiated. Proceed to payment.", {
    ...result,
    paymentRequired: true,
  });
});

// ============================================================================
// DASHBOARD ACTION: TOGGLE "AUTO-RENEW" SWITCH
// ============================================================================
export const toggleAutoRenew = catchAsync(
  withTransaction(async (req, res, next, session) => {
    const { licenseId, enabled, paymentMethodId } = req.body;
    const userId = req.user.userid;

    if (typeof enabled !== "boolean") {
      return next(new ApiError(400, "enabled must be true or false"));
    }

    let result;

    if (enabled) {
      // Enable auto-renewal (a saved payment method is optional until Razorpay
      // recurring payments are enabled; meanwhile a ready-to-pay renewal is emailed)
      result = await enableAutoRenewal({
        licenseId,
        userId,
        paymentMethodId,
        session,
      });

      sendResponse(res, 200, "Auto-renewal enabled successfully", {
        licenseId: result.licenseId,
        autoRenewEnabled: true,
        paymentMethodSaved: result.paymentMethodSaved,
        autoRenewMode: result.autoRenewMode,
        nextRenewalDate: result.nextRenewalDate,
        message: "Your license will automatically renew before expiry",
      });
    } else {
      // Disable auto-renewal
      result = await disableAutoRenewal({
        licenseId,
        userId,
        session,
      });

      sendResponse(res, 200, "Auto-renewal disabled successfully", {
        licenseId: result.licenseId,
        autoRenewEnabled: false,
        message: "You'll need to manually renew your license before it expires",
      });
    }
  })
);

// ============================================================================
// SAVE A CARD FOR AUTOMATIC RENEWAL (AUTO_RENEW_MODE=charge)
// ============================================================================
// Returns a Razorpay order for Checkout with recurring enabled; the webhook stores the card
export const startSavedCard = catchAsync(async (req, res, next) => {
  const { licenseId } = req.body || {};
  if (!licenseId) return next(new ApiError(400, "licenseId is required"));
  const checkout = await startAutoRenewMandate({ licenseId, userId: req.user.userid });
  sendResponse(res, 200, "Card verification order created", checkout);
});

// ============================================================================
// GET LICENSE RENEWAL STATUS (For dashboard display)
// ============================================================================
export const getRenewalStatus = catchAsync(async (req, res, next) => {
  const { licenseId } = req.params;
  const userId = req.user.userid;

  const license = await License.findById(licenseId)
    .populate("licenseTypeId")
    .populate("productId", "name");

  if (!license) {
    return next(new ApiError(404, "License not found"));
  }

  if (String(license.ownerUserId) !== String(userId)) {
    return next(new ApiError(403, "Not authorized to view this license"));
  }

  const now = new Date();
  const endDate = new Date(license.endDate);
  const daysRemaining = Math.ceil((endDate - now) / (1000 * 60 * 60 * 24));

  // Check for pending renewal
  const pendingRenewal = await Transaction.findOne({
    renewalFromLicenseId: license._id,
    status: { $in: ["PENDING", "PROCESSING"] },
  });

  // Determine renewal eligibility
  const isExpired = daysRemaining < 0;
  const isExpiringSoon = daysRemaining >= 0 && daysRemaining <= 30;
  const renewalEligible = isExpired || isExpiringSoon;

  // Same pricing service the renewal order uses, so the quote equals the charge
  const pricing = license.licenseTypeId
    ? quoteLicenseCycles(license)
    : null;

  sendResponse(res, 200, "Renewal status fetched successfully", {
    license: {
      id: license._id,
      product: license.productId?.name,
      licenseType: license.licenseTypeId?.name,
      status: license.status,
      startDate: license.startDate,
      endDate: license.endDate,
      daysRemaining: Math.max(0, daysRemaining),
      isExpired,
      isExpiringSoon,
    },
    renewal: {
      eligible: renewalEligible,
      autoRenewEnabled: license.autoRenew?.enabled || false,
      // "charge": a saved card is charged automatically; "link": a ready-to-pay renewal is emailed
      autoRenewMode: autoRenewMode(),
      savedCard: license.autoRenew?.mandateStatus || "none",
      pendingTransaction: pendingRenewal ? {
        id: pendingRenewal._id,
        amount: pendingRenewal.amount,
        status: pendingRenewal.status,
      } : null,
      message: isExpired 
        ? "Your license has expired. Renew now to continue using the service."
        : isExpiringSoon
        ? `Your license expires in ${daysRemaining} days. Renew now to avoid service interruption.`
        : "Your license is active. You can renew 30 days before expiry.",
    },
    pricing,
  });
});

// ============================================================================
// GET ALL USER LICENSES (For dashboard "My Licenses" page)
// ============================================================================
export const getUserLicensesForDashboard = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;

  const licenses = await License.find({
    ownerUserId: userId,
    isDirectPurchase: true, // Only customer purchases
  })
    .populate("licenseTypeId", "name price validityDays")
    .populate("productId", "name description")
    .sort({ createdAt: -1 });

  const now = new Date();

  const formattedLicenses = licenses.map((license) => {
    const endDate = new Date(license.endDate);
    const daysRemaining = Math.ceil((endDate - now) / (1000 * 60 * 60 * 24));
    const isExpired = daysRemaining < 0;
    const isExpiringSoon = daysRemaining >= 0 && daysRemaining <= 7;

    return {
      id: license._id,
      product: license.productId?.name,
      productDescription: license.productId?.description,
      licenseType: license.licenseTypeId?.name,
      licenseKey: license.licenseKey,
      status: license.status,
      startDate: license.startDate,
      endDate: license.endDate,
      daysRemaining: Math.max(0, daysRemaining),
      isExpired,
      isExpiringSoon,
      autoRenewEnabled: license.autoRenew?.enabled || false,
      canRenew: isExpired || isExpiringSoon || (daysRemaining >= 0 && daysRemaining <= 30),
      actions: {
        canToggleAutoRenew: license.status === "active",
        canRenewNow: isExpired || isExpiringSoon,
        canView: true,
      },
    };
  });

  // Separate into active, expiring, and expired
  const activeLicenses = formattedLicenses.filter(
    (l) => l.status === "active" && !l.isExpiringSoon && !l.isExpired
  );
  const expiringSoon = formattedLicenses.filter((l) => l.isExpiringSoon);
  const expiredLicenses = formattedLicenses.filter((l) => l.isExpired);

  sendResponse(res, 200, "User licenses fetched successfully", {
    summary: {
      total: formattedLicenses.length,
      active: activeLicenses.length,
      expiring: expiringSoon.length,
      expired: expiredLicenses.length,
    },
    licenses: {
      active: activeLicenses,
      expiringSoon,
      expired: expiredLicenses,
    },
  });
});

// ============================================================================
// GET RENEWAL HISTORY (For dashboard "Renewal History" page)
// ============================================================================
export const getRenewalHistory = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;

  const renewalTransactions = await Transaction.find({
    userId,
    isRenewal: true,
    status: "SUCCESS",
  })
    .populate("licenseTypeId", "name")
    .populate("createdLicenseId", "licenseKey startDate endDate")
    .populate("renewalFromLicenseId", "licenseKey endDate")
    .sort({ createdAt: -1 });

  const formattedHistory = renewalTransactions.map((txn) => ({
    transactionId: txn._id,
    orderId: txn.orderId,
    licenseType: txn.licenseTypeId?.name,
    amount: txn.amount,
    billingCycle: txn.billingCycle,
    renewalType: txn.isAutoRenewal ? "Auto-Renewal" : "Manual Renewal",
    renewedOn: txn.createdAt,
    oldLicense: {
      key: txn.renewalFromLicenseId?.licenseKey,
      expiredOn: txn.renewalFromLicenseId?.endDate,
    },
    newLicense: {
      key: txn.createdLicenseId?.licenseKey,
      validFrom: txn.createdLicenseId?.startDate,
      validUntil: txn.createdLicenseId?.endDate,
    },
  }));

  sendResponse(res, 200, "Renewal history fetched successfully", {
    renewals: formattedHistory,
  });
});

// ============================================================================
// VERIFY RENEWAL PAYMENT (Called after Razorpay payment on frontend)
// ============================================================================
// ============================================================================
// BUY MORE (extra seats or plan add-ons) ON AN ACTIVE LICENSE
// ============================================================================
export const getExtras = catchAsync(async (req, res) => {
  sendResponse(res, 200, "What you can add", await listExtras({ licenseId: req.params.licenseId, userId: req.user.userid }));
});

export const orderExtras = catchAsync(async (req, res) => {
  const { licenseId, slug, add } = req.body;
  sendResponse(res, 200, "Payment order created", await startExtraOrder({ licenseId, userId: req.user.userid, slug, add }));
});

// The browser's confirmation; the Razorpay webhook raises the limit
export const verifyExtrasPayment = catchAsync(async (req, res, next) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  const generated = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex");
  const expected = Buffer.from(generated);
  const received = Buffer.from(String(razorpay_signature || ""));
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) return next(new ApiError(400, "Invalid payment signature"));
  const transaction = await Transaction.findOne({ orderId: razorpay_order_id, userId: req.user.userid, transactionType: "USER_LIMIT_UPGRADE" });
  if (!transaction) return next(new ApiError(404, "Transaction not found"));
  if (transaction.status === "PENDING") {
    transaction.transactionId = razorpay_payment_id;
    transaction.status = "PAYMENT_VERIFIED";
    await transaction.save();
  }
  sendResponse(res, 200, "Payment verified", { transactionId: transaction._id, applied: !!transaction.createdLicenseId });
});

export const verifyRenewalPayment = catchAsync(async (req, res, next) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  const generatedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  const expected = Buffer.from(generatedSignature);
  const received = Buffer.from(String(razorpay_signature || ""));
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
    return next(new ApiError(400, "Invalid payment signature"));
  }

  const transaction = await Transaction.findOne({
    orderId: razorpay_order_id,
    userId: req.user.userid,
    isRenewal: true,
  });

  if (!transaction) {
    return next(new ApiError(404, "Transaction not found"));
  }

  // The webhook may already have activated it; never move a settled transaction backwards
  if (transaction.status === "PENDING") {
    transaction.transactionId = razorpay_payment_id;
    transaction.status = "PAYMENT_VERIFIED";
    await transaction.save();
  }

  sendResponse(res, 200, "Payment verified. Renewal will be processed shortly.", {
    transactionId: transaction._id,
    message: "Your renewal is being processed. You'll receive a confirmation email shortly.",
  });
});