// renewal.routes.js
// These routes will be called from your 5 external dashboards

import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import {
  renewNow,
  toggleAutoRenew,
  getRenewalStatus,
  getUserLicensesForDashboard,
  getRenewalHistory,
  verifyRenewalPayment,
  startSavedCard,
  getExtras,
  orderExtras,
  verifyExtrasPayment,
} from "../controllers/renewal.controller.js";

const router = express.Router();

// ============================================================================
// DASHBOARD ROUTES - These are called from your external websites
// ============================================================================

/**
 * GET LICENSE RENEWAL STATUS
 * Called when user opens "Renewal" page on dashboard
 * Shows: days remaining, pricing, auto-renew status
 */
router.get(
  "/status/:licenseId",
  protect,
  restrictTo("customer"),
  getRenewalStatus
);

/**
 * GET ALL USER LICENSES
 * Called when user opens "My Licenses" page on dashboard
 * Shows: all licenses with renewal status
 */
router.get(
  "/my-licenses",
  protect,
  restrictTo("customer"),
  getUserLicensesForDashboard
);

/**
 * MANUAL RENEWAL - "RENEW NOW" BUTTON
 * Called when user clicks "Renew Now" button on dashboard
 * Returns: transaction details for payment
 * 
 * Request Body:
 * {
 *   "licenseId": "license_id_here",
 *   "billingCycle": "monthly" // or "quarterly" or "yearly"
 * }
 */
router.post(
  "/renew-now",
  protect,
  restrictTo("customer"),
  renewNow
);

/**
 * TOGGLE AUTO-RENEWAL
 * Called when user toggles "Auto-Renew" switch on dashboard
 * 
 * Request Body (Enable):
 * {
 *   "licenseId": "license_id_here",
 *   "enabled": true,
 *   "paymentMethodId": "pm_razorpay_id" // from Razorpay
 * }
 * 
 * Request Body (Disable):
 * {
 *   "licenseId": "license_id_here",
 *   "enabled": false
 * }
 */
router.post(
  "/auto-renew/toggle",
  protect,
  restrictTo("customer"),
  toggleAutoRenew
);

/**
 * SAVE A CARD FOR AUTOMATIC CHARGING (AUTO_RENEW_MODE=charge)
 * Request Body: { "licenseId": "..." } → Razorpay order for Checkout (recurring: "1")
 */
router.post(
  "/auto-renew/saved-card",
  protect,
  restrictTo("customer"),
  startSavedCard
);

/**
 * GET RENEWAL HISTORY
 * Called when user opens "Renewal History" page on dashboard
 * Shows: past renewals with transaction details
 */
router.get(
  "/history",
  protect,
  restrictTo("customer"),
  getRenewalHistory
);

/**
 * VERIFY RENEWAL PAYMENT
 * Called after successful Razorpay payment on frontend
 * 
 * Request Body:
 * {
 *   "razorpay_order_id": "order_id",
 *   "razorpay_payment_id": "pay_id",
 *   "razorpay_signature": "signature"
 * }
 */
router.post(
  "/verify-payment",
  protect,
  restrictTo("customer"),
  verifyRenewalPayment
);

// Buy more on an active license: what can be added (with today's price), order, confirm
router.get("/extras/:licenseId", protect, restrictTo("customer"), getExtras);
router.post("/extras/order", protect, restrictTo("customer"), orderExtras);
router.post("/extras/verify-payment", protect, restrictTo("customer"), verifyExtrasPayment);

export default router;