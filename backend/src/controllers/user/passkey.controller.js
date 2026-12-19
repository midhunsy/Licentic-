import crypto from "crypto";
import mongoose from "mongoose";
import User from "../../models/user.model.js";
import { issueMfaChallenge, recordFailedSignIn } from "./auth.controller.js";
import { recordAudit } from "../../services/audit.service.js";
import { issueSession } from "../../services/session.service.js";
import { findOrganizationBySlug } from "../../services/tenant.service.js";
import { toPublicUser } from "../../services/user.service.js";
import { createPasskeySecret, hashPasskey, verifyPasskey } from "../../services/passkey.service.js";
import { normalizeEmail } from "../../utils/projectScope.js";
import { withoutTenantScope } from "../../utils/tenantPlugin.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import ApiError from "../../utils/ApiError.js";

const INVALID_CREDENTIALS = "Invalid email or Passkey";

export const generatePasskey = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userid).select("+passkeyVerifier");
  if (!user) return next(new ApiError(404, "User not found"));

  const replacing = !!user.passkeyEnabled || typeof user.passkeyVerifier === "string";
  if (replacing && req.body?.confirm !== true) {
    return next(new ApiError(409, "A Passkey already exists. Confirm that you want to replace it."));
  }

  const previousVersion = user.passkeyVersion || 0;
  const version = previousVersion + 1;
  const secret = createPasskeySecret();
  const now = new Date();
  const versionFilter = previousVersion === 0
    ? { $or: [{ passkeyVersion: 0 }, { passkeyVersion: { $exists: false } }] }
    : { passkeyVersion: previousVersion };
  const updated = await User.findOneAndUpdate(
    { _id: user._id, ...versionFilter },
    {
      $set: {
        passkeyEnabled: true,
        passkeyVerifier: hashPasskey({ userId: user._id, version, passkey: secret }),
        passkeyCreatedAt: now,
        passkeyLastUsedAt: null,
        passkeyVersion: version,
        passkeyRotatedAt: replacing ? now : null,
      },
    },
    { new: true }
  );
  if (!updated) return next(new ApiError(409, "The Passkey changed in another session. Try again."));

  await recordAudit({
    action: replacing ? "auth.passkey_rotate" : "auth.passkey_generate",
    entityType: "user",
    entityId: user._id,
    tenantId: user.tenantId,
    actorId: user._id,
    actorRole: user.role,
    req,
    meta: { version },
  });

  sendResponse(res, 200, replacing ? "Passkey replaced. The old Passkey no longer works." : "Passkey generated", {
    passkey: secret,
    passkeyEnabled: true,
    passkeyCreatedAt: updated.passkeyCreatedAt,
  });
});

export const revokePasskey = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userid);
  if (!user) return next(new ApiError(404, "User not found"));

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passkeyEnabled: false,
        passkeyVerifier: null,
        passkeyCreatedAt: null,
        passkeyLastUsedAt: null,
        passkeyRotatedAt: new Date(),
      },
      $inc: { passkeyVersion: 1 },
    }
  );

  await recordAudit({
    action: "auth.passkey_revoke",
    entityType: "user",
    entityId: user._id,
    tenantId: user.tenantId,
    actorId: user._id,
    actorRole: user.role,
    req,
  });

  sendResponse(res, 200, "Passkey revoked. Your password and authenticator apps are unchanged.", { passkeyEnabled: false });
});

export const loginWithPasskey = catchAsync(async (req, res, next) => {
  const { email, passkey, tenant: tenantRaw } = req.body;
  const tenant = typeof tenantRaw === "string" ? tenantRaw.trim() : tenantRaw;
  let user;

  try {
    const query = { email: normalizeEmail(email), passkeyEnabled: true };
    if (tenant) {
      const org = await findOrganizationBySlug(tenant);
      query.tenantId = org?._id || new mongoose.Types.ObjectId();
    }

    const candidates = await withoutTenantScope(() => User.find(query).select("+passkeyVerifier"));
    if (!tenant && candidates.length > 1) {
      const organizations = new Set(candidates.map((candidate) => String(candidate.tenantId)));
      throw new ApiError(
        409,
        organizations.size > 1
          ? "This email belongs to more than one organization. Enter your organization ID to continue."
          : "This email has more than one Passkey account here. Please contact support."
      );
    }

    const matches = candidates.filter((candidate) =>
      verifyPasskey({
        userId: candidate._id,
        version: candidate.passkeyVersion || 0,
        passkey,
        verifier: candidate.passkeyVerifier,
      })
    );

    if (matches.length > 1) {
      const organizations = new Set(matches.map((m) => String(m.tenantId)));
      throw new ApiError(
        409,
        organizations.size > 1
          ? "This email belongs to more than one organization. Enter your organization ID to continue."
          : "This email has more than one Passkey account here. Please contact support."
      );
    }
    if (!matches.length) {
      verifyPasskey({ userId: crypto.randomUUID(), version: 0, passkey, verifier: null });
      throw new ApiError(401, INVALID_CREDENTIALS);
    }

    user = matches[0];
    if (user.isDeleted || user.isActive === false) {
      throw new ApiError(403, "Your account has been deactivated. Please contact support.");
    }
  } catch (err) {
    await recordFailedSignIn(email, err, req);
    throw err;
  }

  if (user.mfaEnabled) {
    return sendResponse(res, 200, "Enter the code from your authenticator app", {
      mfaRequired: true,
      mfaToken: issueMfaChallenge(user, "passkey"),
    });
  }

  const session = await issueSession(req, res, user);
  await withoutTenantScope(() =>
    User.updateOne({ _id: user._id }, { $set: { passkeyLastUsedAt: new Date() } })
  );
  await recordAudit({
    action: "auth.login",
    entityType: "user",
    entityId: user._id,
    tenantId: user.tenantId,
    actorId: user._id,
    actorRole: user.role,
    req,
    meta: { via: "passkey" },
  });

  sendResponse(res, 200, "Login successful", { user: toPublicUser(user), token: session.token });
});
