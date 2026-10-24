// cron/pendingTransactionCleanup.cron.js

import cron from "../utils/lockedCron.js"; // node-cron with a cross-instance lock
import Transaction from "../models/transaction.model.js";
import logger from "../utils/logger.js";

/**
 * Pending Transaction Cleanup Cron
 *
 * Runs every 2 hours.
 * Cancels any transaction that has been PENDING for more than 24 hours
 * — these are abandoned checkouts (user opened modal but never paid).
 */

const PENDING_THRESHOLD_HOURS = 24;

async function cleanupPendingTransactions() {
  logger.info("🧹 [PendingCleanup] Starting pending transaction cleanup...");

  try {
    const cutoffTime = new Date(
      Date.now() - PENDING_THRESHOLD_HOURS * 60 * 60 * 1000
    );

    // Stale PENDING transactions (a payment in flight is PROCESSING, never PENDING).
    // If the customer pays one later anyway, the webhook revives it (ABANDONED_CHECKOUT).
    const stalePending = await Transaction.find({
      status: "PENDING",
      createdAt: { $lt: cutoffTime },
    });

    if (stalePending.length === 0) {
      logger.info("✅ [PendingCleanup] No stale pending transactions found.");
      return;
    }

    logger.info(
      `🔍 [PendingCleanup] Found ${stalePending.length} stale pending transaction(s).`
    );

    let cancelled = 0;
    let skipped = 0;

    for (const txn of stalePending) {
      try {
        // Double-check it's still PENDING and not locked
        // (webhook might have picked it up between our find and now)
        // Conditional update: a webhook that locked it meanwhile wins
        const updated = await Transaction.updateOne(
          { _id: txn._id, status: "PENDING" },
          {
            $set: {
              status: "CANCELLED",
              cancelledAt: new Date(),
              failureReason: `ABANDONED_CHECKOUT: not paid within ${PENDING_THRESHOLD_HOURS}h`,
            },
          }
        );

        if (updated.modifiedCount === 0) {
          logger.info(
            `⏭️  [PendingCleanup] Skipping ${txn._id} — already processed.`
          );
          skipped++;
          continue;
        }

        logger.info(`✅ [PendingCleanup] Cancelled transaction: ${txn._id}`, {
          licenseId: txn.licenseId,
          userId: txn.userId,
          amount: txn.amount,
          createdAt: txn.createdAt,
        });

        cancelled++;
      } catch (err) {
        logger.error(
          `❌ [PendingCleanup] Failed to cancel transaction ${txn._id}:`,
          err
        );
      }
    }

    logger.info(
      `🎉 [PendingCleanup] Done. Cancelled: ${cancelled}, Skipped: ${skipped}`
    );
  } catch (err) {
    logger.error("❌ [PendingCleanup] Cleanup job failed:", err);
  }
}

// ── Schedule: every 2 hours ────────────────────────────────────────────────
export function startPendingTransactionCleanupCron() {
  const job = cron.schedule(
    "0 */2 * * *",
    async () => {
      logger.info("⏰ [PendingCleanup] Cron triggered");
      await cleanupPendingTransactions();
    },
    { name: "pending-checkout-cleanup", description: "Cancels checkouts left unpaid for 24 hours",
      scheduled: false,
      timezone: "Asia/Kolkata",
    }
  );
  job.start();
}