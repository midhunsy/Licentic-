// Registers every scheduled job. With CRON_ENABLED=false they are registered (runnable on
// demand from the admin API) but not scheduled.
import logger from "../config/logger.config.js";
import { startLicenseExpiryCron } from "./licenseExpiry.cron.js";
import { startLicenseActivationCron } from "./licenseActivation.cron.js";
import { startLicenseExpiryReminderCron } from "./licenseExpiryReminder.cron.js";
import { initializeRenewalCrons } from "./renewal.cron.js";
import { startDailySummaryCron } from "./dailySummary.cron.js";
import { startPendingTransactionCleanupCron } from "./pendingTransactionCleanup.cron.js";
import { startUserAnalyticsCron } from "./userAnalytics.cron.js";
import { startEmailOutboxCron } from "./emailOutbox.cron.js";
import { startWebhookDeliveryCron } from "./webhookDelivery.cron.js";

let started = false;

export const startAllCrons = () => {
  if (started) return;
  started = true;
  const jobs = [
    ["License expiry", startLicenseExpiryCron],
    ["License activation", startLicenseActivationCron],
    ["Expiry reminders", startLicenseExpiryReminderCron],
    ["Renewals", initializeRenewalCrons],
    ["Daily summary", startDailySummaryCron],
    ["Pending checkout cleanup", startPendingTransactionCleanupCron],
    ["User analytics", startUserAnalyticsCron],
    ["Email outbox", startEmailOutboxCron],
    ["Webhook delivery", startWebhookDeliveryCron],
  ];
  for (const [label, start] of jobs) {
    try {
      start();
    } catch (error) {
      logger.error(`Could not start the ${label} job`, { error: error.message });
    }
  }
};
