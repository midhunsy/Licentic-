import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import CorsOrigin from "../models/corsOrigin.model.js";
import {
  addCorsOrigin,
  updateCorsOrigin,
  removeCorsOrigin,
  getCorsOrigins,
} from "../services/corsStore.js";

export const listCorsOrigins = catchAsync(async (req, res) => {
  const origins = await CorsOrigin.find().sort({ createdAt: -1 });
  sendResponse(res, 200, "CORS origins fetched", { origins, allowed: getCorsOrigins() });
});

export const createCorsOrigin = catchAsync(async (req, res, next) => {
  const { origin, label } = req.body;

  if (!origin || typeof origin !== "string" || !origin.trim()) {
    return next(new ApiError(400, "origin is required"));
  }
  if (!/^https?:\/\/.+/i.test(origin.trim())) {
    return next(new ApiError(400, "origin must be a valid http(s) URL"));
  }

  const doc = await addCorsOrigin({ origin: origin.trim(), label: label || null });
  sendResponse(res, 201, "CORS origin added", { origin: doc });
});

export const updateCorsOriginById = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const updates = req.body;

  if (updates.origin) {
    updates.origin = updates.origin.trim();
    if (!/^https?:\/\/.+/i.test(updates.origin)) {
      return next(new ApiError(400, "origin must be a valid http(s) URL"));
    }
  }

  const doc = await updateCorsOrigin(id, updates);
  if (!doc) {
    return next(new ApiError(404, "CORS origin not found"));
  }
  sendResponse(res, 200, "CORS origin updated", { origin: doc });
});

export const deleteCorsOriginById = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const doc = await removeCorsOrigin(id);
  if (!doc) {
    return next(new ApiError(404, "CORS origin not found"));
  }
  sendResponse(res, 200, "CORS origin removed", { origin: doc });
});