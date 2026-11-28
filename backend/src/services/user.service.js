import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User, { BCRYPT_ROUNDS } from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import {
  assertProjectUserUnique,
  normalizeEmail,
} from "../utils/projectScope.js";
import { getTenantId } from "../utils/requestContext.js";
import { getDefaultTenantId, withoutTenantScope } from "../utils/tenantPlugin.js";
import { findOrganizationBySlug } from "./tenant.service.js";

// Strips everything a client must not see from a user document
export const toPublicUser = (user) => {
  const userObj = typeof user.toObject === "function" ? user.toObject() : { ...user };
  for (const field of [
    "password",
    "resetPasswordToken",
    "resetPasswordExpires",
    "mfaSecret",
    "mfaPendingSecret",
    "mfaPendingName",
    "mfaDevices",
    "mfaBackupCodes",
    "tokenVersion",
    "__v",
    "createdAt",
    "updatedAt",
  ]) {
    delete userObj[field];
  }
  if (userObj.invite) delete userObj.invite.tokenHash;
  return userObj;
};

/**
 * Creates a user in an organization: the explicit `tenantId`, else the caller's
 * organization, else the default organization.
 */
export const createUserService = async (userData) => {
  const tenantId = userData.tenantId || getTenantId() || getDefaultTenantId();

  const projectKey = await assertProjectUserUnique(User, {
    role: userData.role,
    source: userData.source,
    orgName: userData.orgName,
    email: userData.email,
    tenantId,
  });

  const user = await User.create({ ...userData, tenantId, projectKey, email: normalizeEmail(userData.email) });
  return toPublicUser(user);
};

/**
 * Checks credentials across organizations. An email may exist in several
 * organizations; the password picks the account, and if it still matches more
 * than one the caller must name the organization.
 */
export const loginUserService = async ({ email, password, role, tenant }) => {
  const query = { email: normalizeEmail(email) };

  if (role) {
    query.role = role;
  }
  // `source` (the product a customer signs in from) no longer narrows the account: a customer has
  // one account for every product
  if (tenant) {
    const org = await findOrganizationBySlug(tenant);
    // Unknown organization: match nothing, same response as a wrong password
    query.tenantId = org?._id || new mongoose.Types.ObjectId();
  }

  const candidates = await withoutTenantScope(() => User.find(query));

  // Same response for unknown email, passwordless (synced) account, or wrong password
  const matches = [];
  for (const candidate of candidates) {
    if (typeof candidate.password === "string" && (await bcrypt.compare(password, candidate.password))) {
      matches.push(candidate);
    }
  }
  if (matches.length === 0) throw new ApiError(401, "Invalid email or password");
  if (matches.length > 1) {
    const organizations = new Set(matches.map((m) => String(m.tenantId)));
    throw new ApiError(
      409,
      organizations.size > 1
        ? "This email belongs to more than one organization. Enter your organization ID to continue."
        : "This email has more than one account here with the same password. Please contact support."
    );
  }

  const user = matches[0];
  if (user.isDeleted) {
    throw new ApiError(403, "Your account has been deactivated. Please contact support.");
  }

  // Re-hash with today's work factor while the password is at hand (older accounts used 10)
  if (bcrypt.getRounds(user.password) < BCRYPT_ROUNDS) {
    user.password = password;
    const at = user.passwordChangedAt;
    await user.save({ validateBeforeSave: false });
    if (at !== undefined) await User.updateOne({ _id: user._id }, { $set: { passwordChangedAt: at } });
  }

  return user;
};

export const getUserService = async (userId) => {
  return await User.findById(userId).select("-password -__v -createdAt -updatedAt");
}
