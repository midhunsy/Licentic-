/**
 * 
 * Sends reminder emails at each user's PEAK ACTIVITY TIME
 * Runs every hour and checks if any user should receive reminder at current hour
 * 
 * Sends reminders at:
 * - 7 days before expiry
 * - 3 days before expiry
 * - 1 day before expiry
 */

import cron from "../utils/lockedCron.js"; // node-cron with a cross-instance lock
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import { sendLicenseExpiryReminder, sendLicenseExpiryReminderAdmin } from "../services/email/email.service.js";
import { getBatchUserPeakHours } from "../services/peakactivity.service.js";
import { zonedHour } from "../utils/time.js";

const REMINDER_DAYS = [7, 3, 1];

/**
 * Check if reminder was already sent for this license and day count
 * Uses DATABASE instead of in-memory Map
 */
const wasReminderSentRecently = (license, daysRemaining) => {
  const dayKey = daysRemaining.toString(); // "7", "3", or "1"
  
  // Check if we have a record of sending this reminder
  const sentDate = license.remindersSent?.get(dayKey);
  
  if (!sentDate) {
    return false; // Never sent before
  }
  
  // Check if it was sent in the last 24 hours (prevent duplicates)
  const hoursSinceSent = (Date.now() - new Date(sentDate).getTime()) / (1000 * 60 * 60);
  
  return hoursSinceSent < 24; // Don't send if sent in last 24 hours
};

/**
 * Mark reminder as sent in DATABASE
 */
const markReminderSent = async (licenseId, daysRemaining) => {
  await License.findByIdAndUpdate(licenseId, {
    $set: {
      [`remindersSent.${daysRemaining}`]: new Date()
    }
  });
};

/**
 * Main function to send expiry reminders at user's peak time
 */
const sendExpiryReminders = async () => {
  // Peak hours are recorded in IST (heartbeat.service), so compare in IST too
  const currentHour = zonedHour();
  
  console.log(`\n🔔 ==========  LICENSE EXPIRY REMINDER (Hour: ${currentHour}) ==========`);
  console.log("⏰ Started at:", new Date().toISOString());

  try {
    const now = new Date();
    let totalProcessed = 0;
    let totalSent = 0;
    let totalSkipped = 0;
    let totalErrors = 0;

    // Find all active licenses that need reminders
    const activeLicenses = await License.find({ 
      status: "active",
      endDate: { $gt: now }
    })
    .populate("licenseTypeId")
    .populate("productId")
    .populate("ownerUserId");

    console.log(`📦 Found ${activeLicenses.length} active licenses to check`);

    // Filter licenses that need reminders today
    const licensesNeedingReminder = [];
    const userIds = [];

    for (const license of activeLicenses) {
      const endDate = new Date(license.endDate);
      const timeDiff = endDate.getTime() - now.getTime();
      const daysRemaining = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

      // Check if this day count requires a reminder
      if (REMINDER_DAYS.includes(daysRemaining)) {
        // Check if already sent (synchronous check since data is already loaded)
        const alreadySent = wasReminderSentRecently(license, daysRemaining);
        if (!alreadySent) {
          licensesNeedingReminder.push({ license, daysRemaining });
          if (license.ownerUserId) {
            userIds.push(license.ownerUserId._id || license.ownerUserId);
          }
        }
      }
    }

    if (licensesNeedingReminder.length === 0) {
      console.log("✅ No reminders needed at this hour");
      console.log("====================================\n");
      return;
    }

    console.log(`📋 ${licensesNeedingReminder.length} licenses need reminders today`);

    // Get peak activity hours for all users in batch
    console.log(`⚡ Calculating peak hours for ${userIds.length} users...`);
    const userPeakHours = await getBatchUserPeakHours(userIds, 30);

    // Process each license
    for (const { license, daysRemaining } of licensesNeedingReminder) {
      totalProcessed++;

      try {
        // Get user details
        const user = await User.findById(license.ownerUserId);
        
        if (!user || !user.email) {
          console.log(`⚠️  Skipped (no user/email): License ${license._id}`);
          totalSkipped++;
          continue;
        }

        // Get user's peak hour
        const userId = user._id.toString();
        const peakData = userPeakHours.get(userId) || { peakHour: 9, dataAvailable: false };
        const userPeakHour = peakData.peakHour;

        // Check if current hour matches user's peak hour
        if (currentHour !== userPeakHour) {
          console.log(`⏳ Waiting for peak hour: User ${user.email} (peak: ${userPeakHour}:00, current: ${currentHour}:00)`);
          totalSkipped++;
          continue;
        }

        // Determine urgency level for logging
        let urgencyLabel = "📬";
        if (daysRemaining <= 3) urgencyLabel = "🚨";

        const endDate = new Date(license.endDate);

        console.log(`${urgencyLabel} Sending reminder to ${user.email} at PEAK TIME:`);
        console.log(`   License: ${license.licenseKey}`);
        console.log(`   Product: ${license.productId?.name || 'Unknown'}`);
        console.log(`   Days remaining: ${daysRemaining}`);
        console.log(`   Expires: ${endDate.toDateString()}`);
        console.log(`   Peak hour: ${userPeakHour}:00 (${peakData.dataAvailable ? 'calculated' : 'default'})`);

        // Send reminder email to customer
        await sendLicenseExpiryReminder({
          to: user.email,
          userName: user.name || "Customer",
          productName: license.licenseTypeId?.name || license.productId?.name || "Subscription",
          licenseKey: license.licenseKey,
          expiryDate: endDate.toDateString(),
          daysRemaining,
        });

        // Send reminder email to all company admins
        // Only the admins of the organization that owns this license
        const companyUsers = await User.find({ role: "company", tenantId: license.tenantId, isDeleted: { $ne: true } })
          .select("name email")
          .lean();

        for (const companyUser of companyUsers) {
          try {
            await sendLicenseExpiryReminderAdmin({
              to: companyUser.email,
              adminName: companyUser.name || "Admin",
              customerName: user.name || "Customer",
              customerEmail: user.email,
              productName: license.licenseTypeId?.name || license.productId?.name || "Subscription",
              licenseKey: license.licenseKey,
              expiryDate: endDate.toDateString(),
              daysRemaining,
            });
            console.log(`   📧 Admin reminder sent to: ${companyUser.email}`);
          } catch (adminEmailErr) {
            console.error(`   ❌ Failed to send admin reminder to ${companyUser.email}:`, adminEmailErr.message);
          }
        }

        // Mark as sent in database
        await markReminderSent(license._id, daysRemaining);

        console.log(`   ✅ Reminder sent successfully`);
        totalSent++;

        // Rate limiting: small delay between emails
        await new Promise(resolve => setTimeout(resolve, 500));

      } catch (error) {
        totalErrors++;
        console.error(`❌ Error processing license ${license._id}:`, error.message);
      }
    }

    console.log("\n📊 ========== JOB SUMMARY ==========");
    console.log(`✅ Total processed: ${totalProcessed}`);
    console.log(`📧 Reminders sent: ${totalSent}`);
    console.log(`⏳ Waiting for peak hour: ${totalSkipped}`);
    console.log(`❌ Errors: ${totalErrors}`);
    console.log(`⏰ Completed at: ${new Date().toISOString()}`);
    console.log("====================================\n");

  } catch (error) {
    console.error("\n❌ CRITICAL ERROR in expiry reminder job:");
    console.error(error);
    console.log("====================================\n");
  }
};

/**
 * Schedule the cron job
 * Runs every hour at :00 minutes
 */
export const startLicenseExpiryReminderCron = () => {
  // Schedule: Every hour at minute 0
  // Format: "0 * * * *" = minute(0) hour(*) day(*) month(*) weekday(*)
  cron.schedule("0 * * * *", sendExpiryReminders, { name: "expiry-reminders", description: "Expiry reminders 7, 3 and 1 day(s) before, at each customer's usual hour",
    timezone: "Asia/Kolkata"
  });

  console.log("✅ License Expiry Reminder Cron Job scheduled (Hourly)");
  
  // Optional: Run immediately on startup for testing
  // Uncomment the line below if you want to test immediately
  // sendExpiryReminders();
};

/**
 * Manual trigger for testing
 * Call this from a test endpoint
 */
export const triggerExpiryReminderManually = async () => {
  console.log("🧪 Manual trigger activated");
  await sendExpiryReminders();
};

// Export the main function for testing
export default sendExpiryReminders;