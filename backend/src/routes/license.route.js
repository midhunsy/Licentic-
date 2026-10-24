import express from "express";
import { protect, restrictTo, productAuth, transactionAccess } from "../middleware/auth.middleware.js";
import validate, {
  validateParams,
} from "../middleware/validateRequest.middleware.js";

import { validateUserUpgradeRequest } from "../middleware/validateUserUpgrade.middleware.js";

import {
  allocateLicenseSchema,
  createLicenseSchema,
  licenseIdParamSchema,
  updateLicenseSchema,
} from "../schemas/license.schema.js";

import {
  calculateUserLimitUpgrade,
  initiateUserLimitUpgrade,
  getUpgradeStatus,
} from "../controllers/purchaseLicense.controller.js";

import {
  allocateLicense,
  createRootLicense,
  customerPurchase,
  deleteLicenseById,
  fetchLicenseByProduct,
  getCustomerAllocations,
  getLicenseById,
  getLicenseHierarchy,
  getLicenseHierarchy2,
  getLicenseHierarchy3,
  getLicenseofOwn,
  getLicenses,
  getTransactionHistory,
  getTransactionHistory2,
  updateLicense,
  suspendLicense,
  reactivateLicense,
  getSuspendedLicenses,
  requestSuspension,
  requestReactivation,
  getPendingRequests,
  getMyPendingRequests,
  approveRequest,
  rejectRequest,
  cancelRequest,
  getTransferredLicenses,
  getLicenseDashboard,
  customizeEnterpriseLicense,
} from "../controllers/license.controller.js";

const router = express.Router();

// ============================================================
// IMPORTANT: Specific routes MUST come BEFORE parameterized routes
// ============================================================

// Transaction history routes
router.get(
  "/transaction-history2",
  protect,
  restrictTo("company", "admin", "distributor", "channel_partner"),
  getTransactionHistory2
);

router.get(
  "/transactions",
  protect,
  restrictTo("company", "distributor", "channel_partner"),
  getTransactionHistory
);

// License hierarchy routes
router.get(
  "/hierarchy",
  protect,
  restrictTo("admin", "company"),
  getLicenseHierarchy2
);

router.get(
  "/tabular-hierarchy",
  protect,
  restrictTo("admin", "company", "distributor", "channel_partner"),
  getLicenseHierarchy3
);

// ============================================================
// SUSPENSION/REACTIVATION ROUTES
// ============================================================

// Company routes to manage suspension requests (most specific first)
router.get(
  "/requests/pending",
  protect,
  restrictTo("company"),
  getPendingRequests
);

// Get my own pending requests (for distributors & channel partners)
router.get(
  "/requests/my-pending",
  protect,
  restrictTo("distributor", "channel_partner"),
  getMyPendingRequests
);

router.post(
  "/requests/:requestId/approve",
  protect,
  restrictTo("company"),
  approveRequest
);

router.post(
  "/requests/:requestId/cancel",
  protect,
  restrictTo("distributor", "channel_partner"),
  cancelRequest
);

router.post(
  "/requests/:requestId/reject",
  protect,
  restrictTo("company"),
  rejectRequest
);

// Suspended licenses list
router.get(
  "/suspended",
  protect,
  restrictTo("company", "admin", "distributor", "channel_partner"),
  getSuspendedLicenses
);

// Direct suspension/reactivation (company only)
router.post(
  "/suspend/:licenseId",
  protect,
  restrictTo("company"),
  suspendLicense
);

router.post(
  "/reactivate/:licenseId",
  protect,
  restrictTo("company"),
  reactivateLicense
);

// Request suspension/reactivation (distributors/channel partners)
router.post(
  "/request-suspension/:licenseId",
  protect,
  restrictTo("distributor", "channel_partner"),
  requestSuspension
);

router.post(
  "/request-reactivation/:licenseId",
  protect,
  restrictTo("distributor", "channel_partner"),
  requestReactivation
);

router.post(
  "/calculate-user-upgrade",
  productAuth("licenseId"),
  validateUserUpgradeRequest,
  calculateUserLimitUpgrade
);

router.post(
  "/initiate-user-upgrade",
  productAuth("licenseId"),
  validateUserUpgradeRequest,
  initiateUserLimitUpgrade
);

router.get(
  "/upgrade-status/:transactionId",
  productAuth(null),
  transactionAccess(),
  getUpgradeStatus);

// ============================================================
// OTHER SPECIFIC ROUTES
// ============================================================

router.get(
  "/public/licenses-by-product/:id",
  validateParams(licenseIdParamSchema),
  fetchLicenseByProduct
);

// License by product
router.get(
  "/licenses-by-product/:id",
  // protect,
  validateParams(licenseIdParamSchema),
  fetchLicenseByProduct
);

// Customer purchase (public plan lookup; only root licenses, no keys or owner data)
router.get("/buy/:id", validateParams(licenseIdParamSchema), customerPurchase);

// Own licenses
router.get("/own-licenses", protect, getLicenseofOwn);

// Active customer allocations
router.get(
  "/active-customer",
  protect,
  restrictTo("company", "admin", "distributor", "channel_partner"),
  getCustomerAllocations
);

// Create root license
router.post(
  "/create",
  protect,
  restrictTo("company"),
  validate(createLicenseSchema),
  createRootLicense
);

// Allocate license
router.post(
  "/allocate",
  protect,
  validate(allocateLicenseSchema),
  restrictTo("company", "distributor", "channel_partner"),
  allocateLicense
);

// Get all licenses
router.get(
  "/",
  protect,
  restrictTo("company", "admin", "distributor", "channel_partner"),
  getLicenses
);

// Hierarchy by ID (more specific than /:id)
router.get(
  "/hierarchy/:id",
  protect,
  restrictTo("admin", "company", "distributor"),
  getLicenseHierarchy
);

// Delete license
router.delete(
  "/delete/:id",
  protect,
  restrictTo("company", "admin"),
  validateParams(licenseIdParamSchema),
  deleteLicenseById
);

// Update license
router.patch(
  "/update/:id",
  protect,
  restrictTo("company", "admin"),
  validateParams(licenseIdParamSchema),
  validate(updateLicenseSchema),
  updateLicense
);

router.get(
  "/transferred",
  protect,
  restrictTo("company", "admin"),
  getTransferredLicenses
);

router.get(
  "/:licenseId/dashboard",
  productAuth("licenseId"),
  getLicenseDashboard
);

router.patch(
  "/:licenseId/enterprise-customize",
  protect,
  restrictTo("company"),
  customizeEnterpriseLicense
);

// ============================================================
// PARAMETERIZED ROUTES - MUST BE LAST
// ============================================================
router.get(
  "/:id",
  protect,
  restrictTo("company", "admin", "distributor"),
  validateParams(licenseIdParamSchema),
  getLicenseById
);


export default router;