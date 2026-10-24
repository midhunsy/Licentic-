import cron from "../utils/lockedCron.js"; // node-cron with a cross-instance lock
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import { processAutoRenewalForLicense, quoteRenewal } from "../services/renewal.service.js";
import { 
  sendAutoRenewalReminderEmail,
  sendLicenseExpiryReminder 
} from "../services/email/email.service.js"; // ✅ Import from unified email service
import logger from "../config/logger.config.js";

// ============================================================================
// AUTO-RENEWAL CRON - Runs every 6 hours
// Processes licenses that have auto-renew enabled and are expiring in 3 days
// ============================================================================
// One auto-renewal pass; returns counts (also used by POST /api/admin/jobs/auto-renewal/run)
export const runAutoRenewals = async () => {
  let successCount = 0;
  let failureCount = 0;
  try {
    logger.info("\n🤖 ============ AUTO-RENEWAL CRON STARTED ============");
    logger.info(`📅 Time: ${new Date().toISOString()}`);

    const now = new Date();
    const threeDaysFromNow = new Date();
    threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);

    // Find licenses that:
    // 1. Have auto-renew enabled
    // 2. Are active
    // 3. Expire in the next 3 days
    // 4. Are direct customer purchases
    const licensesToRenew = await License.find({
      "autoRenew.enabled": true,
      status: "active",
      endDate: { $gte: now, $lte: threeDaysFromNow },
      isDirectPurchase: true,
    })
      .populate("ownerUserId", "email name")
      .populate("licenseTypeId") // full plan: pricing needs features, discounts and price unit
      .populate("productId", "name");

    logger.info(`📋 Found ${licensesToRenew.length} licenses for auto-renewal`);

    if (licensesToRenew.length === 0) {
      logger.info("✅ No licenses to process");
      logger.info("============================================\n");
      return { processed: 0, initiated: 0, failed: 0 };
    }

    for (const license of licensesToRenew) {
      try {
        const daysUntilExpiry = Math.ceil(
          (new Date(license.endDate) - now) / (1000 * 60 * 60 * 24)
        );

        logger.info(`\n🔄 Processing license: ${license._id}`);
        logger.info(`   Product: ${license.productId?.name}`);
        logger.info(`   Plan: ${license.licenseTypeId?.name}`);
        logger.info(`   Owner: ${license.ownerUserId?.email}`);
        logger.info(`   Expires in: ${daysUntilExpiry} days`);

        const transaction = await processAutoRenewalForLicense(license);

        if (transaction) {
          successCount++;
          logger.info(`✅ Auto-renewal initiated: Transaction ${transaction._id}`);
        } else {
          logger.info(`⚠️ Auto-renewal skipped (payment method issue or already pending)`);
        }
      } catch (error) {
        failureCount++;
        logger.error(`❌ Auto-renewal failed for ${license._id}: ${error.message}`);
      }
    }

    logger.info("\n📊 AUTO-RENEWAL SUMMARY:");
    logger.info(`   Total processed: ${licensesToRenew.length}`);
    logger.info(`   Successful: ${successCount}`);
    logger.info(`   Failed: ${failureCount}`);
    logger.info("============================================\n");
  } catch (error) {
    logger.error("❌ AUTO-RENEWAL CRON ERROR:", error);
  }
  return { processed: successCount + failureCount, initiated: successCount, failed: failureCount };
};

export const startAutoRenewalCron = () => {
  // Run every 6 hours (at 00:00, 06:00, 12:00, 18:00)
  cron.schedule("0 */6 * * *", runAutoRenewals, { name: "auto-renewal", description: "Prepares or charges renewals for auto-renew licenses expiring within 3 days",  lockTtlMs: 60 * 60 * 1000 });

  logger.info("🕒 Auto-renewal cron scheduled (runs every 6 hours)");
};

// ============================================================================
// AUTO-RENEWAL REMINDER CRON - Runs daily at 9 AM
// Sends reminder emails for licenses with auto-renew that will renew in 3 days
// ============================================================================
export const startAutoRenewalReminderCron = () => {
  // Run daily at 9:00 AM
  cron.schedule("0 9 * * *", async () => {
    try {
      logger.info("\n📧 ============ AUTO-RENEWAL REMINDER CRON STARTED ============");
      logger.info(`📅 Time: ${new Date().toISOString()}`);

      const now = new Date();
      const threeDaysFromNow = new Date();
      threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);
      const fourDaysFromNow = new Date();
      fourDaysFromNow.setDate(fourDaysFromNow.getDate() + 4);

      // Find licenses with auto-renew enabled that expire in exactly 3 days
      const licensesToRemind = await License.find({
        "autoRenew.enabled": true,
        status: "active",
        endDate: {
          $gte: threeDaysFromNow,
          $lt: fourDaysFromNow,
        },
        isDirectPurchase: true,
        "autoRenew.reminderSent": { $ne: true },
      })
        .populate("ownerUserId", "email name")
        .populate("licenseTypeId")
        .populate("productId", "name");

      logger.info(`📋 Found ${licensesToRemind.length} licenses to remind about auto-renewal`);

      if (licensesToRemind.length === 0) {
        logger.info("✅ No reminders to send");
        logger.info("============================================\n");
        return;
      }

      let sentCount = 0;
      let failedCount = 0;

      for (const license of licensesToRemind) {
        try {
          logger.info(`\n📧 Sending auto-renewal reminder for license: ${license._id}`);
          logger.info(`   To: ${license.ownerUserId?.email}`);
          logger.info(`   Product: ${license.productId?.name}`);

          // Same pricing the renewal order will use
          const billingCycle = license.billingPeriod || license.usageCycle?.period || "monthly";
          const { total: finalAmount } = quoteRenewal(license, billingCycle);

          // Get payment method info
          const paymentMethod = license.autoRenew?.paymentMethodId 
            ? `Saved Payment Method (**** ${license.autoRenew.paymentMethodId.slice(-4)})` 
            : "Default Payment Method";

          await sendAutoRenewalReminderEmail({
            to: license.ownerUserId.email,
            userName: license.ownerUserId.name || "Customer",
            productName: license.productId.name,
            licenseType: license.licenseTypeId.name,
            licenseKey: license.licenseKey,
            expiryDate: license.endDate,
            renewalDate: license.endDate, // Auto-renewal happens on expiry date
            estimatedAmount: finalAmount,
            billingCycle,
            paymentMethod,
          });

          // Mark reminder as sent (targeted update: older documents needn't pass full validation)
          await License.updateOne(
            { _id: license._id },
            { $set: { "autoRenew.reminderSent": true, "autoRenew.reminderSentAt": now } }
          );

          sentCount++;
          logger.info(`✅ Auto-renewal reminder sent`);
        } catch (error) {
          failedCount++;
          logger.error(`❌ Failed to send auto-renewal reminder for ${license._id}: ${error.message}`);
        }
      }

      logger.info("\n📊 AUTO-RENEWAL REMINDER SUMMARY:");
      logger.info(`   Total to remind: ${licensesToRemind.length}`);
      logger.info(`   Sent: ${sentCount}`);
      logger.info(`   Failed: ${failedCount}`);
      logger.info("============================================\n");
    } catch (error) {
      logger.error("❌ AUTO-RENEWAL REMINDER CRON ERROR:", error);
    }
  }, { name: "auto-renewal-reminders", description: "Reminds customers 3 days before an auto-renewal (9 AM)" });

  logger.info("🕒 Auto-renewal reminder cron scheduled (daily at 9 AM)");
};

// ============================================================================
// EXPIRY REMINDER CRON - Runs daily at 9 AM
// Sends email reminders for licenses expiring in 7, 3, and 1 day(s)
// (For licenses WITHOUT auto-renewal)
// ============================================================================
export const startExpiryReminderCron = () => {
  // Run daily at 9:00 AM
  cron.schedule("0 9 * * *", async () => {
    try {
      logger.info("\n📧 ============ EXPIRY REMINDER CRON STARTED ============");
      logger.info(`📅 Time: ${new Date().toISOString()}`);

      const now = new Date();
      
      // Check for 7 days, 3 days, and 1 day reminders
      const reminderWindows = [
        { days: 7, label: "7 days" },
        { days: 3, label: "3 days" },
        { days: 1, label: "1 day" },
      ];

      let totalSent = 0;
      let totalFailed = 0;

      for (const window of reminderWindows) {
        const targetDate = new Date();
        targetDate.setDate(targetDate.getDate() + window.days);
        const nextDay = new Date(targetDate);
        nextDay.setDate(nextDay.getDate() + 1);

        // Find licenses WITHOUT auto-renewal that expire in this window
        const licensesToRemind = await License.find({
          "autoRenew.enabled": { $ne: true },
          status: "active",
          endDate: {
            $gte: targetDate,
            $lt: nextDay,
          },
          isDirectPurchase: true,
          [`renewalNotification.${window.days}DaysSent`]: { $ne: true },
        })
          .populate("ownerUserId", "email name")
          .populate("licenseTypeId", "name price")
          .populate("productId", "name");

        logger.info(`\n📋 Found ${licensesToRemind.length} licenses expiring in ${window.label}`);

        for (const license of licensesToRemind) {
          try {
            logger.info(`📧 Sending ${window.label} expiry reminder for license: ${license._id}`);

            // ✅ Send expiry reminder email
            await sendLicenseExpiryReminder({
              to: license.ownerUserId.email,
              userName: license.ownerUserId.name || "Customer",
              productName: license.productId.name,
              licenseKey: license.licenseKey,
              expiryDate: license.endDate,
              daysRemaining: window.days,
            });

            // Mark as reminded
            if (!license.renewalNotification) {
              license.renewalNotification = {};
            }
            license.renewalNotification[`${window.days}DaysSent`] = true;
            license.renewalNotification[`${window.days}DaysSentAt`] = now;
            await license.save({ validateModifiedOnly: true });

            totalSent++;
            logger.info(`✅ Expiry reminder sent`);
          } catch (error) {
            totalFailed++;
            logger.error(`❌ Failed to send expiry reminder: ${error.message}`);
          }
        }
      }

      logger.info("\n📊 EXPIRY REMINDER SUMMARY:");
      logger.info(`   Total sent: ${totalSent}`);
      logger.info(`   Total failed: ${totalFailed}`);
      logger.info("============================================\n");
    } catch (error) {
      logger.error("❌ EXPIRY REMINDER CRON ERROR:", error);
    }
  }, { name: "renewal-expiry-reminders", description: "Renewal reminders for licenses without auto-renew (9 AM)" });

  logger.info("🕒 Expiry reminder cron scheduled (daily at 9 AM)");
};

// ============================================================================
// INITIALIZE ALL RENEWAL CRONS
// ============================================================================
export const initializeRenewalCrons = () => {
  logger.info("\n🚀 Initializing renewal crons...");
  
  startAutoRenewalCron();
  startAutoRenewalReminderCron();
 // startExpiryReminderCron();
  
  logger.info("✅ All renewal crons initialized\n");
};

export default {
  startAutoRenewalCron,
  startAutoRenewalReminderCron,
  startExpiryReminderCron,
  initializeRenewalCrons,
};