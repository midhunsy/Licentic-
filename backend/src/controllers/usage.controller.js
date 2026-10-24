import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import licenseModel from "../models/license.model.js";
import userAnalyticsModel from "../models/analytics/userAnalytics.model.js";

/**
 * Get historical user analytics
 * Supports:
 *   - last X days (e.g., ?days=30)
 *   - date range   (e.g., ?from=2025-01-01&to=2025-01-20)
 */
export const getUserAnalyticsHistory = catchAsync(async (req, res, next) => {
  let { days, from, to } = req.query;

  let filter = {};

  // -------------------------------
  // Filter 1: Last X days
  // -------------------------------
  if (days) {
    const d = parseInt(days);
    if (isNaN(d) || d <= 0) return next(new ApiError(400, "Invalid days"));

    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - d);

    filter.date = { $gte: fromDate };
  }

  // -------------------------------
  // Filter 2: Custom Date Range
  // -------------------------------
  if (from && to) {
    const fromDate = new Date(from);
    const toDate = new Date(to);

    if (isNaN(fromDate) || isNaN(toDate)) {
      return next(new ApiError(400, "Invalid date format"));
    }

    filter.date = { $gte: fromDate, $lte: toDate };
  }

  // -------------------------------
  // Fetch analytics (sorted oldest → newest)
  // -------------------------------
  const stats = await userAnalyticsModel.find(filter).sort({ date: 1 });

  sendResponse(res, 200, "User analytics history", {
    count: stats.length,
    stats,
  });
});

// Consume usage for a given license and slug
export const consumeUsage = catchAsync(async (req, res, next) => {
  const { slug, value = 1 } = req.body;
  const { licenseId } = req.params;

  if (typeof slug !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(slug)) {
    throw new ApiError(400, "slug must be a feature slug");
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return res.status(400).json({
      message: "value must be greater than 0",
    });
  }

  const license = await licenseModel.findById(licenseId);

  if (!license) {
    return res.status(404).json({ message: "License not found" });
  }
  if (license.status !== "active") {
    throw new ApiError(403, `License is ${license.status}`);
  }

  const max = license.maxLimits?.get(slug);
  const used = license.usage?.get(slug) || 0;

  // Enforce limit only if defined
  if (max !== undefined && used + value > max) {
    throw new ApiError(403, "Usage limit exceeded");
  }

  // Conditional update so two concurrent calls can't both slip under the limit
  const filter = { _id: licenseId };
  if (max !== undefined) {
    filter.$or = [
      { [`usage.${slug}`]: { $lte: max - value } },
      { [`usage.${slug}`]: { $exists: false } },
    ];
  }
  const result = await licenseModel.updateOne(filter, { $inc: { [`usage.${slug}`]: value } });
  if (result.modifiedCount === 0) {
    throw new ApiError(403, "Usage limit exceeded");
  }

  sendResponse(res, 200, "Usage consumed", {
    allowed: true,
    slug,
    used: used + value,
    max,
  });
});
