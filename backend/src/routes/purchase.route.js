import express from "express";
import { protect, identifyCaller, productAuth, transactionAccess } from "../middleware/auth.middleware.js";
import { publicFormLimiter } from "../middleware/rateLimiter.js";
import { 
  purchaseLicense,
  calculateUserLimitUpgrade,
  initiateUserLimitUpgrade,
  getUpgradeStatus,
  cancelUpgradeTransaction,
} from "../controllers/purchaseLicense.controller.js";
import { validateUserUpgradeRequest } from "../middleware/validateUserUpgrade.middleware.js";

const router = express.Router();

// New customers may buy anonymously; acting on an existing account needs its token or the API key
router.post("/purchase-license", publicFormLimiter, identifyCaller, purchaseLicense);

// ==========================================
// USER LIMIT UPGRADE ROUTES
// ==========================================
router.post(
  "/calculate-user-upgrade", 
  productAuth("licenseId"),
  validateUserUpgradeRequest,
  calculateUserLimitUpgrade
);

// Step 2: Create pending transaction
router.post(
  "/initiate-user-upgrade", 
  productAuth("licenseId"),
  validateUserUpgradeRequest,
  initiateUserLimitUpgrade
);

// Step 3: Check upgrade status (after payment)
router.get(
  "/upgrade-status/:transactionId",
  productAuth(null),
  transactionAccess(),
  getUpgradeStatus
);

// Cancel a pending upgrade transaction (called on Razorpay modal dismiss)
router.post(
  "/cancel-upgrade-transaction",
  protect,
  cancelUpgradeTransaction
);

export default router;