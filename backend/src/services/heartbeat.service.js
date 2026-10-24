import licenseModel from "../models/license.model.js";
import { startOfZonedDay, zonedHour } from "../utils/time.js";
import UserUsage from "../models/userUsage.model.js";
import userAnalyticsModel from "../models/analytics/userAnalytics.model.js";
import ApiError from "../utils/ApiError.js";
import { buildDashboardResponse } from "../utils/dashboardHelper.js";

export const processHeartbeat = async (req) => {
  const { licenseId } = req.params;
  const { userId, features: rawFeatures = [] } = req.body;
  const STATE_FEATURES = ["storage-limit"];
  // Slugs become Mongo field paths below, so only plain slugs are accepted
  const features = (Array.isArray(rawFeatures) ? rawFeatures : []).filter(
    (f) => f && typeof f.slug === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(f.slug)
  );

  if (!userId) {
    throw new ApiError(400, "userId is required");
  }

  const license = await licenseModel.findById(licenseId);
  if (!license) throw new ApiError(404, "License not found");

  if (license.status !== "active") {
    const message =
      license.status === "suspended"
        ? "License has been suspended. Access is blocked. Contact your administrator."
        : `License is ${license.status}. Access is blocked.`;
    throw new ApiError(403, message);
  }

  const now = new Date();
  // Daily records and hourly activity follow the business time zone (IST), not the server clock
  const today = startOfZonedDay(now);
  const currentHour = zonedHour(now);

  // ---------------------------
  // 1️⃣ Update license lastSeenAt
  // ---------------------------
  license.lastSeenAt = now;

  // ---------------------------
  // 2️⃣ Process feature usage updates (License level)
  // ---------------------------
  const setFields = {};
  if (features && Array.isArray(features)) {
    for (const feature of features) {
      const { slug, value = 1 } = feature;
      if (!slug || value === undefined) continue;
      if (typeof slug !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(slug)) continue;

      const parsedValue = parseFloat(value);
      if (isNaN(parsedValue)) continue;

      if (STATE_FEATURES.includes(slug)) {
        license.usage.set(slug, Math.max(0, parsedValue)); // overwrite
        continue;
      }

      const currentUsage = license.usage.get(slug) || 0;
      const newUsage = Math.max(0, currentUsage + parsedValue);
      license.usage.set(slug, newUsage);
    }
  }

  // Calculate license-level percentages
  const licenseTotalUsage = Array.from(license.usage.values()).reduce((sum, val) => sum + val, 0);
  const usagePercentages = {};

  for (const [feature, used] of license.usage.entries()) {
    const percentage = licenseTotalUsage > 0 ? ((used / licenseTotalUsage) * 100).toFixed(2) : 0;
    usagePercentages[feature] = {
      used,
      totalUsage: licenseTotalUsage,
      percentage: parseFloat(percentage),
    };
  }

  // Validate only what changed: older licenses may lack fields that are required today
  await license.save({ validateModifiedOnly: true });

  // ---------------------------
  // 3️⃣ Update per-user usage with percentages + hourly activity
  // ---------------------------
  const updateFields = {
    lastSeenAt: now,
    role: req.user?.role || 'customer',
  };

  const incrementFields = {
    "session.sessionCount": 1,
    "session.totalDuration": 1, // 1 minute per heartbeat
    [`hourlyActivity.${currentHour}`]: 1, // Track hourly activity
  };

  // Update feature usage for this user
  if (features && Array.isArray(features)) {
    for (const feature of features) {
      const { slug, value = 1 } = feature;
      if (!slug || value === undefined) continue;
      
      // Parse the value
      const parsedValue = parseFloat(value);
      if (isNaN(parsedValue)) continue;

      // Just use the parsed value as increment
      if (STATE_FEATURES.includes(slug)) {
          setFields[`featureUsage.${slug}`] = Math.max(0, parsedValue);
        } else {
          incrementFields[`featureUsage.${slug}`] = parsedValue;
        }
    }
  }

  // First, update the counts
  let userUsage = await UserUsage.findOneAndUpdate(
    {
      userId,
      licenseId: license._id,
      date: today,
    },
    {
      $set: { ...updateFields, ...setFields },
      $inc: incrementFields,
    },
    { upsert: true, new: true }
  );

  // Prevent negative feature usage values
  for (const [feature, count] of userUsage.featureUsage.entries()) {
    if (count < 0) {
      userUsage.featureUsage.set(feature, 0);
    }
  }

  // ---------------------------
  // 4️⃣ Calculate and save user-level percentages to DB
  // ---------------------------
  const { percentages, totalUsage } = calculateAndSaveUserPercentages(userUsage);

  // Update the document with percentages
  userUsage = await UserUsage.findByIdAndUpdate(
    userUsage._id,
    {
      $set: {
        featureUsagePercentages: percentages,
        totalFeatureUsage: Math.max(0, totalUsage), // Ensure totalUsage is not negative
      },
    },
    { new: true }
  );

  // ---------------------------
  // 5️⃣ Update daily analytics
  // ---------------------------
  const incObj = {};
    const analyticsSetObj = {};

    features.forEach(f => {
      const parsedValue = parseFloat(f.value || 1);
      if (isNaN(parsedValue)) return;

      if (STATE_FEATURES.includes(f.slug)) {
        analyticsSetObj[`featureUsage.${f.slug}`] = Math.max(0, parsedValue);
      } else {
        incObj[`featureUsage.${f.slug}`] = parsedValue;
      }
    });

  await userAnalyticsModel.findOneAndUpdate(
    { date: today },
    {
      $inc: { "heartbeat.totalPings": 1, ...incObj },
      $set: analyticsSetObj,
      $setOnInsert: { date: today },
    },
    { upsert: true }
  );

  // Convert Map to plain object for response
  const userUsagePercentages = {};
  for (const [key, value] of userUsage.featureUsagePercentages.entries()) {
    userUsagePercentages[key] = value;
  }

  return {
    success: true,
    lastSeenAt: now,
    usage: Object.fromEntries(license.usage),
    usagePercentages,
    userUsagePercentages,
  };
};

// Calculate user-level feature usage percentages
// Formula: (user's usage of this feature / user's total feature usage) × 100
function calculateAndSaveUserPercentages(userUsage) {
  const percentages = new Map();

  // Calculate total usage for this user across all features
  let totalUsage = 0;
  for (const [, count] of userUsage.featureUsage.entries()) {
    totalUsage += Math.max(0, count); // Ensure we don't count negative values
  }

  // If no usage yet
  if (totalUsage === 0) {
    return { percentages, totalUsage: 0 };
  }

  // Calculate percentage for each feature
  for (const [feature, count] of userUsage.featureUsage.entries()) {
    const positiveCount = Math.max(0, count); // Use positive count for percentage
    const percentage = ((positiveCount / totalUsage) * 100).toFixed(2);
    
    percentages.set(feature, {
      count: positiveCount,
      totalUsage,
      percentage: parseFloat(percentage),
    });
  }

  return { percentages, totalUsage };
}

