import Product from "../models/product.model.js";

const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);

const baseSuffix = () =>
  Math.random().toString(36).slice(2, 6).toUpperCase();

export const generateProductId = (name) => {
  const base = slugify(name).toUpperCase() || "PRODUCT";
  return `${base}_${baseSuffix()}`;
};

export const normalizeProductId = (value) =>
  String(value || "")
    .toUpperCase()
    .trim()
    .replace(/[\s_]+/g, "_");

export const isProductIdTaken = async (productId, excludeId = null) => {
  const query = { productId };
  if (excludeId) query._id = { $ne: excludeId };
  return Boolean(await Product.findOne(query).select("_id").lean());
};

export const syncProductIds = async () => {
  const products = await Product.find({ $or: [{ productId: { $exists: false } }, { productId: null }, { productId: "" }] });
  let updated = 0;
  for (const product of products) {
    product.productId = String(product._id);
    await product.save();
    updated++;
  }
  return updated;
};