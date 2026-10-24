import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/ApiError.js";
import Product from "../models/product.model.js";
import LicenseType from "../models/licenseType.model.js";
import License from "../models/license.model.js";
import {
  generateProductId,
  normalizeProductId,
  isProductIdTaken,
} from "../services/productId.service.js";
import { ensureFeatureRegistryForProduct } from "../services/featureRegistryStore.js";
import { recordAudit } from "../services/audit.service.js";

export const createProduct = catchAsync(async (req, res, next) => {
  const { name, description, category, dashboardWebhooks } = req.body;

  let productId = req.body.productId ? normalizeProductId(req.body.productId) : "";
  if (productId && (await isProductIdTaken(productId))) {
    return next(new ApiError(409, `Product ID ${productId} is already in use`));
  }
  if (!productId) {
    productId = generateProductId(name);
    while (await isProductIdTaken(productId)) {
      productId = generateProductId(name);
    }
  }

  const product = await Product.create({
    name,
    productId,
    description,
    category,
    dashboardWebhooks: dashboardWebhooks && dashboardWebhooks.length ? dashboardWebhooks : [],
  });
  await ensureFeatureRegistryForProduct(product);
  await recordAudit({ action: "product.create", entityType: "product", entityId: product._id, after: { name, productId }, req });
  sendResponse(res, 201, "Product created successfully", { product });
});

export const getAllProducts = catchAsync(async (req, res) => {
  const products = await Product.find().sort({ createdAt: -1 });
  sendResponse(res, 200, "Products retrieved successfully", { products });
});

export const getProductById = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const product = await Product.findById(id);
  if (!product) {
    return next(new ApiError(404, "Product not found"));
  }
  sendResponse(res, 200, "Product retrieved successfully", { product });
});

export const updateProductById = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const updates = req.body;
  const existing = await Product.findById(id);
  if (!existing) {
    return next(new ApiError(404, "Product not found"));
  }

  if (updates.productId) {
    updates.productId = normalizeProductId(updates.productId);
    if (updates.productId !== existing.productId && (await isProductIdTaken(updates.productId, id))) {
      return next(new ApiError(409, `Product ID ${updates.productId} is already in use`));
    }
  }

  // tenantId is never client-editable
  delete updates.tenantId;
  const product = await Product.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true }
  );
  await recordAudit({ action: "product.update", entityType: "product", entityId: id, after: updates, req });
  sendResponse(res, 200, "Product updated successfully", { product });
});

export const deleteProductById = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  // A product with plans or licenses is still in use; deleting it would orphan them
  const [hasPlans, hasLicenses] = await Promise.all([
    LicenseType.exists({ productId: id }),
    License.exists({ productId: id }),
  ]);
  if (hasPlans || hasLicenses) {
    return next(new ApiError(409, "This product still has plans or licenses. Remove those first, or deactivate the product."));
  }

  const product = await Product.findByIdAndDelete(id);
  if (!product) {
    return next(new ApiError(404, "Product not found"));
  }
  await recordAudit({ action: "product.delete", entityType: "product", entityId: product._id, before: { name: product.name }, req });
  sendResponse(res, 200, "Product deleted successfully", { product });
});