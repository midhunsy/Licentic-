/**
 * Activates a free plan for a customer from a pool: one unit taken atomically, a ₹0 transaction,
 * an active license with the plan's limits. Used by purchases of a free plan and by product-app
 * registration (POST /api/external/register).
 */
import licenseModel from "../models/license.model.js";
import userModel from "../models/user.model.js";
import Transaction from "../models/transaction.model.js";
import ApiError from "../utils/ApiError.js";
import { generateLicenseKey } from "../utils/generateLicenseKey.js";
import { provisionGeoTrackAccount } from "./geotrack.service.js";

const BILLING = ["monthly", "quarterly", "half-yearly", "yearly"];
const FALLBACK_DAYS = { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 };

/**
 * @param user     the customer (document or lean object with _id)
 * @param pool     the root license to draw from, with licenseTypeId and productId populated
 * @returns        { license, transaction, validityDays, endDate }
 */
export const activateFreePlan = async ({ user, pool, billingCycle = "monthly" }) => {
  const licenseType = pool.licenseTypeId;
  const productId = pool.productId?._id || pool.productId;
  const billingPeriod = BILLING.includes(billingCycle) ? billingCycle : "monthly";

  if (await licenseModel.exists({ ownerUserId: user._id, licenseTypeId: licenseType._id })) {
    throw new ApiError(400, "Free plan can only be activated once per account.");
  }
  // A free plan never replaces a plan the customer already has for this product
  if (await licenseModel.exists({ ownerUserId: user._id, productId, status: "active" })) {
    throw new ApiError(400, "You already have an active plan for this product.");
  }

  // The plan's numeric features are the license's limits
  const rawFeatures = licenseType.features instanceof Map ? Object.fromEntries(licenseType.features) : licenseType.features || {};
  const metrics = {};
  for (const [slug, value] of Object.entries(rawFeatures)) if (typeof value === "number") metrics[slug] = value;

  // Reserve one unit from the pool atomically, so free activations can't exceed it
  const reserved = await licenseModel.findOneAndUpdate(
    { _id: pool._id, remainingUnits: { $gte: 1 } },
    { $inc: { allocatedUnits: 1, remainingUnits: -1 } }
  );
  if (!reserved) throw new ApiError(409, "No licenses are currently available for this plan.");

  const transaction = await Transaction.create({
    userId: user._id,
    licenseId: pool._id,
    licenseTypeId: licenseType._id,
    billingCycle: billingPeriod,
    orderId: `FREE-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    amount: 0,
    currency: "INR",
    status: "SUCCESS",
  });

  let validityDays;
  try {
    validityDays = licenseType.getValidityDays(billingPeriod);
  } catch {
    validityDays = FALLBACK_DAYS[billingPeriod] || 30;
  }
  const startDate = new Date();
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + validityDays);

  const usage = {};
  for (const key of Object.keys(metrics)) usage[key] = ["users", "user-limit", "user"].includes(key) ? 1 : 0; // the buyer is the first user

  const license = await licenseModel.create({
    ownerUserId: user._id,
    productId,
    licenseTypeId: licenseType._id,
    parentLicenseId: pool._id,
    licenseKey: generateLicenseKey(),
    totalUnits: 1,
    remainingUnits: 1,
    maxLimits: metrics,
    status: "active",
    startDate,
    endDate,
    isDirectPurchase: true,
    billingPeriod,
    validityDays,
    usageCycle: { period: billingPeriod, cycleStart: startDate },
    usage,
  });

  transaction.createdLicenseId = license._id;
  transaction.licenseActivated = true;
  await transaction.save();
  await userModel.updateOne({ _id: user._id }, { $set: { activeLicenseId: [license._id] }, $addToSet: { ownedLicenseId: license._id } });

  // GeoTrack accounts are set up in the background; a failure never blocks the activation
  setImmediate(() => {
    provisionGeoTrackAccount({
      licenseId: license._id.toString(),
      userId: user._id.toString(),
      transactionId: transaction._id.toString(),
      parentLicenseId: pool._id.toString(),
      isUpgrade: false,
    }).catch((err) => console.error("❌ GeoTrack provisioning failed for free plan:", err.message));
  });

  return { license, transaction, validityDays, endDate };
};
