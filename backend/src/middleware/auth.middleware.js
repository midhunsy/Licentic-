import crypto from "crypto";
import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import Transaction from "../models/transaction.model.js";
import { verifyAccessToken } from "../utils/Token.js";
import User from "../models/user.model.js";
import Organization from "../models/organization.model.js";
import ApiKey from "../models/apiKey.model.js";
import licenseModel from "../models/license.model.js";
import logger from "../config/logger.config.js";
import { runWithContext } from "../utils/requestContext.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { STAFF_MODULES, isSelfServicePath, isReadableByAllStaff, moduleForPath, normalizePermissions } from "../utils/staffAccess.js";

const extractToken = (req) => {
  // 1️⃣ Normal API calls (Axios)
  if (req.headers.authorization?.startsWith("Bearer ")) {
    return req.headers.authorization.split(" ")[1];
  }
  // 2️⃣ Browser file downloads (window.open)
  return req.cookies?.accessToken || null;
};

// Resolves the token to a live, non-deactivated user in an active organization.
// Throws ApiError(401/403).
const authenticate = async (token) => {
  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }
  if (decoded.typ && decoded.typ !== "access") throw new ApiError(401, "Invalid or expired token");

  const user = await withoutTenantScope(() =>
    User.findById(decoded.userid).select("role isDeleted tenantId tokenVersion permissions").lean()
  );
  if (!user) throw new ApiError(401, "Invalid or expired token");
  if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    throw new ApiError(401, "Session has been revoked. Please log in again.");
  }
  if (user.isDeleted) {
    throw new ApiError(403, "Your account has been deactivated. Please contact support.");
  }

  if (user.role !== "admin" && user.tenantId) {
    const org = await Organization.findById(user.tenantId).select("status").lean();
    if (org?.status === "suspended") {
      throw new ApiError(403, "Your organization's access is suspended. Please contact support.");
    }
  }

  // Role and tenant come from the database so changes take effect immediately
  return {
    userid: String(user._id),
    role: user.role,
    tenantId: user.tenantId ? String(user.tenantId) : null,
    ...(user.role === "staff" ? { permissions: normalizePermissions(user.permissions) } : {}),
  };
};

// The organization's owner: its oldest active company account
const organizationOwner = (tenantId) =>
  withoutTenantScope(() =>
    User.findOne({ tenantId, role: "company", isDeleted: { $ne: true } })
      .sort({ createdAt: 1 })
      .select("_id")
      .lean()
  );

/**
 * Staff: their own account endpoints run as themselves; a permitted module runs
 * as the organization owner (see utils/staffAccess.js); everything else is refused.
 * Returns the identity the request runs as, plus the audit actor.
 */
const resolveStaffAccess = async (user, method, url) => {
  if (isSelfServicePath(url)) return { acting: user, actor: user };

  const module = moduleForPath(url);
  const allowed = (module && user.permissions.includes(module)) || isReadableByAllStaff(method, url);
  if (!allowed) {
    throw new ApiError(403, module ? `Your staff access doesn't include ${STAFF_MODULES[module].toLowerCase()}` : "Not available to staff accounts");
  }
  const owner = await organizationOwner(user.tenantId);
  if (!owner) throw new ApiError(403, "Your organization has no active owner account");

  return {
    acting: { userid: String(owner._id), role: "company", tenantId: user.tenantId, staff: { id: user.userid, permissions: user.permissions, module } },
    actor: user,
  };
};

// Platform admins work across organizations; everyone else is scoped to theirs.
// userId/role name the real person (audit), even when a staff member acts as the owner.
const userContext = (user, actor = user) => ({
  tenantId: user.tenantId,
  bypass: user.role === "admin",
  userId: actor.userid,
  role: actor.role,
});

// The identity a request runs as (`user`) and the person behind it (`actor`)
const identify = async (req, token) => {
  const user = await authenticate(token);
  if (user.role !== "staff") return { user, actor: user };
  const { acting, actor } = await resolveStaffAccess(user, req.method, req.originalUrl);
  return { user: acting, actor };
};

const attachUser = async (req, res, next, token) => {
  let identity;
  try {
    identity = await identify(req, token);
  } catch (err) {
    return next(err);
  }
  req.user = identity.user;
  runWithContext(userContext(identity.user, identity.actor), () => next());
};

export const protect = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    return next(new ApiError(401, "Unauthorized: No token provided"));
  }
  return attachUser(req, res, next, token);
};

// Attaches req.user when a valid token is present; anonymous requests pass through.
export const optionalAuth = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return next();
  return attachUser(req, res, next, token);
};

// Owner-only actions a staff member can't take even with the module (e.g. managing staff)
export const denyStaff = (req, res, next) => {
  if (req.user?.staff) return next(new ApiError(403, "Only the organization owner can do this"));
  next();
};

export const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Unauthorized user"));
    }

    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, "Forbidden: You do not have permission"));
    }

    next();
  };
};

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export const hashApiKey = (key) => crypto.createHash("sha256").update(String(key)).digest("hex");

/**
 * Identifies an x-api-key. Returns null when invalid, otherwise
 *   { legacy: true }                          — the global EXTERNAL_API_KEY (all tenants)
 *   { tenantId, productId, keyId }            — an organization's own key
 */
export const resolveApiKey = async (key) => {
  if (typeof key !== "string" || !key) return null;

  const legacy = process.env.EXTERNAL_API_KEY;
  if (legacy && safeEqual(key, legacy)) return { legacy: true };

  if (!key.startsWith("lk_")) return null;
  const doc = await withoutTenantScope(() =>
    ApiKey.findOne({ keyHash: hashApiKey(key), revokedAt: null }).lean()
  );
  if (!doc) return null;

  ApiKey.updateOne({ _id: doc._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});
  return { tenantId: String(doc.tenantId), productId: doc.productId ? String(doc.productId) : null, keyId: String(doc._id) };
};

// Kept for callers that only need a yes/no on the legacy key
export const isValidApiKey = (key) => {
  const expected = process.env.EXTERNAL_API_KEY;
  return !!expected && typeof key === "string" && safeEqual(key, expected);
};

const integrationContext = (integration) =>
  integration.legacy ? { bypass: true, integration: true } : { tenantId: integration.tenantId, integration: true };

// True when the user owns the license or owns one of its ancestors in the allocation tree.
export const canAccessLicense = async (user, license) => {
  if (!user || !license) return false;
  if (["company", "admin"].includes(user.role)) return true;

  let current = license;
  for (let depth = 0; current && depth < 6; depth++) {
    if (String(current.ownerUserId?._id || current.ownerUserId) === String(user.userid)) {
      return true;
    }
    if (!current.parentLicenseId) return false;
    current = await licenseModel
      .findById(current.parentLicenseId?._id || current.parentLicenseId)
      .select("ownerUserId parentLicenseId")
      .lean();
  }
  return false;
};

/**
 * Guards endpoints called by product apps (heartbeat, usage, license status).
 * Accepts an API key (an organization's key, or the legacy global key), or a user
 * token that can access the license named by req.params/body[licenseParam].
 * An organization key only reaches that organization's data.
 *
 * PRODUCT_AUTH_MODE=warn lets unauthenticated calls through with a log line, so
 * product teams can roll out the key without an outage. Default: enforce.
 */
export const productAuth = (licenseParam = "licenseId") => async (req, res, next) => {
  const warnOnly = process.env.PRODUCT_AUTH_MODE === "warn";

  const reject = (status, message) => {
    if (warnOnly) {
      logger.warn("productAuth: unauthenticated product call allowed (warn mode)", {
        path: req.originalUrl,
        reason: message,
      });
      return next();
    }
    return next(new ApiError(status, message));
  };

  const integration = await resolveApiKey(req.headers["x-api-key"]);
  if (integration) {
    req.integration = integration;
    return runWithContext(integrationContext(integration), () => next());
  }

  const token = extractToken(req);
  if (!token) return reject(401, "API key or token required");

  let actor;
  try {
    ({ user: req.user, actor } = await identify(req, token));
  } catch (err) {
    return reject(err.statusCode || 401, err.message);
  }

  runWithContext(userContext(req.user, actor), async () => {
    const licenseId = licenseParam ? req.params[licenseParam] || req.body?.[licenseParam] : null;
    if (!licenseId) return next();
    if (!mongoose.isValidObjectId(licenseId)) return next(new ApiError(400, "Invalid license ID"));

    const license = await licenseModel.findById(licenseId).select("ownerUserId parentLicenseId").lean();
    if (!license) return next(new ApiError(404, "License not found"));

    if (!(await canAccessLicense(req.user, license))) {
      return reject(403, "You do not have access to this license");
    }
    next();
  });
};

/**
 * Use after productAuth: lets through an integration key, company/admin, or the
 * user the transaction belongs to. Covers transaction details, invoices, upgrade status.
 */
export const transactionAccess = (param = "transactionId") => async (req, res, next) => {
  const id = req.params[param];
  if (!mongoose.isValidObjectId(id)) return next(new ApiError(400, "Invalid transaction ID"));
  if (req.integration) return next();
  if (!req.user) {
    // productAuth in warn mode let an anonymous call through
    return process.env.PRODUCT_AUTH_MODE === "warn" ? next() : next(new ApiError(401, "Unauthorized"));
  }
  if (["company", "admin"].includes(req.user.role)) {
    // Tenant scoping still applies: a company only finds its own transactions
    const exists = await Transaction.exists({ _id: id });
    return exists ? next() : next(new ApiError(404, "Transaction not found"));
  }

  const txn = await Transaction.findById(id).select("userId").lean();
  if (!txn) return next(new ApiError(404, "Transaction not found"));
  if (String(txn.userId) !== String(req.user.userid)) {
    return next(new ApiError(403, "You do not have access to this transaction"));
  }
  next();
};

// Public endpoint that behaves differently for an API key or a logged-in user.
export const identifyCaller = async (req, res, next) => {
  const integration = await resolveApiKey(req.headers["x-api-key"]);
  if (integration) {
    req.integration = integration;
    return runWithContext(integrationContext(integration), () => next());
  }
  return optionalAuth(req, res, next);
};

// Server-to-server only: requires an API key.
export const requireApiKey = async (req, res, next) => {
  if (!req.headers["x-api-key"]) return next(new ApiError(401, "API Key missing"));
  const integration = await resolveApiKey(req.headers["x-api-key"]);
  if (!integration) return next(new ApiError(403, "Invalid API Key"));
  req.integration = integration;
  runWithContext(integrationContext(integration), () => next());
};
