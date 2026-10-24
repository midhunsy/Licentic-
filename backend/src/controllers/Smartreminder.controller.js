import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";
import { triggerExpiryReminderManually } from "../cron/licenseExpiryReminder.cron.js";
import { getUserPeakActivityHour } from "../services/peakactivity.service.js";

/**
 * Manually trigger license expiry reminder
 * For testing purposes
 */
export const triggerReminder = catchAsync(async (req, res) => {
  console.log("🧪 Manual trigger requested via API");
  
  await triggerExpiryReminderManually();
  
  sendResponse(res, 200, "reminder job triggered successfully", {
    triggered: true,
    timestamp: new Date().toISOString(),
  });
});

/**
 * Get peak activity hour for a specific user
 * Useful for debugging and analytics
 */
export const getUserPeakTime = catchAsync(async (req, res) => {
  const { userId } = req.params;
  const { lookbackDays = 30 } = req.query;

  const peakData = await getUserPeakActivityHour(userId, parseInt(lookbackDays));

  sendResponse(res, 200, "Peak activity data retrieved", {
    userId,
    ...peakData,
  });
});

/**
 * Get peak activity hour for current logged-in user
 */
export const getMyPeakTime = catchAsync(async (req, res) => {
  const userId = req.user.userid;
  const { lookbackDays = 30 } = req.query;

  const peakData = await getUserPeakActivityHour(userId, parseInt(lookbackDays));

  sendResponse(res, 200, "Your peak activity data retrieved", {
    userId,
    ...peakData,
  });
});