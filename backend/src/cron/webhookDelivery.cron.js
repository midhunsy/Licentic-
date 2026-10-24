import cron from "../utils/lockedCron.js"; // node-cron with a cross-instance lock
import logger from "../config/logger.config.js";
import { processWebhookDeliveries } from "../services/webhook.service.js";

// Retries webhook deliveries whose first attempt failed (every minute)
export const startWebhookDeliveryCron = () => {
  cron.schedule(
    "* * * * *",
    async () => {
      const stats = await processWebhookDeliveries();
      if (stats.sent || stats.failed || stats.retrying) logger.info("Webhook retries processed", stats);
    },
    { name: "webhook-delivery", description: "Retries webhook deliveries with backoff",  lockTtlMs: 5 * 60 * 1000 }
  );
  logger.info("Webhook delivery cron scheduled (every minute)");
};
