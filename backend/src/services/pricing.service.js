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

// Most users one checkout may buy (a sanity cap; larger deals go through a partner or allocation)
export const MAX_PURCHASE_USERS = 1000;

/**
 * How many users a purchase is for. Defaults to the plan's own user count; a buyer may choose more
 * (the price scales per user) but never fewer than the plan includes. Free plans: always the plan's.
 */
export const resolvePurchaseUsers = (licenseType, requested) => {
  const planUsers = getPlanUserLimit(licenseType);
  if ((Number(licenseType?.price?.amount) || 0) === 0) return planUsers;
  if (requested === undefined || requested === null || requested === "") return planUsers;
  const n = Number(requested);
  if (!Number.isInteger(n)) throw new ApiError(400, "users must be a whole number");
  if (n < planUsers) throw new ApiError(400, `This plan is for at least ${planUsers} user${planUsers === 1 ? "" : "s"}`);
  if (n > MAX_PURCHASE_USERS) throw new ApiError(400, `At most ${MAX_PURCHASE_USERS} users per purchase. Contact the seller for more.`);
  return n;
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
  // A fixed-length plan has one price for its whole term (its only cycle is "monthly"): whatever cycle is asked for,
  // it is charged once, never months x price (a "yearly" order used to charge 12 terms)
  if (licenseType?.fixedDays) billingCycle = "monthly";

  const unitPrice = Number(licenseType?.price?.amount) || 0;
  const perDay = licenseType?.price?.priceUnit === "per_user_per_day";
  const base = perDay
    ? unitPrice * CYCLE_DAYS[billingCycle] * userCount
    : unitPrice * CYCLE_MONTHS[billingCycle] * userCount;

  const discountPct = Number(licenseType?.discountConfig?.[billingCycle]) || 0;
  const subtotal = round2(base * (1 - discountPct / 100));

  return { base: round2(base), discountPct, discountAmount: round2(base - subtotal), subtotal, userCount };
};

/** Add-on units this license has beyond what its plan includes (each is charged at renewal) */
export const addOnExtras = (license, addOn) => {
  const live = Number(readMap(license?.maxLimits, addOn.slug));
  const bought = Number(readMap(license?.purchasedExtras, addOn.slug));
  if (Number.isFinite(bought) && bought > 0) return bought;
  return Number.isFinite(live) ? Math.max(0, live - (Number(addOn.included) || 0)) : 0;
};

/** Pre-tax price of a license's add-ons for one cycle (fixed-length plans: once per term) */
export const addOnsSubtotal = (license, billingCycle) => {
  const plan = license?.licenseTypeId;
  const cycle = plan?.fixedDays ? "monthly" : billingCycle;
  const months = plan?.fixedDays ? 1 : CYCLE_MONTHS[cycle] || 1;
  const discountPct = plan?.fixedDays ? 0 : Number(plan?.discountConfig?.[cycle]) || 0;
  let sum = 0;
  for (const a of plan?.addOns || []) sum += (Number(a.price) || 0) * months * addOnExtras(license, a);
  return round2(sum * (1 - discountPct / 100));
};

/** Renewal quote of a license for every cycle: its seats plus the add-ons it has */
export const quoteLicenseCycles = (license) =>
  Object.fromEntries(
    BILLING_CYCLES.map((cycle) => {
      const price = priceForCycle(license.licenseTypeId, cycle, getLicenseUserLimit(license, license.licenseTypeId));
      return [cycle, { ...withGst(round2(price.subtotal + addOnsSubtotal(license, cycle))), discountPct: price.discountPct }];
    })
  );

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
