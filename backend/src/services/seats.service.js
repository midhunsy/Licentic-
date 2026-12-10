/**
 * Extra users on a customer's license, priced for the part of the term that's left: the same
 * rule as the online seat purchase (controllers/purchase/seatUpgrade.controller.js), so a
 * customer pays the same whether they buy extra users online or a partner adds them from credit.
 */
import ApiError from "../utils/ApiError.js";
import { normalizeToMonthlyPrice } from "../utils/pricingCalculator.js";
import { getLicenseUserLimit, round2 } from "./pricing.service.js";

const DAY = 24 * 60 * 60 * 1000;
export const MAX_EXTRA_USERS = 100;

const read = (m, k) => (m instanceof Map ? m.get(k) : m?.[k]);

/** Pre-GST price of adding users to an active license until it ends. */
export const quoteExtraUsers = (license, additionalUsers, now = new Date()) => {
  const extra = Number(additionalUsers);
  if (!Number.isInteger(extra) || extra < 1) throw new ApiError(400, "Add at least one user");
  if (extra > MAX_EXTRA_USERS) throw new ApiError(400, `Add at most ${MAX_EXTRA_USERS} users at a time`);
  if (license.status !== "active") throw new ApiError(400, `This license is ${license.status}; users can only be added to an active license`);

  const plan = license.licenseTypeId;
  const unitPrice = Number(plan?.price?.amount) || 0;
  if (!(unitPrice > 0)) throw new ApiError(400, "This plan is free; there's nothing to charge for extra users");

  const start = new Date(license.startDate);
  const end = new Date(license.endDate);
  const totalDays = Math.ceil((end - start) / DAY);
  const remainingDays = Math.ceil((end - now) / DAY);
  if (remainingDays <= 0) throw new ApiError(400, "This license has ended. Renew it before adding users.");

  // a fixed-length plan's price is for its whole term (e.g. 365 days), not per month
  const monthly = plan.fixedDays ? (unitPrice / plan.fixedDays) * 30 : normalizeToMonthlyPrice(unitPrice, plan.price.priceUnit || "per_user_per_month");
  const perUser = ((monthly * (totalDays / 30)) / totalDays) * remainingDays;
  const subtotal = Math.max(round2(perUser * extra), 1);
  const currentLimit = getLicenseUserLimit(license, plan);
  return { additionalUsers: extra, currentLimit, newLimit: currentLimit + extra, remainingDays, subtotal };
};

/** Raises the license's user limit and records what was paid, inside the caller's transaction. */
export const applyExtraUsers = async (license, { newLimit, subtotal }, session) => {
  const base = read(license.baseAtPurchase, "user-limit") || read(license.baseAtPurchase, "users") || getLicenseUserLimit(license, license.licenseTypeId);
  const extras = Math.max(0, newLimit - base);
  if (!(license.maxLimits instanceof Map)) license.maxLimits = new Map(Object.entries(license.maxLimits || {}));
  license.maxLimits.set("user-limit", newLimit);
  license.maxLimits.set("users", newLimit);
  if (!(license.purchasedExtras instanceof Map)) license.purchasedExtras = new Map(Object.entries(license.purchasedExtras || {}));
  license.purchasedExtras.set("user-limit", extras);
  license.purchasedExtras.set("users", extras);
  license.hasPurchasedExtras = extras > 0;
  license.priceSnapshot = {
    subtotal: round2((license.priceSnapshot?.subtotal || 0) + subtotal),
    gst: license.priceSnapshot?.gst || 0,
    finalAmount: round2((license.priceSnapshot?.finalAmount || 0) + subtotal),
  };
  license.markModified("maxLimits");
  license.markModified("purchasedExtras");
  await license.save({ session });
  return license;
};
