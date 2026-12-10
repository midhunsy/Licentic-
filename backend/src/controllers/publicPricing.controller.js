/**
 * Public pricing for product websites (no key: prices are public, and a secret API key
 * must never be put in a web page).
 *
 *   GET /api/public/pricing/:code     plans, prices per billing cycle (with GST), features
 *   GET /api/public/pricing-widget.js drop-in script that draws that pricing on any website
 *   GET /api/public/checkout/:licenseId one plan for Licentic's hosted checkout page (/buy/:licenseId)
 *
 * :code is the product's code from the Products page (e.g. GEOTRACK_X3QS) or its id.
 * Prices are computed exactly as checkout computes them (services/pricing.service.js), so a
 * change to a plan in the dashboard shows on every website within a minute.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import Product from "../models/product.model.js";
import LicenseType from "../models/licenseType.model.js";
import License from "../models/license.model.js";
import Organization from "../models/organization.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import { BILLING_CYCLES, GST_RATE, MAX_PURCHASE_USERS, getPlanUserLimit, priceForCycle, withGst, round2 } from "../services/pricing.service.js";
import { getFeatureRegistryDoc } from "../services/featureRegistryStore.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";

const MONTHS = { monthly: 1, quarterly: 3, "half-yearly": 6, yearly: 12 };
const CACHE_SECONDS = 60;

// Any website may read public pricing (no cookies, no credentials)
export const publicCors = (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  // The dashboard's own pages (checkout, referral links) may carry a signed-in person's token;
  // it is ignored here but must not make the browser refuse the request. No cookies are allowed.
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Request-Id, X-Api-Key");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
};

const asObject = (map) => (map instanceof Map ? Object.fromEntries(map) : map || {});

// "10 users", "1024 MB storage per user", or the feature's own wording; booleans only when on
const describeFeatures = (plan, registry) => {
  const values = asObject(plan.features);
  const meta = new Map((registry?.features || []).map((f) => [f.featureSlug, f]));
  const out = [];
  for (const [key, value] of Object.entries(values)) {
    if (key === "user-limit") continue; // shown as the plan's "N users included"
    const f = meta.get(key);
    const type = f?.featureType || (typeof value === "number" ? "limit" : "boolean");
    if (type === "boolean" && !value) continue;
    if (type === "limit" && !(Number(value) > 0)) continue;
    const name = f?.displayName || key.replace(/-/g, " ");
    let label = name;
    if (type === "limit") {
      const n = Number(value).toLocaleString("en-IN");
      const unit = f?.unit || "";
      // "{value} devices" reads better than "Devices: 3 devices"
      const sameWord = unit && name.toLowerCase().includes(unit.toLowerCase().replace(/s$/, ""));
      label = f?.uiTemplate
        ? f.uiTemplate.replace("{value}", n)
        : sameWord ? `${n} ${unit}` : `${name}: ${n}${unit ? ` ${unit}` : ""}`;
    }
    out.push({ key, label, type, value });
  }
  return out;
};

// Licentic's own checkout page for a pool (FRONTEND_URL is the dashboard's address)
const checkoutUrlFor = (pool) => {
  const base = String(process.env.FRONTEND_URL || "").replace(/\/+$/, "");
  return base && pool ? `${base}/buy/${pool._id}` : null;
};

// One plan as websites and the checkout page see it: price per cycle (with GST) and features
const presentPlan = (plan, pool, registry) => {
  const users = getPlanUserLimit(plan);
  const cycles = {};
  for (const cycle of BILLING_CYCLES) {
    const price = priceForCycle(plan, cycle, users);
    const taxed = withGst(price.subtotal);
    cycles[cycle] = {
      months: MONTHS[cycle],
      discountPct: price.discountPct,
      beforeDiscount: price.base,
      subtotal: taxed.subtotal,
      gst: taxed.gst,
      total: taxed.total,
      perMonth: round2(taxed.subtotal / MONTHS[cycle]),
    };
  }
  const available = !!pool && pool.remainingUnits > 0;
  const free = (plan.price?.amount ?? 0) === 0;
  const priceUnit = plan.price?.priceUnit || "per_user_per_month";
  // How the product names its users (e.g. "WhatsApp numbers"), from its feature registry
  const userFeature = (registry?.features || []).find((f) => ["user-limit", "users", "user"].includes(f.featureSlug));
  return {
    id: plan._id,
    name: plan.name,
    unitPrice: plan.price?.amount ?? 0,
    priceUnit: plan.price?.priceUnit || "per_user_per_month",
    users,
    usersLabel: userFeature?.displayName || "Users",
    usersUnit: userFeature?.unit || "users",
    // Per-user plans let the buyer choose how many users (at least `users`) at checkout
    quantity: !free && priceUnit.startsWith("per_user") ? { min: users, max: MAX_PURCHASE_USERS } : null,
    free,
    // A fixed-length plan (e.g. a 7-day trial) is sold once, as "monthly", for exactly these days
    fixedDays: plan.fixedDays || null,
    // extras bought on top of the plan (price per unit for the term, or per month)
    addOns: (plan.addOns || []).map((a) => ({ slug: a.slug, label: a.label || a.slug, price: a.price, included: a.included || 0 })),
    cycles,
    features: describeFeatures(plan, registry),
    available,
    licenseId: pool?._id || null, // what a product backend passes to POST /api/lms/purchase-license
    checkoutUrl: available ? checkoutUrlFor(pool) : null, // Licentic's hosted checkout for this plan
    updatedAt: plan.updatedAt,
  };
};

export const findProduct = (code) => {
  const raw = String(code || "").trim();
  if (!raw || raw.length > 60) return null;
  const or = [{ productId: raw.toUpperCase() }];
  if (mongoose.isValidObjectId(raw)) or.push({ _id: raw });
  return withoutTenantScope(() => Product.findOne({ $or: or }).select("name description category productId tenantId").lean());
};

export const getPublicPricing = catchAsync(async (req, res) => {
  const product = await findProduct(req.params.code);
  if (!product) throw new ApiError(404, "No product with this code");

  const [plans, pools, registry] = await Promise.all([
    withoutTenantScope(() => LicenseType.find({ productId: product._id }).lean()),
    withoutTenantScope(() =>
      License.find({ productId: product._id, parentLicenseId: null, status: { $nin: ["revoked", "suspended", "expired"] } })
        .select("licenseTypeId remainingUnits")
        .lean()
    ),
    getFeatureRegistryDoc(product._id),
  ]);

  // The pool a purchase would draw from: the one with the most units left
  const poolFor = new Map();
  for (const pool of pools) {
    const key = String(pool.licenseTypeId);
    if (!poolFor.has(key) || pool.remainingUnits > poolFor.get(key).remainingUnits) poolFor.set(key, pool);
  }

  const rows = plans
    .map((plan) => presentPlan(plan, poolFor.get(String(plan._id)), registry))
    // Cheapest first
    .sort((a, b) => a.cycles.monthly.subtotal - b.cycles.monthly.subtotal || a.name.localeCompare(b.name));

  res.setHeader("Cache-Control", `public, max-age=${CACHE_SECONDS}`);
  res.status(200).json({
    success: true,
    product: { code: product.productId, name: product.name, description: product.description || null, category: product.category || null },
    currency: "INR",
    gstRate: Math.round(GST_RATE * 100),
    cycles: BILLING_CYCLES,
    plans: rows,
    updatedAt: rows.reduce((max, p) => (p.updatedAt && new Date(p.updatedAt) > max ? new Date(p.updatedAt) : max), new Date(0)),
  });
});

/**
 * GET /api/public/checkout/:licenseId — what Licentic's hosted checkout page shows: the plan,
 * its prices for every cycle and who sells it. Only an organization's own pools with units left.
 */
export const getCheckoutPlan = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.licenseId)) throw new ApiError(404, "This plan isn't available");
  const pool = await withoutTenantScope(() =>
    License.findOne({ _id: req.params.licenseId, parentLicenseId: null, status: { $nin: ["revoked", "suspended", "expired"] } })
      .select("licenseTypeId productId remainingUnits tenantId")
      .lean()
  );
  if (!pool) throw new ApiError(404, "This plan isn't available");
  const [plan, product, registry, org] = await Promise.all([
    withoutTenantScope(() => LicenseType.findById(pool.licenseTypeId).lean()),
    withoutTenantScope(() => Product.findById(pool.productId).select("name description category productId").lean()),
    getFeatureRegistryDoc(pool.productId),
    withoutTenantScope(() => Organization.findById(pool.tenantId).select("name legalName").lean()),
  ]);
  if (!plan || !product) throw new ApiError(404, "This plan isn't available");

  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    success: true,
    seller: org?.legalName || org?.name || null,
    product: { code: product.productId, name: product.name, description: product.description || null, category: product.category || null },
    currency: "INR",
    gstRate: Math.round(GST_RATE * 100),
    cycles: plan.fixedDays ? ["monthly"] : BILLING_CYCLES,
    plan: presentPlan(plan, pool, registry),
  });
});

// The widget script, read once at startup
const WIDGET = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "pricing-widget.js"), "utf8");

export const getPricingWidget = (req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).send(WIDGET);
};
