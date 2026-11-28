import mongoose from "mongoose";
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
import { normalizeEmail } from "../../utils/projectScope.js";
import { assertStrongPassword } from "../../utils/passwordPolicy.js";
import { issueInvite, findByInviteToken, inviteStatus, neverChosePassword, unusablePassword } from "../../services/invite.service.js";
import Organization from "../../models/organization.model.js";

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
  const { email, password, role, tenant } = req.body;

  // Rejects bad credentials, deactivated accounts, and ambiguous multi-organization emails
  let user;
  try {
    user = await loginUserService({ email, password, role, tenant });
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

  const user = await loadAuthenticators(decoded.userid);
  if (!user || user.isDeleted || !user.mfaEnabled) return next(new ApiError(401, "Invalid sign-in attempt"));

  // Any of the account's authenticators, else a recovery code
  const device = matchDevice(user, code);
  const byApp = !!device;
  const byBackup = !byApp && (await useBackupCode(user._id, code));
  if (device) await touchDevice(user._id, device._id);
  if (!byApp && !byBackup) {
    await recordAudit({ action: "auth.mfa_failed", entityType: "user", entityId: user._id, tenantId: user.tenantId, actorId: null, actorRole: "anonymous", req, outcome: "failed", meta: { reason: "Wrong authentication code" } });
    return next(new ApiError(401, "Invalid authentication code"));
  }

  const session = await issueSession(req, res, user);
  const left = byBackup ? (await backupCodesLeft(user._id)).remaining : undefined;
  if (byBackup) {
    await recordAudit({ action: "auth.mfa_backup_used", entityType: "user", entityId: user._id, tenantId: user.tenantId, actorId: user._id, actorRole: user.role, req, meta: { backupCodesLeft: left } });
  }
  await recordAudit({ action: "auth.login", entityType: "user", entityId: user._id, tenantId: user.tenantId, actorId: user._id, actorRole: user.role, req, meta: { mfa: byBackup ? "recovery_code" : device.name || true } });
  sendResponse(res, 200, byBackup ? `Signed in with a recovery code (${left} left)` : "Login successful", {
    user: toPublicUser(user),
    token: session.token,
    ...(byBackup ? { backupCodesLeft: left } : {}),
  });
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
  assertStrongPassword(newPassword, user);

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

// Recovery (backup) codes: 10 one-time codes like "4f2a9-c81e0", shown once; only salted hashes are stored
const BACKUP_CODE_COUNT = 10;
const normalizeBackupCode = (code) => String(code || "").toLowerCase().replace(/[^0-9a-f]/g, "");
const hashBackupCode = (userId, code) => crypto.createHash("sha256").update(`${userId}:${normalizeBackupCode(code)}`).digest("hex");
const newBackupCodes = (userId) => {
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const raw = crypto.randomBytes(5).toString("hex");
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
  return { codes, stored: codes.map((c) => ({ hash: hashBackupCode(userId, c), usedAt: null })) };
};

// Uses up one backup code; true if it was valid and unused (atomic, so a code works once)
const useBackupCode = async (userId, code) => {
  if (normalizeBackupCode(code).length !== 10) return false;
  const result = await withoutTenantScope(() =>
    User.updateOne(
      { _id: userId, mfaBackupCodes: { $elemMatch: { hash: hashBackupCode(userId, code), usedAt: null } } },
      { $set: { "mfaBackupCodes.$.usedAt": new Date() } }
    )
  );
  return result.modifiedCount === 1;
};
const backupCodesLeft = async (userId) => {
  const u = await withoutTenantScope(() => User.findById(userId).select("+mfaBackupCodes mfaBackupCodesAt").lean());
  const codes = u?.mfaBackupCodes || [];
  return { remaining: codes.filter((c) => !c.usedAt).length, total: codes.length, generatedAt: u?.mfaBackupCodesAt || null };
};

// ---- Authenticator apps: up to MAX_AUTHENTICATORS per account; any one of them gives the code

export const MAX_AUTHENTICATORS = 5;
const deviceName = (name, fallback) => {
  const clean = typeof name === "string" ? name.trim().replace(/\s+/g, " ").slice(0, 40) : "";
  return clean || fallback;
};
const presentDevice = (d) => ({ id: d._id, name: d.name, createdAt: d.createdAt, lastUsedAt: d.lastUsedAt || null });
const passwordMatches = async (user, password) =>
  typeof user.password === "string" && typeof password === "string" && password.length > 0 && (await bcrypt.compare(password, user.password));

/**
 * The account with its authenticators. Accounts set up before several were allowed keep one
 * secret in mfaSecret: the first time, it becomes the authenticator "Authenticator app".
 */
const loadAuthenticators = async (userId) => {
  const find = () =>
    withoutTenantScope(() => User.findById(userId).select("+password +mfaSecret +mfaDevices +mfaPendingSecret +mfaPendingName"));
  const user = await find();
  if (user?.mfaSecret && !user.mfaDevices?.length) {
    await withoutTenantScope(() =>
      User.updateOne(
        { _id: user._id },
        { $set: { mfaDevices: [{ name: "Authenticator app", secret: user.mfaSecret, createdAt: user.mfaBackupCodesAt || new Date() }], mfaSecret: null } }
      )
    );
    return find();
  }
  return user;
};
const matchDevice = (user, code) => (user?.mfaDevices || []).find((d) => verifyTotp(d.secret, code)) || null;
const touchDevice = (userId, deviceId) =>
  withoutTenantScope(() => User.updateOne({ _id: userId, "mfaDevices._id": deviceId }, { $set: { "mfaDevices.$.lastUsedAt": new Date() } })).catch(() => {});

const turnOffMfa = (userId) =>
  User.updateOne(
    { _id: userId },
    { $set: { mfaEnabled: false, mfaSecret: null, mfaDevices: [], mfaPendingSecret: null, mfaPendingName: null, mfaBackupCodes: [], mfaBackupCodesAt: null } }
  );

// Step 1: a secret for a new authenticator app, not active until confirmed { name? }
export const setupMfa = catchAsync(async (req, res, next) => {
  const user = await loadAuthenticators(req.user.userid);
  const count = user.mfaDevices?.length || 0;
  if (user.mfaEnabled && count >= MAX_AUTHENTICATORS) {
    return next(new ApiError(400, `You can have up to ${MAX_AUTHENTICATORS} authenticators. Remove one first.`));
  }
  const secret = generateTotpSecret();
  const name = deviceName(req.body?.name, user.mfaEnabled ? `Authenticator ${count + 1}` : "Authenticator app");
  await User.updateOne({ _id: user._id }, { $set: { mfaPendingSecret: secret, mfaPendingName: name } });

  sendResponse(res, 200, "Scan the QR code or enter the key in your authenticator app, then confirm a code", {
    secret,
    name,
    otpauthUrl: otpauthUrl({ secret, account: user.email }),
  });
});

// Step 2: confirm a code from the new app { code, name?, password (when adding another one) }.
// The first one turns two-factor on and makes the recovery codes; later ones join the list.
export const enableMfa = catchAsync(async (req, res, next) => {
  const user = await loadAuthenticators(req.user.userid);
  if (!user?.mfaPendingSecret) return next(new ApiError(400, "Start two-factor setup first"));
  const adding = user.mfaEnabled;
  // Adding another authenticator needs the password, so a borrowed session can't add its own
  if (adding && !(await passwordMatches(user, req.body?.password))) {
    return next(new ApiError(401, "Enter your password to add another authenticator"));
  }
  if (adding && (user.mfaDevices?.length || 0) >= MAX_AUTHENTICATORS) {
    return next(new ApiError(400, `You can have up to ${MAX_AUTHENTICATORS} authenticators. Remove one first.`));
  }
  if (!verifyTotp(user.mfaPendingSecret, req.body?.code)) {
    return next(new ApiError(400, "That code didn't match. Check the time on your phone and try again."));
  }
  const name = deviceName(req.body?.name, user.mfaPendingName || "Authenticator app");
  if ((user.mfaDevices || []).some((d) => d.name.toLowerCase() === name.toLowerCase())) {
    return next(new ApiError(409, `You already have an authenticator called "${name}". Choose another name.`));
  }
  const device = { _id: new mongoose.Types.ObjectId(), name, secret: user.mfaPendingSecret, createdAt: new Date(), lastUsedAt: null };

  if (adding) {
    await User.updateOne({ _id: user._id }, { $push: { mfaDevices: device }, $set: { mfaPendingSecret: null, mfaPendingName: null } });
    await recordAudit({ action: "auth.mfa_device_add", entityType: "user", entityId: user._id, req, meta: { device: name } });
    return sendResponse(res, 200, `"${name}" added. Any of your authenticators can now give the code.`, { device: presentDevice(device) });
  }

  const backup = newBackupCodes(user._id);
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        mfaEnabled: true,
        mfaDevices: [device],
        mfaSecret: null,
        mfaPendingSecret: null,
        mfaPendingName: null,
        mfaBackupCodes: backup.stored,
        mfaBackupCodesAt: new Date(),
      },
    }
  );
  await recordAudit({ action: "auth.mfa_enable", entityType: "user", entityId: user._id, req, meta: { device: name } });
  sendResponse(res, 200, "Two-factor authentication is on. Save your recovery codes: they're shown only once.", {
    backupCodes: backup.codes,
    device: presentDevice(device),
  });
});

// GET /mfa/devices — the authenticators (never their secrets) and how many recovery codes are left
export const listMfaDevices = catchAsync(async (req, res) => {
  const user = await loadAuthenticators(req.user.userid);
  sendResponse(res, 200, "Authenticators", {
    enabled: !!user?.mfaEnabled,
    max: MAX_AUTHENTICATORS,
    devices: (user?.mfaDevices || []).map(presentDevice),
    recoveryCodes: await backupCodesLeft(req.user.userid),
  });
});

// PATCH /mfa/devices/:id { name }
export const renameMfaDevice = catchAsync(async (req, res, next) => {
  const user = await loadAuthenticators(req.user.userid);
  const device = (user?.mfaDevices || []).find((d) => String(d._id) === String(req.params.id));
  if (!device) return next(new ApiError(404, "Authenticator not found"));
  const name = deviceName(req.body?.name, "");
  if (!name) return next(new ApiError(400, "Give the authenticator a name"));
  if (user.mfaDevices.some((d) => String(d._id) !== String(device._id) && d.name.toLowerCase() === name.toLowerCase())) {
    return next(new ApiError(409, `You already have an authenticator called "${name}"`));
  }
  await User.updateOne({ _id: user._id, "mfaDevices._id": device._id }, { $set: { "mfaDevices.$.name": name } });
  sendResponse(res, 200, "Authenticator renamed", { device: presentDevice({ ...device.toObject(), name }) });
});

// POST /mfa/devices/:id/remove { password, code? } — removing the last one also needs a code (from
// it, or a recovery code) and turns two-factor off
export const removeMfaDevice = catchAsync(async (req, res, next) => {
  const user = await loadAuthenticators(req.user.userid);
  const device = (user?.mfaDevices || []).find((d) => String(d._id) === String(req.params.id));
  if (!device) return next(new ApiError(404, "Authenticator not found"));
  if (!(await passwordMatches(user, req.body?.password))) return next(new ApiError(401, "Password is incorrect"));

  if (user.mfaDevices.length === 1) {
    const code = req.body?.code;
    if (!(matchDevice(user, code) || (await useBackupCode(user._id, code)))) {
      return next(new ApiError(401, "This is your last authenticator: enter a code from it, or a recovery code, to turn two-factor off"));
    }
    await turnOffMfa(user._id);
    await recordAudit({ action: "auth.mfa_disable", entityType: "user", entityId: user._id, req, meta: { device: device.name } });
    return sendResponse(res, 200, "Authenticator removed. Two-factor authentication is off.", { enabled: false });
  }
  await User.updateOne({ _id: user._id }, { $pull: { mfaDevices: { _id: device._id } } });
  await recordAudit({ action: "auth.mfa_device_remove", entityType: "user", entityId: user._id, req, meta: { device: device.name } });
  sendResponse(res, 200, `"${device.name}" removed`, { enabled: true });
});

// Turning it off needs the password and a code from any authenticator (or a recovery code)
export const disableMfa = catchAsync(async (req, res, next) => {
  const { password, code } = req.body;
  const user = await loadAuthenticators(req.user.userid);
  if (!user?.mfaEnabled) return next(new ApiError(400, "Two-factor authentication is not on"));

  // A recovery code works too, for someone who lost the phone with the authenticator app
  if (!(await passwordMatches(user, password)) || !(matchDevice(user, code) || (await useBackupCode(user._id, code)))) {
    return next(new ApiError(401, "Password or code is incorrect"));
  }

  await turnOffMfa(user._id);
  await recordAudit({ action: "auth.mfa_disable", entityType: "user", entityId: user._id, req });
  sendResponse(res, 200, "Two-factor authentication is off");
});

// GET /mfa/backup-codes — how many recovery codes are left (never the codes themselves)
export const backupCodesStatus = catchAsync(async (req, res) => {
  sendResponse(res, 200, "Recovery codes", await backupCodesLeft(req.user.userid));
});

// POST /mfa/backup-codes { code } or { password } — a new set of recovery codes; the old ones stop
// working. The password is enough too, for someone who signed in with a recovery code after
// losing their phone.
export const regenerateBackupCodes = catchAsync(async (req, res, next) => {
  const user = await loadAuthenticators(req.user.userid);
  if (!user?.mfaEnabled) return next(new ApiError(400, "Turn on two-factor authentication first"));
  const byCode = req.body?.code && matchDevice(user, req.body.code);
  if (!byCode && !(await passwordMatches(user, req.body?.password))) {
    return next(new ApiError(401, "Enter a current code from one of your authenticators, or your password"));
  }
  const backup = newBackupCodes(user._id);
  await User.updateOne({ _id: user._id }, { $set: { mfaBackupCodes: backup.stored, mfaBackupCodesAt: new Date() } });
  await recordAudit({ action: "auth.mfa_backup_regenerate", entityType: "user", entityId: user._id, req });
  sendResponse(res, 200, "New recovery codes. The old ones no longer work.", { backupCodes: backup.codes });
});

// Controller to request password reset (email-based)
export const forgotPassword = catchAsync(async (req, res, next) => {
  const { email, tenant } = req.body;

  if (!email) {
    return next(new ApiError(400, "Email is required"));
  }

  // Same response whether or not the account exists, so emails can't be enumerated
  const genericResponse = () =>
    sendResponse(res, 200, "If an account exists for this email, a reset link has been sent");

  // An email has one customer account per organization (plus, possibly, a partner account);
  // `source` is accepted for older product apps but no longer narrows it
  const query = { email: normalizeEmail(email), isDeleted: { $ne: true } };
  if (tenant) {
    const org = await findOrganizationBySlug(tenant);
    if (!org) return genericResponse();
    query.tenantId = org._id;
  }
  const user = await withoutTenantScope(() => User.findOne(query).sort({ updatedAt: -1 }));
  if (!user) return genericResponse();

  // Never chose a password (invited, or bought without one): a fresh invitation, not a reset
  if (["pending", "expired"].includes(inviteStatus(user))) {
    await issueInvite(user._id, { reason: "activation", req });
    return genericResponse();
  }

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
  assertStrongPassword(password, user);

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


// ---------------------------------------------------------------- INVITATIONS

const INVALID_INVITE = "This link is invalid, already used or expired. Ask for a new invitation, or use Forgot password on the sign-in page.";

// GET /api/user/invite/:token — who the invitation is for (the page shows it before they choose a password)
export const getInvite = catchAsync(async (req, res, next) => {
  const user = await findByInviteToken(req.params.token);
  if (!user) return next(new ApiError(404, INVALID_INVITE));
  const org = await withoutTenantScope(() => Organization.findById(user.tenantId).select("name").lean());
  sendResponse(res, 200, "Invitation", {
    name: user.name,
    email: user.email,
    role: user.role,
    organization: org?.name || null,
    expiresAt: user.invite.expiresAt,
  });
});

// POST /api/user/invite/:token { password } — chooses the password, uses up the link, signs them in
export const acceptInvite = catchAsync(async (req, res, next) => {
  const user = await findByInviteToken(req.params.token);
  if (!user) return next(new ApiError(404, INVALID_INVITE));
  const { password } = req.body || {};
  assertStrongPassword(password, user);

  const now = new Date();
  user.password = password; // hashed by the model
  user.invite.tokenHash = null;
  user.invite.acceptedAt = now;
  user.mustChangePassword = false;
  user.isDefaultPassword = false;
  await user.save();
  // Any session from before (there shouldn't be one) ends
  await withoutTenantScope(() => User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 }, $set: { emailVerifiedAt: now } }));

  await recordAudit({ action: "user.invite_accepted", entityType: "user", entityId: user._id, tenantId: user.tenantId, actorId: user._id, actorRole: user.role, entityLabel: user.email, req });

  const fresh = await withoutTenantScope(() => User.findById(user._id));
  if (fresh.isActive === false) {
    return sendResponse(res, 200, "Password set. Your account is not active yet; your organization will let you know.", { signedIn: false });
  }
  const session = await issueSession(req, res, fresh);
  await recordAudit({ action: "auth.login", entityType: "user", entityId: fresh._id, tenantId: fresh.tenantId, actorId: fresh._id, actorRole: fresh.role, req, meta: { via: "invitation" } });
  sendResponse(res, 200, "Welcome! Your password is set.", { signedIn: true, user: toPublicUser(fresh), token: session.token });
});

/**
 * POST /api/user/:userId/invite — sends a new link (the old one stops working). For accounts whose
 * owner never chose a password: the organization, the platform admin, or whoever invited them.
 * Accounts still on an old emailed temporary password are moved to an invitation too.
 */
export const resendInvite = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.userId)) return next(new ApiError(400, "Invalid user"));
  const target = await User.findOne({ _id: req.params.userId, isDeleted: { $ne: true } }).select("name email role tenantId invite isDefaultPassword passwordChangedAt addedBy");
  if (!target) return next(new ApiError(404, "User not found"));

  const isOrg = ["admin", "company"].includes(req.user.role);
  const invitedByMe = String(target.invite?.invitedBy || "") === String(req.user.userid);
  if (!isOrg && !invitedByMe) return next(new ApiError(403, "Only your organization or whoever added this person can invite them again"));

  const status = inviteStatus(target);
  // An emailed temporary password, or a random one from the dashboard that nobody was ever told
  const onTemporaryPassword = !status && (target.isDefaultPassword || neverChosePassword(target));
  if (!["pending", "expired"].includes(status) && !onTemporaryPassword) {
    return next(new ApiError(409, "This person has already chosen a password. They can use Forgot password."));
  }
  if (onTemporaryPassword) {
    // Retire the emailed temporary password: from now on only the link gets them in
    target.password = unusablePassword();
    await target.save();
  }

  const invite = await issueInvite(target._id, { invitedBy: req.user.staff?.id || req.user.userid, reason: target.role === "customer" ? "account" : target.invite?.reason || "account", req });
  sendResponse(res, 200, invite.emailed ? `Invitation sent to ${target.email}` : "Invitation link ready to share", { invite });
});
