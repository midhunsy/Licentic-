import UserUsage from "../models/userUsage.model.js";

/**
 * Calculate user's peak activity hour based on historical data
 * @param {String} userId - User's MongoDB ObjectId
 * @param {Number} lookbackDays - Number of days to analyze (default: 30)
 * @returns {Object} { peakHour, activityDistribution }
 */
export const getUserPeakActivityHour = async (userId, lookbackDays = 30) => {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - lookbackDays);
  startDate.setHours(0, 0, 0, 0);

  // Fetch user's activity records from last N days
  const userActivities = await UserUsage.find({
    userId,
    date: { $gte: startDate },
  }).select("hourlyActivity");

  if (!userActivities || userActivities.length === 0) {
    // No historical data - return default 9 AM
    return {
      peakHour: 9,
      activityDistribution: {},
      dataAvailable: false,
    };
  }

  // Aggregate hourly activity across all days
  const hourlyTotals = {};
  
  for (const activity of userActivities) {
    if (!activity.hourlyActivity) continue;

    for (const [hour, count] of activity.hourlyActivity.entries()) {
      const hourNum = parseInt(hour);
      hourlyTotals[hourNum] = (hourlyTotals[hourNum] || 0) + count;
    }
  }

  // Find the hour with maximum activity
  let peakHour = 9; // default
  let maxActivity = 0;

  for (const [hour, count] of Object.entries(hourlyTotals)) {
    if (count > maxActivity) {
      maxActivity = count;
      peakHour = parseInt(hour);
    }
  }

  return {
    peakHour,
    activityDistribution: hourlyTotals,
    dataAvailable: true,
    totalDaysAnalyzed: userActivities.length,
  };
};

/**
 * Get peak activity hours for multiple users in batch
 * @param {Array<String>} userIds - Array of user MongoDB ObjectIds
 * @param {Number} lookbackDays - Number of days to analyze
 * @returns {Map<userId, peakHourData>}
 */
export const getBatchUserPeakHours = async (userIds, lookbackDays = 30) => {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - lookbackDays);
  startDate.setHours(0, 0, 0, 0);

  // Fetch all user activities in one query
  const allActivities = await UserUsage.find({
    userId: { $in: userIds },
    date: { $gte: startDate },
  }).select("userId hourlyActivity");

  // Group by userId
  const userActivityMap = new Map();

  for (const activity of allActivities) {
    const uid = activity.userId.toString();
    if (!userActivityMap.has(uid)) {
      userActivityMap.set(uid, []);
    }
    userActivityMap.get(uid).push(activity);
  }

  // Calculate peak hour for each user
  const results = new Map();

  for (const userId of userIds) {
    const uid = userId.toString();
    const activities = userActivityMap.get(uid) || [];

    if (activities.length === 0) {
      results.set(uid, {
        peakHour: 9,
        activityDistribution: {},
        dataAvailable: false,
      });
      continue;
    }

    // Aggregate hourly activity
    const hourlyTotals = {};
    
    for (const activity of activities) {
      if (!activity.hourlyActivity) continue;

      for (const [hour, count] of activity.hourlyActivity.entries()) {
        const hourNum = parseInt(hour);
        hourlyTotals[hourNum] = (hourlyTotals[hourNum] || 0) + count;
      }
    }

    // Find peak hour
    let peakHour = 9;
    let maxActivity = 0;

    for (const [hour, count] of Object.entries(hourlyTotals)) {
      if (count > maxActivity) {
        maxActivity = count;
        peakHour = parseInt(hour);
      }
    }

    results.set(uid, {
      peakHour,
      activityDistribution: hourlyTotals,
      dataAvailable: true,
      totalDaysAnalyzed: activities.length,
    });
  }

  return results;
};