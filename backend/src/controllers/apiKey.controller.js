import crypto from "crypto";
import mongoose from "mongoose";
import ApiKey from "../models/apiKey.model.js";
import Product from "../models/product.model.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import { hashApiKey } from "../middleware/auth.middleware.js";
import { recordAudit } from "../services/audit.service.js";

// Keys belong to the caller's organization (tenant scoping applies to every query here)

export const listApiKeys = catchAsync(async (req, res) => {
  const keys = await ApiKey.find().populate("productId", "name").sort({ createdAt: -1 });
  sendResponse(res, 200, "API keys fetched", { keys });
});

// The plaintext key is returned once and never stored
export const createApiKey = catchAsync(async (req, res, next) => {
  const { name, productId = null } = req.body;
  if (!name || typeof name !== "string") return next(new ApiError(400, "name is required"));
  if (productId) {
    if (!mongoose.isValidObjectId(productId) || !(await Product.exists({ _id: productId }))) {
      return next(new ApiError(404, "Product not found"));
    }
  }

  const prefix = crypto.randomBytes(4).toString("hex");
  const key = `lk_${prefix}_${crypto.randomBytes(24).toString("base64url")}`;

  const doc = await ApiKey.create({
    name: name.trim(),
    prefix: `lk_${prefix}`,
    keyHash: hashApiKey(key),
    productId,
    createdBy: req.user.userid,
  });

  await recordAudit({ action: "api_key.create", entityType: "api_key", entityId: doc._id, after: { name: doc.name, prefix: doc.prefix }, req });

  sendResponse(res, 201, "API key created. Copy it now: it won't be shown again.", { apiKey: doc, key });
});

export const revokeApiKey = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return next(new ApiError(400, "Invalid key ID"));
  const doc = await ApiKey.findOneAndUpdate(
    { _id: req.params.id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { new: true }
  );
  if (!doc) return next(new ApiError(404, "API key not found or already revoked"));

  await recordAudit({ action: "api_key.revoke", entityType: "api_key", entityId: doc._id, req });
  sendResponse(res, 200, "API key revoked", { apiKey: doc });
});
