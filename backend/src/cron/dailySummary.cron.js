import cron from "../utils/lockedCron.js"; // node-cron with a cross-instance lock
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import LicenseType from "../models/licenseType.model.js";
import Product from "../models/product.model.js";
import Transaction from "../models/transaction.model.js";
import DailySummary from "../models/dailySummary.model.js";
import SuspensionRequest from "../models/suspensionRequest.model.js";
import { sendDailySummaryEmail } from "../services/email/email.service.js";
import logger from "../config/logger.config.js";

/**
 * Daily Summary Cron Job
 * Runs every day at 6:00 PM (configurable)
 * Generates comprehensive daily summary and sends email to admins
 */

export const startDailySummaryCron = () => {
  // Run daily at 6:00 PM (Asia/Kolkata timezone)
  cron.schedule(
    "00 18 * * *",
    async () => {
      try {
        logger.info("📊 Running daily summary cron job...");

        const summary = await generateDailySummary();

        logger.info("✅ Daily summary completed successfully");
      } catch (error) {
        logger.error("❌ Daily summary cron failed:", error);
      }
    },
    { name: "daily-summary", description: "Daily summary email to platform admins (6 PM)",
      timezone: process.env.TIMEZONE || "Asia/Kolkata",
    }
  );

  logger.info("📅 Daily summary cron job scheduled (daily at 6:00 PM)");
};

/**
 * Generate daily summary metrics and send email
 * Can be called manually or by cron
 */
export const generateDailySummary = async () => {
  const startTime = Date.now(); // ADDED: Performance tracking
  
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const next7Days = new Date(today);
    next7Days.setDate(next7Days.getDate() + 7);

    const next30Days = new Date(today);
    next30Days.setDate(next30Days.getDate() + 30);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    logger.info(`📊 Collecting metrics for ${today.toDateString()}...`);

    // Collect all metrics
    const metrics = await collectMetrics(
      today,
      tomorrow,
      next7Days,
      next30Days,
      yesterday
    );

    const metricsTime = Date.now();
    logger.info(`⏱️ Metrics collection took ${metricsTime - startTime}ms`);

    // Save to database
    await saveSummaryToDatabase(metrics, today);

    const saveTime = Date.now();
    logger.info(`⏱️ Database save took ${saveTime - metricsTime}ms`);

    // Send email to admins with retry logic
    await sendDailySummaryEmailWithRetry(metrics, today);

    const emailTime = Date.now();
    logger.info(`⏱️ Email sending took ${emailTime - saveTime}ms`);
    logger.info(`⏱️ Total execution time: ${emailTime - startTime}ms`);

    return metrics;
  } catch (error) {
    logger.error("Error generating daily summary:", error);
    throw error;
  }
};

/**
 * Send email with retry logic
 */
async function sendDailySummaryEmailWithRetry(metrics, date, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      logger.info(`📧 Email attempt ${attempt}/${maxRetries}...`);
      await sendDailySummaryEmail(metrics, date);
      
      // Update the summary record to mark email as sent
      await DailySummary.findOneAndUpdate(
        { date: date },
        { 
          emailSent: true, 
          emailSentAt: new Date(),
          emailRecipients: process.env.ADMIN_EMAILS?.split(',').map(e => e.trim()) || []
        }
      );
      
      logger.info(`✅ Email sent successfully on attempt ${attempt}`);
      return;
    } catch (error) {
      logger.error(`❌ Email attempt ${attempt} failed:`, error.message);
      
      if (attempt === maxRetries) {
        logger.error(`❌ All ${maxRetries} email attempts failed`);
        throw error;
      }
      
      // Wait before retry (exponential backoff)
      const waitTime = 1000 * Math.pow(2, attempt - 1);
      logger.info(`⏳ Waiting ${waitTime}ms before retry...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }
}

/**
 * Collect all metrics for daily summary
 */
async function collectMetrics(today, tomorrow, next7Days, next30Days, yesterday) {
  const metrics = {};

  try {
    // ==========================================
    // LICENSE STATUS OVERVIEW
    // ==========================================

    metrics.totalActive = await License.countDocuments({
      status: "active",
      endDate: { $gte: today },
    });

    metrics.totalExpired = await License.countDocuments({
      status: "expired",
    });

    metrics.totalSuspended = await License.countDocuments({
      status: "suspended",
    });

    metrics.totalQueued = await License.countDocuments({
      status: "queued",
    });

    metrics.totalRevoked = await License.countDocuments({
      status: "revoked",
    });

    metrics.expiringToday = await License.countDocuments({
      endDate: { $gte: today, $lt: tomorrow },
      status: "active",
    });

    metrics.expiringIn7Days = await License.countDocuments({
      endDate: { $gte: today, $lt: next7Days },
      status: "active",
    });

    metrics.expiringIn30Days = await License.countDocuments({
      endDate: { $gte: today, $lt: next30Days },
      status: "active",
    });

    metrics.newLicensesLast24h = await License.countDocuments({
      createdAt: { $gte: yesterday, $lt: today },
    });

    metrics.revokedLast24h = await License.countDocuments({
      status: "revoked",
      revokedAt: { $gte: yesterday, $lt: today },
    });

    // FIXED: Expired yesterday - removed status filter
    // This finds licenses that ended yesterday (regardless of when status was updated)
    metrics.expiredYesterday = await License.find({
      endDate: { $gte: yesterday, $lt: today },
    })
      .populate("ownerUserId", "name email")
      .populate("licenseTypeId", "name")
      .populate("productId", "name")
      .select("licenseKey endDate status")
      .lean();

    // ==========================================
    // LICENSE TYPE BREAKDOWN
    // ==========================================

    metrics.byType = await License.aggregate([
      { $match: { status: "active" } },
      {
        $lookup: {
          from: "licensetypes",
          localField: "licenseTypeId",
          foreignField: "_id",
          as: "licenseType",
        },
      },
      { $unwind: "$licenseType" },
      {
        $group: {
          _id: "$licenseType.name",
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } }, // ADDED: Sort by count descending
    ]);

    // ==========================================
    // PRODUCT-WISE BREAKDOWN
    // ==========================================

    metrics.byProduct = await License.aggregate([
      { $match: { status: "active" } },
      {
        $lookup: {
          from: "products",
          localField: "productId",
          foreignField: "_id",
          as: "product",
        },
      },
      { $unwind: "$product" },
      {
        $group: {
          _id: "$product.name",
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } }, // ADDED: Sort by count descending
    ]);

    // ==========================================
    // BILLING PERIOD BREAKDOWN
    // ==========================================

    metrics.byBillingPeriod = await License.aggregate([
      { $match: { status: "active" } },
      {
        $group: {
          _id: "$billingPeriod",
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } }, // ADDED: Sort by count descending
    ]);

    // ==========================================
    // EXPIRING SOON DETAILS
    // ==========================================

    metrics.expiringSoonDetails = await License.find({
      endDate: { $gte: today, $lt: next7Days },
      status: "active",
    })
      .populate("ownerUserId", "name email")
      .populate("licenseTypeId", "name")
      .populate("productId", "name")
      .select("licenseKey endDate billingPeriod")
      .sort({ endDate: 1 })
      .limit(20)
      .lean();

    // ==========================================
    // USER STATISTICS
    // ==========================================

    metrics.totalUsers = await User.countDocuments({
      isDeleted: false,
      isActive: true,
    });

    metrics.usersByRole = await User.aggregate([
      { $match: { isDeleted: false, isActive: true } },
      {
        $group: {
          _id: "$role",
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } }, // ADDED: Sort by count descending
    ]);

    metrics.newUsersLast24h = await User.countDocuments({
      createdAt: { $gte: yesterday, $lt: today },
      isDeleted: false,
    });

    // ==========================================
    // REVENUE METRICS
    // ==========================================

    const revenueData = await Transaction.aggregate([
      {
        $match: {
          createdAt: { $gte: yesterday, $lt: today },
          // Paid purchases settle as PAYMENT_VERIFIED, renewals as SUCCESS; free plans are ₹0
          status: { $in: ["SUCCESS", "PAYMENT_VERIFIED"] },
          amount: { $gt: 0 },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$amount" },
          totalTransactions: { $sum: 1 },
          avgTransaction: { $avg: "$amount" },
        },
      },
    ]);

    metrics.dailyRevenue = revenueData.length > 0 ? revenueData[0].totalRevenue : 0;
    metrics.dailyTransactions = revenueData.length > 0 ? revenueData[0].totalTransactions : 0;
    metrics.avgTransactionValue = revenueData.length > 0 ? revenueData[0].avgTransaction : 0;

    const expiringRevenue = await License.aggregate([
      {
        $match: {
          endDate: { $gte: today, $lt: next7Days },
          status: "active",
        },
      },
      {
        $group: {
          _id: null,
          potentialLoss: { $sum: "$priceSnapshot.finalAmount" },
        },
      },
    ]);

    metrics.potentialRevenueLoss = expiringRevenue.length > 0 ? expiringRevenue[0].potentialLoss : 0;

    // ==========================================
    // UPGRADE & RENEWAL METRICS
    // ==========================================

    metrics.upgradesLast24h = await License.countDocuments({
      isUpgrade: true,
      createdAt: { $gte: yesterday, $lt: today },
    });

    metrics.renewalsLast24h = await License.countDocuments({
      isRenewal: true,
      createdAt: { $gte: yesterday, $lt: today },
    });

    // ==========================================
    // DIRECT PURCHASE vs ALLOCATED
    // ==========================================

    metrics.directPurchases = await License.countDocuments({
      isDirectPurchase: true,
      status: "active",
    });

    metrics.allocatedLicenses = await License.countDocuments({
      isDirectPurchase: false,
      status: "active",
      parentLicenseId: { $ne: null },
    });

    // ==========================================
    // SUSPENSION & REQUESTS
    // ==========================================

    metrics.pendingSuspensionRequests = await SuspensionRequest.countDocuments({
      status: "pending",
      requestType: "suspension",
    });

    metrics.pendingReactivationRequests = await SuspensionRequest.countDocuments({
      status: "pending",
      requestType: "reactivation",
    });

    metrics.suspensionsYesterday = await License.countDocuments({
      status: "suspended",
      suspendedAt: { $gte: yesterday, $lt: today },
    });

    metrics.reactivationsYesterday = await License.countDocuments({
      reactivatedAt: { $gte: yesterday, $lt: today },
    });

    // ==========================================
    // TRANSACTION METRICS
    // ==========================================

    metrics.transactionsByStatus = await Transaction.aggregate([
      {
        $match: {
          createdAt: { $gte: yesterday, $lt: today },
        },
      },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } }, // ADDED: Sort by count descending
    ]);

    metrics.failedTransactions = await Transaction.countDocuments({
      status: "FAILED",
      createdAt: { $gte: yesterday, $lt: today },
    });

    // ==========================================
    // UTILIZATION RATE
    // ==========================================

    metrics.totalLicenses = await License.countDocuments();
    metrics.utilizationRate =
      metrics.totalLicenses > 0
        ? ((metrics.totalActive / metrics.totalLicenses) * 100).toFixed(2)
        : 0;

    // ==========================================
    // AUTO-RENEW STATUS
    // ==========================================

    metrics.autoRenewEnabled = await License.countDocuments({
      status: "active",
      "autoRenew.enabled": true,
    });

    metrics.autoRenewDisabled = await License.countDocuments({
      status: "active",
      "autoRenew.enabled": false,
    });

    // ==========================================
    // CUSTOMER ALLOCATIONS
    // ==========================================

    metrics.customerLicenses = await License.countDocuments({
      totalUnits: 1,
      status: { $in: ["active", "queued"] },
    });

    logger.info("✅ All metrics collected successfully");
    return metrics;
  } catch (error) {
    logger.error("❌ Error collecting metrics:", error);
    throw error;
  }
}

/**
 * Save summary to database
 */
async function saveSummaryToDatabase(metrics, date) {
  try {
    // Use findOneAndUpdate with upsert to avoid duplicate key errors
    const summary = await DailySummary.findOneAndUpdate(
      { date: date },
      {
        date: date,
        metrics: metrics,
        generatedAt: new Date(),
        emailSent: false, // Will be updated after email is sent
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      }
    );

    logger.info("✅ Summary saved to database");
    return summary;
  } catch (error) {
    logger.error("❌ Error saving summary to database:", error);
    throw error; // CHANGED: Throw error instead of just logging
  }
}