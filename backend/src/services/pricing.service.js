/**
 * Single source of truth for plan pricing. Checkout, webhooks, renewals and the
 * renewal status page all price through here so a quote always equals the charge.
 */
import ApiError from "../utils/ApiError.js";

export const BILLING_CYCLES = ["monthly", "quarterly", "half-yearly", "yearly"];
export const GST_RATE = 0.18;

const CYCLE_DAYS = { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 };
const CYCLE_MONTHS = { monthly: 1, quarterly: 3, "half-yearly": 6, yearly: 12 };
const USER_SLUGS = ["user-limit", "users", "user"];

export const round2 = (n) => Math.round(n * 100) / 100;
export const toPaise = (rupees) => Math.round(rupees * 100);

const readMap = (mapOrObj, key) =>
  mapOrObj instanceof Map ? mapOrObj.get(key) : mapOrObj?.[key];

export const assertBillingCycle = (cycle) => {
  if (!BILLING_CYCLES.includes(cycle)) {
    throw new ApiError(400, `Invalid billing cycle. Must be one of: ${BILLING_CYCLES.join(", ")}`);
  }
};

// Users included in the plan itself
export const getPlanUserLimit = (licenseType) => {
  for (const slug of USER_SLUGS) {
    const value = readMap(licenseType?.features, slug);
    if (typeof value === "number" && value > 0) return value;
  }
  return 1;
};

// Users the license currently pays for (plan base plus purchased extra seats)
export const getLicenseUserLimit = (license, licenseType = license?.licenseTypeId) => {
  for (const slug of USER_SLUGS) {
    const value = readMap(license?.maxLimits, slug);
    if (typeof value === "number" && value > 0) return value;
  }
  return getPlanUserLimit(licenseType);
};

/**
 * Pre-tax price of a plan for one billing cycle and a number of users,
 * after the license type's cycle discount.
 */
export const priceForCycle = (licenseType, billingCycle, userCount = getPlanUserLimit(licenseType)) => {
  assertBillingCycle(billingCycle);

  const unitPrice = Number(licenseType?.price?.amount) || 0;
  const perDay = licenseType?.price?.priceUnit === "per_user_per_day";
  const base = perDay
    ? unitPrice * CYCLE_DAYS[billingCycle] * userCount
    : unitPrice * CYCLE_MONTHS[billingCycle] * userCount;

  const discountPct = Number(licenseType?.discountConfig?.[billingCycle]) || 0;
  const subtotal = round2(base * (1 - discountPct / 100));

  return { base: round2(base), discountPct, discountAmount: round2(base - subtotal), subtotal, userCount };
};

export const withGst = (subtotal) => {
  const gst = round2(subtotal * GST_RATE);
  return { subtotal: round2(subtotal), gst, total: round2(subtotal + gst) };
};

// End of one billing cycle starting at `date` (calendar months, like the usage cycle)
export const addBillingCycle = (date, cycle) => {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth() + (CYCLE_MONTHS[cycle] || 1), d.getDate());
};

// Full quote for every cycle, e.g. for a renewal page
export const quoteAllCycles = (licenseType, userCount) =>
  Object.fromEntries(
    BILLING_CYCLES.map((cycle) => {
      const price = priceForCycle(licenseType, cycle, userCount);
      return [cycle, { ...withGst(price.subtotal), discountPct: price.discountPct }];
    })
  );
