/**
 * Who may start a payment for a customer (POST /api/payment/create-order):
 *   - a product app with its API key
 *   - the customer themselves, or the organization, signed in
 *   - Licentic's checkout page, with the short-lived checkout pass the purchase step gave it
 * Anything else is refused, except while PRODUCT_AUTH_MODE=warn (product rollout), when it is logged.
 * The ids must be plain ids whatever the caller: a crafted value can never pick someone else's order.
 */
import jwt from "jsonwebtoken";
import { config } from "../config/env.config.js";
import ApiError from "../utils/ApiError.js";
import logger from "../config/logger.config.js";

const PASS_TTL = "2h";
const isId = (v) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);

export const signCheckoutPass = (userId, licenseId) =>
  jwt.sign({ typ: "checkout", uid: String(userId), lid: String(licenseId) }, config.jwtSecret, { expiresIn: PASS_TTL });

export const checkoutAccess = (req, res, next) => {
  const { userId, licenseId, billingCycle } = req.body || {};
  if (!isId(userId) || !isId(licenseId) || typeof billingCycle !== "string") {
    return next(new ApiError(400, "userId, licenseId and billingCycle are required"));
  }

  if (req.integration) return next();
  if (req.user) {
    if (String(req.user.userid) === userId || ["company", "admin"].includes(req.user.role)) return next();
    return next(new ApiError(403, "You can only start your own purchase"));
  }

  const pass = req.body.checkoutPass || req.get("x-checkout-pass");
  if (pass) {
    try {
      const claims = jwt.verify(String(pass), config.jwtSecret);
      if (claims.typ === "checkout" && claims.uid === userId && claims.lid === licenseId) return next();
    } catch {
      // expired or not ours: same answer as a mismatch
    }
    return next(new ApiError(401, "This checkout has expired. Please start again."));
  }

  if (process.env.PRODUCT_AUTH_MODE === "warn") {
    logger.warn("create-order without key, sign-in or checkout pass allowed (warn mode)", { path: req.originalUrl });
    return next();
  }
  return next(new ApiError(401, "Use the product API key, sign in, or start again from the checkout page"));
};
