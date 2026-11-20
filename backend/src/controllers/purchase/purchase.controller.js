// Plan purchases started by product apps and the active-license lookup
import ApiError from "../../utils/ApiError.js";
import sendResponse from "../../utils/ApiResponse.js";
import userModel from "../../models/user.model.js";
import Transaction from "../../models/transaction.model.js";
import crypto from "crypto";
import licenseModel from "../../models/license.model.js";
import catchAsync from "../../utils/catchAsync.js";
import logger from "../../config/logger.config.js";
import { buildLicenseFeaturesForUI } from "../../utils/licenseFeatureFormatter.js";
import { provisionGeoTrackAccount } from "../../services/geotrack.service.js";
import { generateLicenseKey } from "../../utils/generateLicenseKey.js";
import { CUSTOMER_PROJECT, findCustomerByEmail, normalizeEmail } from "../../utils/projectScope.js";
import { referralForPurchase } from "../../services/referral.service.js";
import { priceForCycle, withGst, round2, GST_RATE } from "../../services/pricing.service.js";
import { recordAudit } from "../../services/audit.service.js";
import { issueInvite, unusablePassword } from "../../services/invite.service.js";
import { signCheckoutPass } from "../../middleware/checkoutAccess.middleware.js";

// PURCHASE_PRICE_CHECK: "warn" (default) records a product site that charges a different price;
// "enforce" refuses the purchase; "off" skips the check
const priceCheckMode = () => (["enforce", "off"].includes(process.env.PURCHASE_PRICE_CHECK) ? process.env.PURCHASE_PRICE_CHECK : "warn");
const PRICE_TOLERANCE = 1; // rupees, for rounding on the product site

/**
 * The amounts a purchase is recorded with. Without an orderId, Licentic's own create-order prices
 * it later. With one, the product site made its own Razorpay order: its amount is compared with the
 * plan's real price, and the pre-GST value is always filled in so the GST invoice is right.
 */
const purchaseAmounts = (licenseType, billingCycle, { amount, orderId }) => {
  const quote = withGst(priceForCycle(licenseType, billingCycle).subtotal);
  const claimed = Number(amount);
  if (!orderId) return { amount: quote.total, subtotal: quote.subtotal, gstAmount: quote.gst, quote, matches: true };
  if (Number.isFinite(claimed) && Math.abs(claimed - quote.total) <= PRICE_TOLERANCE) {
    return { amount: claimed, subtotal: quote.subtotal, gstAmount: round2(claimed - quote.subtotal), quote, matches: true };
  }
  const paid = Number.isFinite(claimed) && claimed > 0 ? round2(claimed) : quote.total;
  const subtotal = round2(paid / (1 + GST_RATE));
  return { amount: paid, subtotal, gstAmount: round2(paid - subtotal), quote, matches: false, claimed: Number.isFinite(claimed) ? claimed : null };
};

export const getCustomerLicense = catchAsync(async (req, res, next) => {
  const { email } = req.params;
  const { productId } = req.query;

  // ✅ Resolve the correct project-scoped user (emails can repeat across products)
  const emailUsers = await userModel
    .find({ email: normalizeEmail(email) })
    .populate({
      path: "activeLicenseId",
      populate: {
        path: "productId licenseTypeId"
      },
      options: { sort: { createdAt: -1 } }
    });

  const user = productId
    ? emailUsers.find((u) =>
        (u.activeLicenseId || []).some(
          (l) => l.productId && l.productId._id.toString() === productId
        )
      ) || emailUsers[0]
    : emailUsers[0];

  if (!user) throw new ApiError(404, "User not found");

  // A token holder may only look up their own licenses
  const isPrivileged = req.integration || ["company", "admin"].includes(req.user?.role);
  if (req.user && !isPrivileged && !emailUsers.some((u) => String(u._id) === String(req.user.userid))) {
    throw new ApiError(403, "You can only view your own licenses");
  }

  const licenses = user.activeLicenseId || [];

  // ✅ ACTIVE LICENSE = ONLY LATEST ONE (FIRST IN ARRAY)
  const activeLicense = licenses.find(
    (license) =>
      license.productId &&
      license.productId._id.toString() === productId &&
      license.status === "active"
  );

  if (!activeLicense) {
    throw new ApiError(404, "License not found for this product");
  }

  const uiFeatures = buildLicenseFeaturesForUI(
    activeLicense.licenseTypeId
  );

  // ✅ EXTRACT CURRENT USER LIMIT (same logic as getUpgradeStatus)
  const readLimit = (mapOrObj) => {
    if (!mapOrObj) return null;
    const keys = ['user-limit', 'users', 'user'];
    
    // Mongoose Map (document not lean'd) - use .get()
    if (typeof mapOrObj.get === 'function') {
      for (const k of keys) {
        const v = mapOrObj.get(k);
        if (v != null) return Number(v);
      }
      return null;
    }
    
    // Plain object
    for (const k of keys) {
      if (mapOrObj[k] != null) return Number(mapOrObj[k]);
    }
    return null;
  };

  // Get current user limit from maxLimits or fall back to licenseType features
  const currentUserLimit =
    readLimit(activeLicense.maxLimits) ||
    readLimit(
      activeLicense.licenseTypeId?.features instanceof Map
        ? Object.fromEntries(activeLicense.licenseTypeId.features)
        : activeLicense.licenseTypeId?.features
    ) ||
    1;

  // ✅ FETCH THE MOST RECENT TRANSACTION FOR THIS LICENSE
  const transaction = await Transaction.findOne({
    $or: [
      { licenseId: activeLicense._id, status: { $in: ["SUCCESS", "PAYMENT_VERIFIED"] } },
      { createdLicenseId: activeLicense._id, status: { $in: ["SUCCESS", "PAYMENT_VERIFIED"] } }
    ]
  }).sort({ createdAt: -1 }).select('_id orderId amount createdAt transactionType');

const daysRemaining = Math.ceil(
  (new Date(activeLicense.endDate) - new Date()) / (1000 * 60 * 60 * 24)
);

const expiryInfo = {
  daysRemaining,
  endDate: activeLicense.endDate,
  urgency: daysRemaining <= 0 ? "expired"
         : daysRemaining <= 7 ? "critical"
         : daysRemaining <= 15 ? "warning"
         : daysRemaining <= 30 ? "upcoming"
         : "safe",
  isExpired: daysRemaining <= 0,
  message: daysRemaining <= 0
    ? "License has expired"
    : `License expires in ${daysRemaining} day${daysRemaining === 1 ? "" : "s"}`,
};

sendResponse(res, 200, "Customer license fetched", {
  activeLicense,
  features: uiFeatures,
  currentUserLimit,
  expiryInfo,          // ← added
  transactionId: transaction?._id || null,
  transaction: transaction || null,
});
});

export const purchaseLicense = catchAsync(async (req, res, next) => {
  const { name, email, licenseId, billingCycle, orderId, amount, currency, password } = req.body;

  console.log("📋 Purchase Request:", { email, licenseId, billingCycle });

  if (!name || !email || !licenseId || !billingCycle) {
    throw new ApiError(400, "Missing required fields");
  }

  // ✅ FIX 1: Accept all billing cycles
  if (!["monthly", "quarterly", "half-yearly", "yearly"].includes(billingCycle)) {
    throw new ApiError(400, "Invalid billingCycle. Must be: monthly, quarterly, half-yearly, or yearly");
  }

  const parentLicense = await licenseModel
    .findById(licenseId)
    .populate("licenseTypeId")
    .populate("productId");

  if (!parentLicense) {
    throw new ApiError(404, "Invalid licenseId");
  }

  const isFreePlan = parentLicense.licenseTypeId.price.amount === 0;

  // The buyer's account lives in the organization that sells this plan: one account per email,
  // whichever products they buy
  const tenantId = parentLicense.tenantId;

  let user = await findCustomerByEmail(userModel, { tenantId, email });
  const isNewUser = !user;

  if (user?.isDeleted) {
    throw new ApiError(403, "This account has been deactivated. Please contact support.");
  }
  if (user) {
    // Acting on an existing account needs proof: the integration key or that customer's own token
    const isSelf = req.user && String(req.user.userid) === String(user._id);
    if (!req.integration && !isSelf) {
      throw new ApiError(401, "An account already exists for this email. Please log in to continue.");
    }
  } else {
    if (password !== undefined && (typeof password !== "string" || password.length < 8)) {
      throw new ApiError(400, "Password should have a minimum length of 8");
    }
    user = await userModel.create({
      name,
      email: normalizeEmail(email),
      role: "customer",
      tenantId,
      projectKey: CUSTOMER_PROJECT,
      password: password || unusablePassword(),
    });
    // Bought without choosing a password: an invitation lets them into the customer portal
    if (!password) await issueInvite(user._id, { reason: "purchase" });
  }

  // A partner's referral link (?ref=<code>, passed on by the checkout page, pricing widget or the
  // product's backend) credits this customer to that partner
  const referral = await referralForPurchase({
    user,
    isNewUser,
    code: req.body.ref,
    tenantId,
    productId: parentLicense.productId?._id || parentLicense.productId,
  });

  // BLOCK duplicate purchase if active license exists
  const existingActiveLicense = await licenseModel.findOne({
    ownerUserId: user._id,
    productId: parentLicense.productId,
    licenseTypeId: parentLicense.licenseTypeId._id,
    status: "active",
    endDate: { $gt: new Date() }
  });

  if (existingActiveLicense) {
    throw new ApiError(
      400,
      `You already have an active ${parentLicense.licenseTypeId.name} license valid until ${existingActiveLicense.endDate.toDateString()}`
    );
  }

  // ==========================================
  // FREE PLAN ACTIVATION
  // ==========================================
  if (isFreePlan) {
    const existingFreeLicense = await licenseModel.findOne({
      ownerUserId: user._id,
      licenseTypeId: parentLicense.licenseTypeId._id,
    });

    if (existingFreeLicense) {
      throw new ApiError(
        400,
        "Free plan can only be activated once per account."
      );
    }
    
    const licenseType = parentLicense.licenseTypeId;

    // ✅ Always build maxLimits from licenseType.features (correct slugs)
    const rawFeatures = licenseType.features instanceof Map
      ? Object.fromEntries(licenseType.features)
      : licenseType.features || {};

    const metrics = {};
    Object.entries(rawFeatures).forEach(([slug, value]) => {
      if (typeof value === "number") {
        metrics[slug] = value;
      }
    });

    // A free plan never replaces a plan the customer already has for this product
    const otherActive = await licenseModel.exists({
      ownerUserId: user._id,
      productId: parentLicense.productId,
      status: "active",
    });
    if (otherActive) {
      throw new ApiError(400, "You already have an active plan for this product.");
    }

    // Reserve one unit from the pool atomically, so free activations can't exceed it
    const reserved = await licenseModel.findOneAndUpdate(
      { _id: parentLicense._id, remainingUnits: { $gte: 1 } },
      { $inc: { allocatedUnits: 1, remainingUnits: -1 } }
    );
    if (!reserved) {
      throw new ApiError(409, "No licenses are currently available for this plan.");
    }

    // ✅ FIX 2: Use actual billingCycle from request
    const freeTransaction = await Transaction.create({
      userId: user._id,
      licenseId: parentLicense._id,
      licenseTypeId: licenseType._id,
      billingCycle: billingCycle, // ✅ USE REQUEST VALUE
      orderId: `FREE-${Date.now()}`,
      amount: 0,
      currency: "INR",
      status: "SUCCESS",
    });

    // ✅ FIX 3: Map billing cycle to billing period
    const billingPeriodMap = {
      monthly: "monthly",
      quarterly: "quarterly",
      yearly: "yearly",
      "half-yearly": "half-yearly",
    };

    const billingPeriod = billingPeriodMap[billingCycle] || "monthly";
    console.log("📅 Free Plan - Billing Period:", billingPeriod);

    // ✅ FIX 4: Get correct validity days
    let validityDays;
    try {
      validityDays = licenseType.getValidityDays(billingPeriod);
      console.log("✅ Using validityConfig:", validityDays, "days");
    } catch (err) {
      console.warn("⚠️ getValidityDays failed, using fallback");
      const fallbackMap = {
        monthly: 30,
        quarterly: 90,
        "half-yearly": 180,
        yearly: 365,
      };
      validityDays = fallbackMap[billingPeriod] || 30;
    }

    // ✅ Calculate end date based on validity days
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + validityDays);

    console.log("📅 Free Plan License Dates:", {
      startDate: startDate.toDateString(),
      endDate: endDate.toDateString(),
      validityDays,
      billingCycle
    });

    // ✅ FIX 5: Create license with correct dates and cycle
    const activatedLicense = await licenseModel.create({
      ownerUserId: user._id,
      productId: parentLicense.productId,
      licenseTypeId: licenseType._id,
      parentLicenseId: parentLicense._id,
      licenseKey: generateLicenseKey(), 
      totalUnits: 1,
      remainingUnits: 1,
      maxLimits: metrics,
      status: "active",
      startDate: startDate,
      endDate: endDate,
      isDirectPurchase: true,
      billingPeriod: billingPeriod,
      validityDays: validityDays,
      usageCycle: {
        period: billingCycle,
        cycleStart: startDate,
      },
       usage: (() => {
        const usageMap = {};
        
        // metrics is already a plain object with correct slugs from Fix 1
        for (const [key] of Object.entries(metrics)) {
          if (key === 'users' || key === 'user-limit' || key === 'user') {
            usageMap[key] = 1; // Buyer counts as first user
          } else {
            usageMap[key] = 0; // All other features start at 0
          }
        }
        return usageMap;
      })()
    });

    // ✅ LINK TRANSACTION TO CREATED LICENSE (FREE PLAN FIX)
    freeTransaction.createdLicenseId = activatedLicense._id;
    freeTransaction.licenseActivated = true;
    await freeTransaction.save();

    // ✅ Update user
    await userModel.updateOne(
      { _id: user._id },
      {
        $set: { activeLicenseId: [activatedLicense._id] },
        $addToSet: { ownedLicenseId: activatedLicense._id }
      }
    );

    // ✅ ADD GEOTRACK PROVISIONING FOR FREE PLAN
    setImmediate(async () => {
      try {
        await provisionGeoTrackAccount({
          licenseId: activatedLicense._id.toString(),
          userId: user._id.toString(),
          transactionId: freeTransaction._id.toString(),
          parentLicenseId: parentLicense._id.toString(),
          isUpgrade: false
        });
      } catch (err) {
        console.error("❌ GeoTrack provisioning failed for free plan:", err.message);
        // Log but don't block the response
      }
    });

    console.log("✅ FREE PLAN ACTIVATED:", {
      licenseId: activatedLicense._id,
      billingCycle,
      validityDays,
      expiryDate: endDate.toDateString()
    });

      return res.status(201).json({
      success: true,
      message: "Free plan activated successfully",
      data: {
        licenseId: activatedLicense._id,
        transactionId: freeTransaction._id,
        userId: user._id,
        billingCycle: billingCycle,
        validityDays: validityDays,
        expiryDate: endDate.toDateString()
      }
    });
  }

  // ==========================================
  // PAID PLAN - CREATE PENDING TRANSACTION
  // ==========================================
  logger.info("Creating PENDING transaction for paid plan");

  // ✅ CHECK FOR EXISTING PENDING TRANSACTION
  const existingPendingTransaction = await Transaction.findOne({
    userId: user._id,
    licenseId: parentLicense._id,
    licenseTypeId: parentLicense.licenseTypeId._id,
    billingCycle: billingCycle,
    status: { $in: ["PENDING", "PAYMENT_VERIFIED"] },
  });

  if (existingPendingTransaction) {
    logger.info("Found existing pending transaction for same plan", {
      transactionId: existingPendingTransaction._id,
      billingCycle
    });
    
    return res.status(200).json({
      success: true,
      message: "Resuming existing purchase transaction",
      existingTransaction: true,
      data: {
        userId: user._id,
        transactionId: existingPendingTransaction._id,
        licenseType: parentLicense.licenseTypeId.name,
        email: user.email,
        orderId: existingPendingTransaction.orderId,
        checkoutPass: signCheckoutPass(user._id, parentLicense._id),
        billingCycle: existingPendingTransaction.billingCycle
      }
    });
  }

  const priced = purchaseAmounts(parentLicense.licenseTypeId, billingCycle, { amount, orderId });
  if (!priced.matches) {
    const expected = `₹${priced.quote.total.toLocaleString("en-IN")} (₹${priced.quote.subtotal.toLocaleString("en-IN")} + 18% GST)`;
    if (priceCheckMode() === "enforce") {
      throw new ApiError(400, `The amount ${priced.claimed ?? "(none)"} doesn't match the ${billingCycle} price of ${parentLicense.licenseTypeId.name}: ${expected}. Take prices from GET /api/public/pricing/<product code>.`);
    }
    if (priceCheckMode() === "warn") {
      logger.warn("Product site charged a different price than the plan", { licenseId: parentLicense._id, billingCycle, claimed: priced.claimed, expected: priced.quote.total, orderId });
      await recordAudit({
        action: "purchase.price_mismatch",
        entityType: "license",
        entityId: parentLicense._id,
        tenantId,
        entityLabel: `${parentLicense.productId?.name || "Product"} · ${parentLicense.licenseTypeId.name}`,
        meta: { billingCycle, charged: priced.claimed, expected: priced.quote.total, orderId, email: user.email },
        subjectUserIds: [user._id],
      });
    }
  }

  const transaction = await Transaction.create({
    userId: user._id,
    licenseId: parentLicense._id,
    licenseTypeId: parentLicense.licenseTypeId._id,
    billingCycle,
    orderId,
    amount: priced.amount,
    subtotal: priced.subtotal,
    gstAmount: priced.gstAmount,
    currency: currency || "INR",
    status: "PENDING",
    ...(referral ? { referral } : {}),
    ...(priced.matches ? {} : { notes: { priceCheck: { expected: priced.quote.total, charged: priced.claimed } } }),
  });

  console.log("✅ PENDING TRANSACTION CREATED:", {
    transactionId: transaction._id,
    billingCycle: transaction.billingCycle,
    userId: user._id
  });

  return res.status(201).json({
    success: true,
    message: "Customer & transaction stored. Waiting for payment webhook.",
    data: {
      userId: user._id,
      transactionId: transaction._id,
      licenseType: parentLicense.licenseTypeId.name,
      email: user.email,
      orderId: transaction.orderId,
      // Lets Licentic's checkout page start the payment for this purchase (see checkoutAccess)
      checkoutPass: signCheckoutPass(user._id, parentLicense._id),
      billingCycle: transaction.billingCycle
    }
  });
});

