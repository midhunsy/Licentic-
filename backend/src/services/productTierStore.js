import ProductTier from "../models/productTier.model.js";
import Product from "../models/product.model.js";

let tierCache = new Map();
let tierCacheReady = false;

const keyOf = (productId) =>
  productId && typeof productId === "object" && productId._id
    ? String(productId._id)
    : String(productId || "");

export const getProductTiers = (productId) => {
  const key = keyOf(productId);
  if (!key) return null;
  return tierCache.get(key) || null;
};

export const refreshProductTiers = async () => {
  const docs = await ProductTier.find().lean();
  tierCache = new Map();
  for (const doc of docs) {
    tierCache.set(String(doc.productId), doc.tiers || {});
  }
  tierCacheReady = true;
  return docs;
};

export const upsertProductTiers = async ({ productId, productName, tiers }) => {
  const doc = await ProductTier.findOneAndUpdate(
    { productId },
    { $set: { productName, tiers } },
    { new: true, upsert: true }
  );
  await refreshProductTiers();
  return doc;
};

export const seedProductTiers = async () => {
  const { PRODUCT_TIER_MAP } = await import("../config/planHierarchy.js");
  const products = await Product.find().lean();
  let seeded = 0;

  for (const [productIdHex, tiers] of Object.entries(PRODUCT_TIER_MAP)) {
    const product = products.find((p) => String(p._id) === productIdHex);
    if (!product) continue;
    const existing = await ProductTier.exists({ productId: product._id });
    if (existing) continue;
    await upsertProductTiers({
      productId: product._id,
      productName: product.name,
      tiers,
    });
    seeded++;
  }

  await refreshProductTiers();
  return { seeded, total: tierCache.size };
};

export { tierCacheReady };