/**
 * Public pricing for product websites (no key: prices are public, and a secret API key
 * must never be put in a web page).
 *
 *   GET /api/public/pricing/:code     plans, prices per billing cycle (with GST), features
 *   GET /api/public/pricing-widget.js drop-in script that draws that pricing on any website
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
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import { BILLING_CYCLES, GST_RATE, getPlanUserLimit, priceForCycle, withGst, round2 } from "../services/pricing.service.js";
import { getFeatureRegistryDoc } from "../services/featureRegistryStore.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";

const MONTHS = { monthly: 1, quarterly: 3, "half-yearly": 6, yearly: 12 };
const CACHE_SECONDS = 60;

// Any website may read public pricing (no cookies, no credentials)
export const publicCors = (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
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

const findProduct = (code) => {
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
    .map((plan) => {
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
      const pool = poolFor.get(String(plan._id));
      return {
        id: plan._id,
        name: plan.name,
        unitPrice: plan.price?.amount ?? 0,
        priceUnit: plan.price?.priceUnit || "per_user_per_month",
        users,
        free: (plan.price?.amount ?? 0) === 0,
        cycles,
        features: describeFeatures(plan, registry),
        available: !!pool && pool.remainingUnits > 0,
        licenseId: pool?._id || null, // what a product backend passes to POST /api/lms/purchase-license
        updatedAt: plan.updatedAt,
      };
    })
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

// The widget script, read once at startup
const WIDGET = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "pricing-widget.js"), "utf8");

export const getPricingWidget = (req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).send(WIDGET);
};
