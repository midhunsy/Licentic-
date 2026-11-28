import express from "express";
import {
  getUser,
  createUser,
  loginUser,
  getBelowRoleUsers,
  updateUser,
  fetchDistributors,
  getActiveUsersForManagement,
  getDeactivationImpact,
  getDeactivatedUsers,
  reactivateUser,
  deactivateDistributorOrCP,
  getRoleUsers,
} from "../controllers/user.controller.js";
import {
  createUserSchema,
  loginSchema,
  updateUserSchema,
  changePasswordSchema,
} from "../schemas/user.schema.js";
import validate from "../middleware/validateRequest.middleware.js";
import { protect, restrictTo, optionalAuth } from "../middleware/auth.middleware.js";
import { authLimiter, passwordResetLimiter } from "../middleware/rateLimiter.js";
import {
  forgotPassword,
  resetPassword,
  logoutUser,
  logoutAllSessions,
  refreshSession,
  changePassword,
  verifyMfaLogin,
  setupMfa,
  enableMfa,
  disableMfa,
  backupCodesStatus,
  regenerateBackupCodes,
  listMfaDevices,
  renameMfaDevice,
  removeMfaDevice,
  getInvite,
  acceptInvite,
  resendInvite,
} from "../controllers/user.controller.js";
import { exportMyData, eraseMyAccount } from "../controllers/privacy.controller.js";
import { deleteUser } from "../controllers/user/lifecycle.controller.js";
import { getPreferences, updatePreferences, setUserLocation, uploadBackground, getBackground } from "../controllers/preferences.controller.js";

const router = express.Router();

router.get("/me", protect, getUser);
// Anonymous callers may only create customers; logged-in callers may create roles below their own
router.post("/register", authLimiter, optionalAuth, validate(createUserSchema), createUser);
router.post("/login", authLimiter, validate(loginSchema), loginUser);
router.post("/login/mfa", authLimiter, verifyMfaLogin);
router.post("/refresh", authLimiter, refreshSession);
router.post("/logout", logoutUser);
router.post("/logout-all", protect, logoutAllSessions);
router.post("/change-password", protect, validate(changePasswordSchema), changePassword);

// Two-factor authentication
router.post("/mfa/setup", protect, setupMfa);
router.post("/mfa/enable", protect, enableMfa);
router.post("/mfa/disable", protect, disableMfa);
router.get("/mfa/backup-codes", protect, backupCodesStatus);
router.post("/mfa/backup-codes", protect, regenerateBackupCodes);
// Several authenticator apps per account
router.get("/mfa/devices", protect, listMfaDevices);
router.patch("/mfa/devices/:id", protect, renameMfaDevice);
router.post("/mfa/devices/:id/remove", protect, removeMfaDevice);
// Dashboard personalization (any signed-in user, incl. staff for themselves)
router.get("/me/preferences", protect, getPreferences);
router.put("/me/preferences", protect, updatePreferences);
router.get("/me/background", protect, getBackground);
router.put("/me/background", protect, uploadBackground);
// Organization sets a partner's or customer's state (zone reporting)
router.patch("/:userId/location", protect, restrictTo("company"), setUserLocation);

// Personal data rights (DPDP Act): download my data, erase my (customer) account
router.get("/me/data-export", protect, exportMyData);
router.post("/me/erase", authLimiter, protect, eraseMyAccount);

router.get("/below-role-users", protect, getBelowRoleUsers);
router.patch("/update/me", protect, validate(updateUserSchema), updateUser);
router.get("/get-distributors", protect, restrictTo("company"), fetchDistributors);

router.post("/forgot-password", passwordResetLimiter, forgotPassword);
// Invitations: open the link, choose a password (public, rate limited); send a new one
router.get("/invite/:token", authLimiter, getInvite);
router.post("/invite/:token", authLimiter, acceptInvite);
router.post("/:userId/invite", protect, restrictTo("admin", "company", "distributor", "channel_partner"), resendInvite);
router.post("/reset-password/:token", passwordResetLimiter, resetPassword);

router.get(
  "/role-users",
  protect,
  restrictTo("company", "distributor", "channel_partner"),
  getRoleUsers
);

// Get active users for management
router.get(
  "/active",
  protect,
  restrictTo("company"),
  getActiveUsersForManagement
);

// Add these new routes before export
router.get(
  "/deactivation-impact/:userId",
  protect,
  restrictTo("company"),
  getDeactivationImpact
);

// Get all deactivated users
router.get(
  "/deactivated",
  protect,
  restrictTo("company"),
  getDeactivatedUsers
);

// Reactivate user
router.post(
  "/reactivate/:userId",
  protect,
  restrictTo("company"),
  reactivateUser
);

// Deactivate user (distributor, channel partner or customer)
router.post(
  "/deactivate/:userId",
  protect,
  restrictTo("company"),
  deactivateDistributorOrCP
);

// Delete permanently: only accounts with no licenses, payments or partners under them
router.delete("/:userId", protect, restrictTo("company"), deleteUser);

export default router;