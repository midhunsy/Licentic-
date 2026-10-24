import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import Product from "../models/product.model.js";
import {
  getFeatureRegistryDoc,
  getFeatureRegistry,
  listFeatureRegistries,
  upsertFeatureRegistry,
  deleteFeatureRegistry,
} from "../services/featureRegistryStore.js";

export const getFeatureRegistryByProduct = catchAsync(async (req, res, next) => {
  const { productId } = req.params;
  if (!mongoose.isValidObjectId(productId)) {
    return next(new ApiError(400, "Invalid product ID"));
  }

  const registry = await getFeatureRegistryDoc(productId);

  if (!registry) {
    return next(
      new ApiError(404, "Feature registry not found for this product")
    );
  }

  sendResponse(res, 200, "Feature registry fetched", { registry });
});

export const getAllFeatureRegistries = catchAsync(async (req, res) => {
  const registries = listFeatureRegistries();
  sendResponse(res, 200, "Feature registries fetched", { count: registries.length, registries });
});

export const createFeatureRegistry = catchAsync(async (req, res, next) => {
  const { productId, features } = req.body;

  const product = await Product.findById(productId);
  if (!product) {
    return next(new ApiError(404, "Product not found"));
  }

  if (!Array.isArray(features)) {
    return next(new ApiError(400, "features must be an array"));
  }

  const registry = await upsertFeatureRegistry({
    productId: product._id,
    productName: product.name,
    features,
  });

  sendResponse(res, 201, "Feature registry saved", { registry });
});

export const updateFeatureRegistry = catchAsync(async (req, res, next) => {
  const { productId } = req.params;
  const product = await Product.findById(productId);
  if (!product) {
    return next(new ApiError(404, "Product not found"));
  }

  const registry = await upsertFeatureRegistry({
    productId: product._id,
    productName: product.name,
    features: req.body.features || [],
  });

  sendResponse(res, 200, "Feature registry updated", { registry });
});

export const removeFeatureRegistry = catchAsync(async (req, res, next) => {
  const { productId } = req.params;
  const deleted = await deleteFeatureRegistry(productId);
  if (!deleted) {
    return next(new ApiError(404, "Feature registry not found"));
  }
  sendResponse(res, 200, "Feature registry deleted", { deleted });
});

export const getFeatureMetaLookup = (req, res) => {
  const { slug, productId } = req.query;
  if (!slug) {
    return res.status(400).json({ success: false, message: "slug is required" });
  }
  const registry = getFeatureRegistry(productId || null);
  const match = (registry?.features || []).find((f) => f.featureSlug === slug);
  res.status(200).json({
    success: true,
    data: match || null,
  });
};