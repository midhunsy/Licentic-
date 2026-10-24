import express from "express";
import {
  // company exports
  getPartnerAllocations,
  getUnreadCount,
  markAlertAsRead,
  markAllAlertsAsRead,
  // distributor exports
  getDistributorAllocations,
  getDistributorUnreadCount,
  markDistributorAlertAsRead,
  markAllDistributorAlertsAsRead,
  getExpiryWarnings,
  dismissExpiryWarning,
} from "../controllers/alert.controller.js";
import { protect, restrictTo } from "../middleware/auth.middleware.js";

// Both routers are mounted on /api/alerts, so roles are checked per route:
// a router-level restrictTo would also block requests meant for the other router.
const companyOnly = restrictTo("company", "admin");
const distributorOnly = restrictTo("distributor");
// Expiry warnings are scoped per role inside the controller
const partnerRoles = restrictTo("company", "admin", "distributor", "channel_partner", "customer");

// ── Company routes ──────────────────────────────────────────
const router = express.Router();

router.get("/partner-allocations", protect, companyOnly, getPartnerAllocations);
router.get("/unread-count",        protect, companyOnly, getUnreadCount);
router.patch("/mark-all-read",     protect, companyOnly, markAllAlertsAsRead);
router.patch("/:licenseId/read",   protect, companyOnly, markAlertAsRead);
router.get("/expiry-warnings",             protect, partnerRoles, getExpiryWarnings);
router.patch("/expiry/:licenseId/dismiss", protect, partnerRoles, dismissExpiryWarning);

// ── Distributor routes ──────────────────────────────────────
const distributorRouter = express.Router();

distributorRouter.get("/distributor-allocations",       protect, distributorOnly, getDistributorAllocations);
distributorRouter.get("/distributor-unread-count",      protect, distributorOnly, getDistributorUnreadCount);
distributorRouter.patch("/distributor-mark-all-read",   protect, distributorOnly, markAllDistributorAlertsAsRead);
distributorRouter.patch("/distributor/:licenseId/read", protect, distributorOnly, markDistributorAlertAsRead);

export { distributorRouter };
export default router;
