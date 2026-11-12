import ApiError from "./ApiError.js";
import { getDefaultTenantId } from "./tenantPlugin.js";

/**
 * The platform's operators: the platform admin, or the owner (and staff with the right section)
 * of the platform's own (default) organization. Settings shared by every organization (allowed
 * websites, email delivery) are theirs alone.
 */
export const isPlatformOperator = (req) =>
  req.user?.role === "admin" ||
  (req.user?.role === "company" && String(req.user.tenantId || "") === String(getDefaultTenantId() || ""));

export const requirePlatformOperator = (message = "Only the platform's administrators can do this") => (req, res, next) =>
  isPlatformOperator(req) ? next() : next(new ApiError(403, message));
