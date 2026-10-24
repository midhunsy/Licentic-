import FeatureRegistry from "../models/featureRegistry.model.js";
import Product from "../models/product.model.js";
import staticRegistry from "../registry/feature.registry.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";

let registryCache = new Map();
let cacheReady = false;

const normalizeName = (value) =>
  String(value || "").toLowerCase().replace(/[\s_]+/g, "").trim();

const keyOf = (productId) =>
  productId && typeof productId === "object" && productId._id
    ? String(productId._id)
    : String(productId || "");

export const getFeatureRegistry = (productId) => {
  const key = keyOf(productId);
  if (!key) return null;
  return registryCache.get(key) || null;
};

export const findRegistryByProductName = (name) => {
  const target = normalizeName(name);
  for (const reg of registryCache.values()) {
    if (normalizeName(reg.productName) === target) return reg;
  }
  return null;
};

export const getFeatureRegistryDoc = async (productId) => {
  const cached = getFeatureRegistry(productId);
  if (cached) return cached;
  const key = keyOf(productId);
  if (!key) return null;
  const doc = await FeatureRegistry.findOne({ productId: key }).lean();
  if (doc) registryCache.set(String(doc.productId), doc);
  return doc || null;
};

export const refreshFeatureRegistries = async () => {
  // The cache is shared by every tenant (keyed by globally unique productId)
  const registries = await withoutTenantScope(() => FeatureRegistry.find().lean());
  registryCache = new Map();
  for (const reg of registries) {
    registryCache.set(String(reg.productId), reg);
  }
  cacheReady = true;
  return registries;
};

export const listFeatureRegistries = () => Array.from(registryCache.values());

export const upsertFeatureRegistry = async ({ productId, productName, features }) => {
  const doc = await FeatureRegistry.findOneAndUpdate(
    { productId },
    { $set: { productName, features, isDefault: false } },
    { new: true, upsert: true }
  );
  await refreshFeatureRegistries();
  return doc;
};

export const deleteFeatureRegistry = async (productId) => {
  const key = keyOf(productId);
  const doc = await FeatureRegistry.findOneAndDelete({ productId: key });
  await refreshFeatureRegistries();
  return doc;
};

export const ensureFeatureRegistryForProduct = async (product) => {
  const existing = await FeatureRegistry.findOne({ productId: product._id }).lean();
  if (existing && existing.features && existing.features.length) {
    refreshFeatureRegistries();
    return existing;
  }

  const target = normalizeName(product.name);
  const match = staticRegistry.find(
    (entry) => normalizeName(entry.productName) === target
  );

  const saved = match
    ? await upsertFeatureRegistry({
        productId: product._id,
        productName: product.name,
        features: match.features,
      })
    : await FeatureRegistry.create({
        productId: product._id,
        productName: product.name,
        features: [],
        isDefault: true,
      });

  await refreshFeatureRegistries();
  return saved;
};

export const seedFeatureRegistries = async () => {
  const products = await Product.find().lean();
  const productByName = new Map();
  for (const product of products) {
    productByName.set(normalizeName(product.name), product);
  }

  let seeded = 0;
  let matched = 0;
  let unmatched = 0;

  for (const entry of staticRegistry) {
    const product = productByName.get(normalizeName(entry.productName));
    if (!product) {
      unmatched++;
      continue;
    }
    const existing = await FeatureRegistry.findOne({ productId: product._id }).lean();
    if (existing && existing.features && existing.features.length) {
      matched++;
      continue;
    }
    await upsertFeatureRegistry({
      productId: product._id,
      productName: entry.productName,
      features: entry.features,
    });
    seeded++;
  }

  for (const product of products) {
    const exists = await FeatureRegistry.exists({ productId: product._id });
    if (!exists) {
      await FeatureRegistry.create({
        productId: product._id,
        productName: product.name,
        features: [],
        isDefault: true,
      });
    }
  }

  await refreshFeatureRegistries();
  return { seeded, matched, unmatched, total: registryCache.size };
};

export { cacheReady };