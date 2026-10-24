import express from "express";
import { generateDailySummary } from "../cron/dailySummary.cron.js";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import DailySummary from "../models/dailySummary.model.js";
import logger from "../config/logger.config.js";
import EmailOutbox from "../models/emailOutbox.model.js";
import Transaction from "../models/transaction.model.js";
import { JobLock, runExclusive } from "../utils/jobLock.js";
import { listJobs, runJob } from "../utils/lockedCron.js";
import mongoose from "mongoose";
import License from "../models/license.model.js";
import ApiError from "../utils/ApiError.js";
import { runAutoRenewals } from "../cron/renewal.cron.js";
import { processAutoRenewalForLicense } from "../services/renewal.service.js";
import { processEmailOutbox } from "../services/email/transporter.js";
import { recordAudit } from "../services/audit.service.js";

const router = express.Router();

// ==========================================
// DAILY SUMMARY ROUTES
// ==========================================

/**
 * @route   POST /api/admin/daily-summary/generate
 * @desc    Manually trigger daily summary generation
 * @access  Admin only
 */
router.post(
  "/daily-summary/generate",
  protect,
  restrictTo("admin"),
  async (req, res) => {
    try {
      logger.info("📊 Manual daily summary generation triggered by admin");
      
      const summary = await generateDailySummary();
      
      res.status(200).json({
        success: true,
        message: "Daily summary generated and email sent successfully",
        data: {
          date: new Date().toDateString(),
          totalActive: summary.totalActive,
          totalExpired: summary.totalExpired,
          dailyRevenue: summary.dailyRevenue,
          expiringIn7Days: summary.expiringIn7Days,
        },
      });
    } catch (error) {
      logger.error("❌ Manual daily summary generation failed:", error);
      
      res.status(500).json({
        success: false,
        message: "Failed to generate daily summary",
        error: error.message,
      });
    }
  }
);

/**
 * @route   GET /api/admin/daily-summary/history
 * @desc    Get historical daily summaries
 * @access  Admin only
 */
router.get(
  "/daily-summary/history",
  protect,
  restrictTo("admin"),
  async (req, res) => {
    try {
      const { days = 7 } = req.query;
      
      const summaries = await DailySummary.getTrend(parseInt(days));
      
      res.status(200).json({
        success: true,
        count: summaries.length,
        days: parseInt(days),
        data: summaries,
      });
    } catch (error) {
      logger.error("❌ Failed to fetch summary history:", error);
      
      res.status(500).json({
        success: false,
        message: "Failed to fetch summary history",
        error: error.message,
      });
    }
  }
);

/**
 * @route   GET /api/admin/daily-summary/latest
 * @desc    Get the latest daily summary
 * @access  Admin only
 */
router.get(
  "/daily-summary/latest",
  protect,
  restrictTo("admin"),
  async (req, res) => {
    try {
      const summary = await DailySummary.getLatest();
      
      if (!summary) {
        return res.status(404).json({
          success: false,
          message: "No summary found",
        });
      }
      
      res.status(200).json({
        success: true,
        data: summary,
      });
    } catch (error) {
      logger.error("❌ Failed to fetch latest summary:", error);
      
      res.status(500).json({
        success: false,
        message: "Failed to fetch latest summary",
        error: error.message,
      });
    }
  }
);

/**
 * @route   GET /api/admin/daily-summary/weekly
 * @desc    Get weekly summary aggregation
 * @access  Admin only
 */
router.get(
  "/daily-summary/weekly",
  protect,
  restrictTo("admin"),
  async (req, res) => {
    try {
      const weeklySummary = await DailySummary.getWeeklySummary();
      
      if (!weeklySummary) {
        return res.status(404).json({
          success: false,
          message: "No weekly data available",
        });
      }
      
      res.status(200).json({
        success: true,
        data: weeklySummary,
      });
    } catch (error) {
      logger.error("❌ Failed to fetch weekly summary:", error);
      
      res.status(500).json({
        success: false,
        message: "Failed to fetch weekly summary",
        error: error.message,
      });
    }
  }
);

/**
 * @route   GET /api/admin/daily-summary/monthly
 * @desc    Get monthly summary aggregation
 * @access  Admin only
 */
router.get(
  "/daily-summary/monthly",
  protect,
  restrictTo("admin"),
  async (req, res) => {
    try {
      const monthlySummary = await DailySummary.getMonthlySummary();
      
      if (!monthlySummary) {
        return res.status(404).json({
          success: false,
          message: "No monthly data available",
        });
      }
      
      res.status(200).json({
        success: true,
        data: monthlySummary,
      });
    } catch (error) {
      logger.error("❌ Failed to fetch monthly summary:", error);
      
      res.status(500).json({
        success: false,
        message: "Failed to fetch monthly summary",
        error: error.message,
      });
    }
  }
);

/**
 * @route   POST /api/admin/daily-summary/retry-email/:date
 * @desc    Retry sending email for a specific date
 * @access  Admin only
 */
router.post(
  "/daily-summary/retry-email/:date",
  protect,
  restrictTo("admin"),
  async (req, res) => {
    try {
      const date = new Date(req.params.date);
      date.setHours(0, 0, 0, 0);
      
      if (isNaN(date)) {
        return res.status(400).json({
          success: false,
          message: "Invalid date format. Use YYYY-MM-DD",
        });
      }
      
      const summary = await DailySummary.findOne({ date });
      
      if (!summary) {
        return res.status(404).json({
          success: false,
          message: "Summary not found for this date",
        });
      }
      
      // Import email service dynamically
      const { sendDailySummaryEmail } = await import("../services/email/email.service.js");
      
      const result = await sendDailySummaryEmail(summary.metrics, date);
      
      // Update summary to mark email as sent
      await DailySummary.markEmailSent(date, result.recipients);
      
      res.status(200).json({
        success: true,
        message: "Email sent successfully",
        data: result,
      });
    } catch (error) {
      logger.error("❌ Failed to retry email:", error);
      
      res.status(500).json({
        success: false,
        message: "Failed to send email",
        error: error.message,
      });
    }
  }
);

/**
 * @route   GET /api/admin/daily-summary/unsent
 * @desc    Get summaries where email was not sent
 * @access  Admin only
 */
router.get(
  "/daily-summary/unsent",
  protect,
  restrictTo("admin"),
  async (req, res) => {
    try {
      const unsentSummaries = await DailySummary.getUnsentEmails();
      
      res.status(200).json({
        success: true,
        count: unsentSummaries.length,
        data: unsentSummaries,
      });
    } catch (error) {
      logger.error("❌ Failed to fetch unsent summaries:", error);
      
      res.status(500).json({
        success: false,
        message: "Failed to fetch unsent summaries",
        error: error.message,
      });
    }
  }
);

/**
 * @route   GET /api/admin/system-status
 * @desc    Operational health: email outbox, cron job runs, payments needing manual action
 * @access  Admin only
 */
router.get("/system-status", protect, restrictTo("admin"), async (req, res, next) => {
  try {
    const [outboxCounts, outboxProblems, jobs, unfulfilled] = await Promise.all([
      EmailOutbox.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      EmailOutbox.find({ status: { $in: ["pending", "failed"] } })
        .select("to subject status attempts lastError nextAttemptAt createdAt")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      JobLock.find().sort({ _id: 1 }).lean(),
      Transaction.find({ failureReason: /^PAID_NOT_FULFILLED/ })
        .select("orderId transactionId amount failureReason userId tenantId createdAt")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      emailOutbox: {
        counts: Object.fromEntries(outboxCounts.map((c) => [c._id, c.count])),
        recentProblems: outboxProblems,
      },
      cronJobs: jobs.map((j) => ({
        name: j._id,
        running: j.lockedUntil > new Date(),
        lastStartedAt: j.lastStartedAt,
        lastFinishedAt: j.lastFinishedAt,
        lastError: j.lastError,
      })),
      paidNotFulfilled: { count: unfulfilled.length, transactions: unfulfilled },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/admin/jobs/:job/run
 * @desc    Run a background job now instead of waiting for its schedule.
 *          auto-renewal accepts { licenseId } to process one license regardless of its expiry date.
 * @access  Admin only
 */
const JOBS = {
  "auto-renewal": async (req) => {
    const { licenseId } = req.body || {};
    if (!licenseId) return runAutoRenewals();
    if (!mongoose.isValidObjectId(licenseId)) throw new ApiError(400, "Invalid licenseId");
    const license = await License.findById(licenseId).populate("ownerUserId", "email name").populate("licenseTypeId").populate("productId", "name");
    if (!license) throw new ApiError(404, "License not found");
    if (!license.autoRenew?.enabled) throw new ApiError(400, "Auto-renew is off for this license");
    const transaction = await processAutoRenewalForLicense(license);
    return transaction
      ? { transactionId: transaction._id, orderId: transaction.orderId, amount: transaction.amount, chargedSavedCard: transaction.paymentMethod === "saved_card" }
      : { skipped: "A renewal is already in progress for this license" };
  },
  "email-outbox": () => processEmailOutbox(),
};

// GET /api/admin/jobs -> every scheduled job with its schedule (IST by default) and last run
router.get("/jobs", protect, restrictTo("admin"), async (req, res, next) => {
  try {
    const locks = new Map((await JobLock.find().lean()).map((l) => [l._id, l]));
    res.status(200).json({
      success: true,
      jobs: listJobs().map((j) => {
        const lock = locks.get(j.name);
        return { ...j, running: !!lock && lock.lockedUntil > new Date(), lastStartedAt: lock?.lastStartedAt || null, lastFinishedAt: lock?.lastFinishedAt || null, lastError: lock?.lastError || null };
      }),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/jobs/:job/run", protect, restrictTo("admin"), async (req, res, next) => {
  try {
    const special = JOBS[req.params.job];
    const known = listJobs().some((j) => j.name === req.params.job);
    if (!special && !known) throw new ApiError(404, `Unknown job. Available: ${listJobs().map((j) => j.name).join(", ")}`);
    // Same lease as the schedule, so a manual run never overlaps the cron
    const result = special
      ? req.body?.licenseId ? await special(req) : await runExclusive(req.params.job, () => special(req))
      : await runJob(req.params.job);
    await recordAudit({ action: "job.run", entityType: "job", meta: { job: req.params.job, licenseId: req.body?.licenseId || null }, req });
    res.status(200).json({ success: true, job: req.params.job, result: result ?? { skipped: "Already running" } });
  } catch (error) {
    next(error);
  }
});

export default router;