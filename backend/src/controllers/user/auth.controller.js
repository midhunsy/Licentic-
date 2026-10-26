// Sign-in, two-factor, sessions and passwords
import jwt from "jsonwebtoken";
import { loginUserService, toPublicUser } from "../../services/user.service.js";
import { issueSession, rotateSession, endSession, revokeAllSessions, clearSessionCookies } from "../../services/session.service.js";
import { findOrganizationBySlug } from "../../services/tenant.service.js";
import { recordAudit } from "../../services/audit.service.js";
import { config } from "../../config/env.config.js";
import { withoutTenantScope } from "../../utils/tenantPlugin.js";
import { generateTotpSecret, verifyTotp, otpauthUrl } from "../../utils/totp.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import User from "../../models/user.model.js";
import ApiError from "../../utils/ApiError.js";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import logger from "../../config/logger.config.js";
import { sendPasswordResetEmail } from "../../services/email/email.service.js";
import { normalizeEmail, resolveProjectKey } from "../../utils/projectScope.js";

// Short-lived token that only allows finishing a two-factor login
const issueMfaChallenge = (user) =>
  jwt.sign({ userid: String(user._id), typ: "mfa" }, config.jwtSecret, { expiresIn: "5m" });

// Controller to login user
// A failed sign-in is recorded against every account with that email (in each organization),
// so the account's owner, their partners and the organization can see attempts on it
const recordFailedSignIn = async (email, err, req) => {
  if (!email || ![401, 403, 409].includes(err?.statusCode)) return;
  const matches = await withoutTenantScope(() =>
    User.find({ email: String(email).toLowerCase().trim() }).select("_id tenantId").limit(5).lean()
  );
  for (const m of matches) {
    await recordAudit({
      action: "auth.login_failed",
      entityType: "user",
      entityId: m._id,
      tenantId: m.tenantId,
      actorId: null,
      actorRole: "anonymous",
      req,
      outcome: "failed",
      meta: { reason: err.message },
    });
  }
};

export const loginUser = catchAsync(async (req, res, next) => {
  const { email, password, role, source, tenant } = req.body;

  // Rejects bad credentials, deactivated accounts, and ambiguous multi-organization emails
  let user;
  try {
    user = await loginUserService({ email, password, role, source, tenant });
  } catch (err) {
    await recordFailedSignIn(email, err, req);
    throw err;
  }

  if (user.mfaEnabled) {
    return sendResponse(res, 200, "Enter the code from your authenticator app", {
      mfaRequired: true,
      mfaToken: issueMfaChallenge(user),
    });
  }

  const session = await issueSession(req, res, user);
  await recordAudit({ action: "auth.login", entityType: "user", entityId: user._id, tenantId: user.tenantId, actorId: user._id, actorRole: user.role, req });

  // The body token serves the dashboard and API clients; cookies serve the browser
  sendResponse(res, 200, "Login successful", { user: toPublicUser(user), token: session.token });
});

// Second login step for accounts with two-factor authentication
export const verifyMfaLogin = catchAsync(async (req, res, next) => {
  const { mfaToken, code } = req.body;

  let decoded;
  try {
    decoded = jwt.verify(String(mfaToken || ""), config.jwtSecret);
  } catch {
    return next(new ApiError(401, "Your sign-in attempt expired. Please log in again."));
  }
  if (decoded.typ !== "mfa") return next(new ApiError(401, "Invalid sign-in attempt"));

  const user = await withoutTenantScope(() => User.findById(decoded.userid).select("+mfaSecret"));
  if (!user || user.isDeleted || !user.mfaEnabled) return next(new ApiError(401, "Invalid sign-in attempt"));

  if (!verifyTotp(user.mfaSecret, code)) {
    await recordAudit({ action: "auth.mfa_failed", entityType: "user", entityId: user._id, tenantId: user.tenantId, actorId: null, actorRole: "anonymous", req, outcome: "failed", meta: { reason: "Wrong authentication code" } });
    return next(new ApiError(401, "Invalid authentication code"));
  }

  const session = await issueSession(req, res, user);
  await recordAudit({ action: "auth.login", entityType: "user", entityId: user._id, tenantId: user.tenantId, actorId: user._id, actorRole: user.role, req, meta: { mfa: true } });
  sendResponse(res, 200, "Login successful", { user: toPublicUser(user), token: session.token });
});

// Controller to swap a refresh token (cookie, or body for API clients) for a new session
export const refreshSession = catchAsync(async (req, res) => {
  const { token, user } = await rotateSession(req, res);
  sendResponse(res, 200, "Session refreshed", { token, user: toPublicUser(user) });
});

// Controller to log out this device (revokes its refresh tokens, clears cookies)
export const logoutUser = catchAsync(async (req, res) => {
  // Sign-out needs no valid session; when the access token is still good, say who left
  let who = null;
  try {
    const raw = req.get("authorization")?.replace(/^Bearer\s+/i, "") || req.cookies?.accessToken;
    if (raw) who = jwt.verify(raw, config.jwtSecret);
  } catch {
    who = null;
  }
  await endSession(req, res);
  if (who?.typ === "access" && who.userid) {
    await recordAudit({ action: "auth.logout", entityType: "user", entityId: who.userid, tenantId: who.tenantId || undefined, actorId: who.userid, actorRole: who.role, req });
  }
  sendResponse(res, 200, "Logged out");
});

// Controller to sign out every device of the logged-in user
export const logoutAllSessions = catchAsync(async (req, res) => {
  await revokeAllSessions(req.user.userid);
  await recordAudit({ action: "auth.logout_all", entityType: "user", entityId: req.user.userid, req });
  clearSessionCookies(res);
  sendResponse(res, 200, "Signed out of all devices");
});

// Controller to change the logged-in user's password
export const changePassword = catchAsync(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user.userid);
  if (!user) return next(new ApiError(404, "User not found"));

  const matches =
    typeof user.password === "string" && (await bcrypt.compare(currentPassword, user.password));
  if (!matches) return next(new ApiError(401, "Current password is incorrect"));

  if (currentPassword === newPassword) {
    return next(new ApiError(400, "New password must be different from the current password"));
  }

  user.password = newPassword; // hashed by the model hook
  user.mustChangePassword = false;
  user.isDefaultPassword = false;
  await user.save();

  // Every other session ends; this device gets a fresh one
  await revokeAllSessions(user._id);
  const fresh = await User.findById(user._id);
  const session = await issueSession(req, res, fresh);
  await recordAudit({ action: "auth.password_change", entityType: "user", entityId: user._id, req });

  sendResponse(res, 200, "Password changed successfully", { token: session.token });
});

// ---------------------------------------------------------------- TWO-FACTOR (TOTP)

// Step 1: generate a secret for the authenticator app (not active until confirmed)
export const setupMfa = catchAsync(async (req, res) => {
  const user = await User.findById(req.user.userid);
  const secret = generateTotpSecret();
  await User.updateOne({ _id: user._id }, { $set: { mfaPendingSecret: secret } });

  sendResponse(res, 200, "Scan the QR code or enter the key in your authenticator app, then confirm a code", {
    secret,
    otpauthUrl: otpauthUrl({ secret, account: user.email }),
  });
});

// Step 2: confirm a code from the app; two-factor becomes required from the next login
export const enableMfa = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userid).select("+mfaPendingSecret");
  if (!user?.mfaPendingSecret) return next(new ApiError(400, "Start two-factor setup first"));
  if (!verifyTotp(user.mfaPendingSecret, req.body.code)) {
    return next(new ApiError(400, "That code didn't match. Check the time on your phone and try again."));
  }

  await User.updateOne(
    { _id: user._id },
    { $set: { mfaEnabled: true, mfaSecret: user.mfaPendingSecret, mfaPendingSecret: null } }
  );
  await recordAudit({ action: "auth.mfa_enable", entityType: "user", entityId: user._id, req });
  sendResponse(res, 200, "Two-factor authentication is on");
});

// Turning it off needs the password and a current code
export const disableMfa = catchAsync(async (req, res, next) => {
  const { password, code } = req.body;
  const user = await User.findById(req.user.userid).select("+mfaSecret");
  if (!user?.mfaEnabled) return next(new ApiError(400, "Two-factor authentication is not on"));

  const passwordOk = typeof user.password === "string" && (await bcrypt.compare(String(password || ""), user.password));
  if (!passwordOk || !verifyTotp(user.mfaSecret, code)) {
    return next(new ApiError(401, "Password or code is incorrect"));
  }

  await User.updateOne({ _id: user._id }, { $set: { mfaEnabled: false, mfaSecret: null, mfaPendingSecret: null } });
  await recordAudit({ action: "auth.mfa_disable", entityType: "user", entityId: user._id, req });
  sendResponse(res, 200, "Two-factor authentication is off");
});

// Controller to request password reset (email-based)
export const forgotPassword = catchAsync(async (req, res, next) => {
  const { email, source, tenant } = req.body;

  if (!email) {
    return next(new ApiError(400, "Email is required"));
  }

  // Same response whether or not the account exists, so emails can't be enumerated
  const genericResponse = () =>
    sendResponse(res, 200, "If an account exists for this email, a reset link has been sent");

  // An email can exist once per organization and product project; narrow it when the caller can
  const query = { email: normalizeEmail(email), isDeleted: { $ne: true } };
  if (source) query.projectKey = resolveProjectKey({ role: "customer", source });
  if (tenant) {
    const org = await findOrganizationBySlug(tenant);
    if (!org) return genericResponse();
    query.tenantId = org._id;
  }
  const user = await withoutTenantScope(() => User.findOne(query).sort({ updatedAt: -1 }));
  if (!user) return genericResponse();

  // Generate secure reset token
  const resetToken = crypto.randomBytes(32).toString("hex");
  const hashedToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  user.resetPasswordToken = hashedToken;
  user.resetPasswordExpires = Date.now() + 15 * 60 * 1000; // 15 minutes
  await user.save({ validateBeforeSave: false });

  const frontendUrl = (process.env.FRONTEND_URL || process.env.CLIENT_URL || "").replace(/\/+$/, "");
  const resetLink = `${frontendUrl}/reset-password/${resetToken}`;

  try {
    await sendPasswordResetEmail({
      to: user.email,
      userName: user.name,
      resetLink,
    });
  } catch (err) {
    logger.error("Password reset email failed", { error: err.message });
  }

  genericResponse();
});

// Controller to reset password using token
export const resetPassword = catchAsync(async (req, res, next) => {
  const { token } = req.params;
  const { password } = req.body;

  if (!token || !password) {
    return next(new ApiError(400, "Token and new password are required"));
  }
  if (typeof password !== "string" || password.length < 8) {
    return next(new ApiError(400, "Password should have a minimum length of 8"));
  }

  const hashedToken = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: Date.now() },
  });

  if (!user) {
    return next(new ApiError(400, "Invalid or expired password reset token"));
  }

  user.password = password; // hashing handled in model middleware
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.mustChangePassword = false;
  user.isDefaultPassword = false;

  await user.save();

  // Anyone holding the old password's sessions is signed out
  await revokeAllSessions(user._id);
  await recordAudit({ action: "auth.password_reset", entityType: "user", entityId: user._id, tenantId: user.tenantId, actorId: user._id, actorRole: user.role, req });

  sendResponse(res, 200, "Password reset successful");
});

