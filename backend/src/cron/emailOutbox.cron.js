import cron from "../utils/lockedCron.js"; // node-cron with a cross-instance lock
import logger from "../config/logger.config.js";
import { processEmailOutbox } from "../services/email/transporter.js";

// Retries emails whose first delivery failed (every minute)
export const startEmailOutboxCron = () => {
  cron.schedule(
    "* * * * *",
    async () => {
      const result = await processEmailOutbox();
      if (result.sent || result.retried || result.failed) {
        logger.info("Email outbox processed", result);
      }
    },
    { name: "email-outbox", description: "Retries emails whose first delivery failed",  lockTtlMs: 5 * 60 * 1000 }
  );
  logger.info("Email outbox cron scheduled (every minute)");
};
