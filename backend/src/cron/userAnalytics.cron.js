import cron from "../utils/lockedCron.js"; // node-cron with a cross-instance lock
import userModel from "../models/user.model.js";
import licenseModel from "../models/license.model.js";
import userAnalyticsModel from "../models/analytics/userAnalytics.model.js";
import logger from "../config/logger.config.js";

// A user is active when they own (partners) or use (customers) at least one active license
export const captureUserAnalytics = async () => {
  const live = { isDeleted: { $ne: true } };

  const [totalUsers, distributors, channelPartners, customers, activeOwnerIds] = await Promise.all([
    userModel.countDocuments(live),
    userModel.countDocuments({ ...live, role: "distributor" }),
    userModel.countDocuments({ ...live, role: "channel_partner" }),
    userModel.countDocuments({ ...live, role: "customer" }),
    licenseModel.distinct("ownerUserId", { status: "active" }),
  ]);

  const activeUsers = await userModel.countDocuments({ ...live, _id: { $in: activeOwnerIds } });

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Upsert so it merges with the heartbeat counters already stored for today
  await userAnalyticsModel.updateOne(
    { date: today },
    {
      $set: {
        totalUsers,
        activeUsers,
        inactiveUsers: totalUsers - activeUsers,
        distributors,
        channelPartners,
        customers,
      },
    },
    { upsert: true }
  );

  return { totalUsers, activeUsers };
};

export const startUserAnalyticsCron = () => {
  // Shortly before midnight, so the snapshot lands on the day it describes
  cron.schedule(
    "55 23 * * *",
    async () => {
      try {
        const result = await captureUserAnalytics();
        logger.info("User analytics snapshot saved", result);
      } catch (err) {
        logger.error("User analytics cron failed", { error: err.message });
      }
    },
    { name: "user-analytics", description: "Nightly snapshot of users and active users", timezone: process.env.TIMEZONE || "Asia/Kolkata" }
  );
};
