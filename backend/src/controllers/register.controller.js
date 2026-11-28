/**
 * Sign-up from inside a product (e.g. the TallyConnect desktop agent):
 *   POST /api/external/register { name, mobile, email, productId, plan: "Free", ref? }
 * (ref: a partner's referral code, from their link: the sign-up is credited to that partner)
 * Creates the customer in the organization that owns the product, gives them an active license of
 * the free plan, and emails a link to choose their password. They then sign in to the product
 * with that email and password (POST /api/external/customer-login or /api/user/login).
 *
 * No API key is needed (a desktop app can't keep one secret): only free plans can be given this
 * way, and calls are rate limited per IP. An x-api-key, when sent, must belong to the product's
 * organization.
 */
import mongoose from "mongoose";
import User from "../models/user.model.js";
import License from "../models/license.model.js";
import LicenseType from "../models/licenseType.model.js";
import Transaction from "../models/transaction.model.js";
import { findProduct } from "./publicPricing.controller.js";
import { resolveApiKey } from "../middleware/auth.middleware.js";
import { runWithContext } from "../utils/requestContext.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { CUSTOMER_PROJECT, findCustomerByEmail, normalizeEmail } from "../utils/projectScope.js";
import { issueInvite, unusablePassword } from "../services/invite.service.js";
import { activateFreePlan } from "../services/freePlan.service.js";
import { recordAudit } from "../services/audit.service.js";
import { referralForPurchase } from "../services/referral.service.js";
import { ReferralEvent } from "../models/referral.model.js";
import logger from "../config/logger.config.js";

export const REGISTER_SUCCESS = "Registration successful! A link has been sent to your email to set your password.";

const fail = (res, status, code, message, extra = {}) => res.status(status).json({ success: false, code, message, ...extra });

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const registerFromApp = async (req, res) => {
  try {
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 30) : "";
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const mobileRaw = body.mobile == null ? "" : String(body.mobile).replace(/[\s()-]/g, "");
    const planName = typeof body.plan === "string" && body.plan.trim() ? body.plan.trim().slice(0, 60) : "Free";
    const productRef = typeof body.productId === "string" ? body.productId.trim() : "";

    if (name.length < 3) return fail(res, 400, "INVALID_NAME", "Please enter your name (at least 3 characters)");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return fail(res, 400, "INVALID_EMAIL", "Please enter a valid email address");
    if (mobileRaw && !/^\+?[0-9]{7,15}$/.test(mobileRaw)) return fail(res, 400, "INVALID_MOBILE", "Please enter a valid mobile number");
    if (!productRef) return fail(res, 400, "PRODUCT_REQUIRED", "productId is required");

    const product = await findProduct(productRef);
    if (!product) return fail(res, 404, "PRODUCT_NOT_FOUND", "Unknown product");
    const tenantId = String(product.tenantId);

    // An API key is optional, but a wrong one is refused rather than ignored
    const key = req.get("x-api-key");
    if (key) {
      const integration = await resolveApiKey(key);
      if (!integration) return fail(res, 403, "INVALID_API_KEY", "Invalid API key");
      if (!integration.legacy && (integration.tenantId !== tenantId || (integration.productId && integration.productId !== String(product._id)))) {
        return fail(res, 403, "WRONG_PRODUCT", "This API key is for a different product");
      }
    }

    await runWithContext({ tenantId, integration: true }, async () => {
      // The plan by name, which must be free: paid plans go through checkout
      const plans = await LicenseType.find({ productId: product._id, name: new RegExp(`^${escapeRegex(planName)}$`, "i") }).lean();
      if (!plans.length) return fail(res, 404, "PLAN_NOT_FOUND", `No "${planName}" plan for ${product.name}`);
      const plan = plans.find((p) => Number(p.price?.amount) === 0);
      if (!plan) return fail(res, 400, "PLAN_NOT_FREE", `The "${planName}" plan isn't free; buy it from the pricing page instead`);

      if (await findCustomerByEmail(User, { tenantId, email })) {
        return fail(res, 409, "USER_EXISTS", "User already exists");
      }

      const pool = await License.findOne({
        productId: product._id,
        licenseTypeId: plan._id,
        parentLicenseId: null,
        status: { $nin: ["revoked", "suspended", "expired"] },
        remainingUnits: { $gte: 1 },
      })
        .sort({ remainingUnits: -1 })
        .populate("licenseTypeId")
        .populate("productId");
      if (!pool) return fail(res, 409, "PLAN_UNAVAILABLE", "Registrations for this plan are paused. Please try again later or contact support.");

      let user;
      try {
        user = await User.create({
          name,
          email,
          mobile: mobileRaw || undefined,
          role: "customer",
          tenantId,
          projectKey: CUSTOMER_PROJECT,
          password: unusablePassword(),
          source: `${product.name} app`.slice(0, 100),
        });
      } catch (err) {
        if (err?.code === 11000) return fail(res, 409, "USER_EXISTS", "User already exists");
        throw err;
      }

      // A partner's referral code (from their link, passed on by the app) credits this sign-up
      if (body.ref) {
        await referralForPurchase({ user, isNewUser: true, code: String(body.ref), tenantId, productId: product._id }).catch(() => null);
      }

      let activation;
      try {
        activation = await activateFreePlan({ user, pool, billingCycle: "monthly" });
      } catch (err) {
        // Nothing half-made is left behind: the same details can be sent again
        await withoutTenantScope(async () => {
          await Transaction.deleteMany({ userId: user._id });
          await ReferralEvent.deleteMany({ customerId: user._id });
          await User.deleteOne({ _id: user._id });
        });
        if (err.statusCode) return fail(res, err.statusCode === 409 ? 409 : 400, "ACTIVATION_FAILED", err.message);
        throw err;
      }

      const invite = await issueInvite(user._id, { reason: "registration", req });

      recordAudit({
        action: "customer.registered",
        entityType: "user",
        entityId: user._id,
        after: { email, plan: plan.name, licenseId: activation.license._id },
        meta: { productId: String(product._id), source: "app", emailed: invite.emailed },
        tenantId,
        subjectUserIds: [user._id],
        entityLabel: email,
        req,
      }).catch(() => {});

      res.status(201).json({
        success: true,
        message: REGISTER_SUCCESS,
        emailSent: invite.emailed,
        user: { id: user._id, name: user.name, email: user.email, mobile: user.mobile || null },
        license: {
          id: activation.license._id,
          licenseKey: activation.license.licenseKey,
          plan: plan.name,
          status: activation.license.status,
          startDate: activation.license.startDate,
          endDate: activation.license.endDate,
        },
      });
    });
  } catch (err) {
    logger.error(`App registration failed: ${err.message}`, { requestId: req.id, stack: err.stack });
    if (!res.headersSent) fail(res, err instanceof mongoose.Error.ValidationError ? 400 : 500, "REGISTRATION_FAILED", err instanceof mongoose.Error.ValidationError ? err.message : "Registration failed. Please try again.");
  }
};
