import mongoose from "mongoose";

const dailySummarySchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: true,
      unique: true,
      index: true,
    },
    metrics: {
      // License Status
      totalActive: { type: Number, default: 0 },
      totalExpired: { type: Number, default: 0 },
      totalSuspended: { type: Number, default: 0 },
      totalQueued: { type: Number, default: 0 },
      totalRevoked: { type: Number, default: 0 },
      expiringToday: { type: Number, default: 0 },
      expiringIn7Days: { type: Number, default: 0 },
      expiringIn30Days: { type: Number, default: 0 },
      newLicensesLast24h: { type: Number, default: 0 },
      revokedLast24h: { type: Number, default: 0 },
      
      // Breakdowns
      byType: [
        {
          _id: String,
          count: Number,
        },
      ],
      byProduct: [
        {
          _id: String,
          count: Number,
        },
      ],
      byBillingPeriod: [
        {
          _id: String,
          count: Number,
        },
      ],
      
      // Details
      expiredYesterday: [
        {
          licenseKey: String,
          ownerUserId: {
            name: String,
            email: String,
          },
          licenseTypeId: {
            name: String,
          },
          productId: {
            name: String,
          },
          endDate: Date,
          status: String,
        },
      ],
      expiringSoonDetails: [
        {
          licenseKey: String,
          ownerUserId: {
            name: String,
            email: String,
          },
          licenseTypeId: {
            name: String,
          },
          productId: {
            name: String,
          },
          endDate: Date,
          billingPeriod: String,
        },
      ],
      
      // User Statistics
      totalUsers: { type: Number, default: 0 },
      usersByRole: [
        {
          _id: String,
          count: Number,
        },
      ],
      newUsersLast24h: { type: Number, default: 0 },
      
      // Revenue
      dailyRevenue: { type: Number, default: 0 },
      dailyTransactions: { type: Number, default: 0 },
      avgTransactionValue: { type: Number, default: 0 },
      potentialRevenueLoss: { type: Number, default: 0 },
      
      // Upgrades & Renewals
      upgradesLast24h: { type: Number, default: 0 },
      renewalsLast24h: { type: Number, default: 0 },
      
      // Direct vs Allocated
      directPurchases: { type: Number, default: 0 },
      allocatedLicenses: { type: Number, default: 0 },
      
      // Suspension
      pendingSuspensionRequests: { type: Number, default: 0 },
      pendingReactivationRequests: { type: Number, default: 0 },
      suspensionsYesterday: { type: Number, default: 0 },
      reactivationsYesterday: { type: Number, default: 0 },
      
      // Transactions
      transactionsByStatus: [
        {
          _id: String,
          count: Number,
        },
      ],
      failedTransactions: { type: Number, default: 0 },
      
      // Utilization
      totalLicenses: { type: Number, default: 0 },
      utilizationRate: { type: Number, default: 0 },
      
      // Auto-Renew
      autoRenewEnabled: { type: Number, default: 0 },
      autoRenewDisabled: { type: Number, default: 0 },
      
      // Customer
      customerLicenses: { type: Number, default: 0 },
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
    emailSent: {
      type: Boolean,
      default: false,
    },
    emailSentAt: {
      type: Date,
      default: null,
    },
    emailRecipients: {
      type: [String],
      default: [],
    },
    emailError: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for better query performance
dailySummarySchema.index({ date: -1 });
dailySummarySchema.index({ emailSent: 1 });
dailySummarySchema.index({ createdAt: -1 });

// ==========================================
// STATIC METHODS
// ==========================================

/**
 * Get summary trend for the last N days
 * @param {Number} days - Number of days to look back (default: 7)
 * @returns {Promise<Array>} Array of daily summaries
 */
dailySummarySchema.statics.getTrend = async function (days = 7) {
  const endDate = new Date();
  endDate.setHours(0, 0, 0, 0);

  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - days);

  return this.find({
    date: { $gte: startDate, $lt: endDate },
  })
    .sort({ date: -1 })
    .lean();
};

/**
 * Compare metrics between two dates
 * @param {Date} date1 - First date to compare
 * @param {Date} date2 - Second date to compare
 * @returns {Promise<Object|null>} Comparison object or null
 */
dailySummarySchema.statics.compareMetrics = async function (date1, date2) {
  const summary1 = await this.findOne({ date: date1 }).lean();
  const summary2 = await this.findOne({ date: date2 }).lean();

  if (!summary1 || !summary2) {
    return null;
  }

  const calculateChange = (val1, val2) => {
    if (val2 === 0) return val1 > 0 ? 100 : 0;
    return (((val1 - val2) / val2) * 100).toFixed(2);
  };

  return {
    date1: date1,
    date2: date2,
    summary1Metrics: {
      totalActive: summary1.metrics.totalActive,
      totalExpired: summary1.metrics.totalExpired,
      newLicenses: summary1.metrics.newLicensesLast24h,
      revenue: summary1.metrics.dailyRevenue,
      totalUsers: summary1.metrics.totalUsers,
    },
    summary2Metrics: {
      totalActive: summary2.metrics.totalActive,
      totalExpired: summary2.metrics.totalExpired,
      newLicenses: summary2.metrics.newLicensesLast24h,
      revenue: summary2.metrics.dailyRevenue,
      totalUsers: summary2.metrics.totalUsers,
    },
    differences: {
      totalActive: summary1.metrics.totalActive - summary2.metrics.totalActive,
      totalExpired: summary1.metrics.totalExpired - summary2.metrics.totalExpired,
      newLicenses: summary1.metrics.newLicensesLast24h - summary2.metrics.newLicensesLast24h,
      revenue: summary1.metrics.dailyRevenue - summary2.metrics.dailyRevenue,
      totalUsers: summary1.metrics.totalUsers - summary2.metrics.totalUsers,
    },
    percentageChanges: {
      totalActive: calculateChange(summary1.metrics.totalActive, summary2.metrics.totalActive),
      totalExpired: calculateChange(summary1.metrics.totalExpired, summary2.metrics.totalExpired),
      newLicenses: calculateChange(summary1.metrics.newLicensesLast24h, summary2.metrics.newLicensesLast24h),
      revenue: calculateChange(summary1.metrics.dailyRevenue, summary2.metrics.dailyRevenue),
      totalUsers: calculateChange(summary1.metrics.totalUsers, summary2.metrics.totalUsers),
    },
  };
};

/**
 * Get weekly summary aggregation
 * @returns {Promise<Object|null>} Weekly summary or null
 */
dailySummarySchema.statics.getWeeklySummary = async function () {
  const endDate = new Date();
  endDate.setHours(0, 0, 0, 0);

  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - 7);

  const summaries = await this.find({
    date: { $gte: startDate, $lt: endDate },
  })
    .sort({ date: 1 })
    .lean();

  if (summaries.length === 0) return null;

  // Aggregate weekly totals
  const weeklyTotal = summaries.reduce(
    (acc, summary) => {
      acc.totalRevenue += summary.metrics.dailyRevenue || 0;
      acc.totalTransactions += summary.metrics.dailyTransactions || 0;
      acc.totalNewLicenses += summary.metrics.newLicensesLast24h || 0;
      acc.totalNewUsers += summary.metrics.newUsersLast24h || 0;
      acc.totalUpgrades += summary.metrics.upgradesLast24h || 0;
      acc.totalRenewals += summary.metrics.renewalsLast24h || 0;
      acc.totalFailedTransactions += summary.metrics.failedTransactions || 0;
      return acc;
    },
    {
      totalRevenue: 0,
      totalTransactions: 0,
      totalNewLicenses: 0,
      totalNewUsers: 0,
      totalUpgrades: 0,
      totalRenewals: 0,
      totalFailedTransactions: 0,
    }
  );

  return {
    period: { start: startDate, end: endDate },
    dailySummaries: summaries,
    weeklyTotals: weeklyTotal,
    averages: {
      dailyRevenue: (weeklyTotal.totalRevenue / summaries.length).toFixed(2),
      dailyTransactions: Math.round(weeklyTotal.totalTransactions / summaries.length),
      dailyNewLicenses: Math.round(weeklyTotal.totalNewLicenses / summaries.length),
      dailyNewUsers: Math.round(weeklyTotal.totalNewUsers / summaries.length),
    },
  };
};

/**
 * Get monthly summary aggregation
 * @returns {Promise<Object|null>} Monthly summary or null
 */
dailySummarySchema.statics.getMonthlySummary = async function () {
  const endDate = new Date();
  endDate.setHours(0, 0, 0, 0);

  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - 30);

  const summaries = await this.find({
    date: { $gte: startDate, $lt: endDate },
  })
    .sort({ date: 1 })
    .lean();

  if (summaries.length === 0) return null;

  // Aggregate monthly totals
  const monthlyTotal = summaries.reduce(
    (acc, summary) => {
      acc.totalRevenue += summary.metrics.dailyRevenue || 0;
      acc.totalTransactions += summary.metrics.dailyTransactions || 0;
      acc.totalNewLicenses += summary.metrics.newLicensesLast24h || 0;
      acc.totalNewUsers += summary.metrics.newUsersLast24h || 0;
      acc.totalUpgrades += summary.metrics.upgradesLast24h || 0;
      acc.totalRenewals += summary.metrics.renewalsLast24h || 0;
      return acc;
    },
    {
      totalRevenue: 0,
      totalTransactions: 0,
      totalNewLicenses: 0,
      totalNewUsers: 0,
      totalUpgrades: 0,
      totalRenewals: 0,
    }
  );

  return {
    period: { start: startDate, end: endDate },
    dailySummaries: summaries,
    monthlyTotals: monthlyTotal,
    averages: {
      dailyRevenue: (monthlyTotal.totalRevenue / summaries.length).toFixed(2),
      dailyTransactions: Math.round(monthlyTotal.totalTransactions / summaries.length),
      dailyNewLicenses: Math.round(monthlyTotal.totalNewLicenses / summaries.length),
      dailyNewUsers: Math.round(monthlyTotal.totalNewUsers / summaries.length),
    },
  };
};

/**
 * Get the latest summary
 * @returns {Promise<Object|null>} Latest summary or null
 */
dailySummarySchema.statics.getLatest = async function () {
  return this.findOne().sort({ date: -1 }).lean();
};

/**
 * Get summaries where email was not sent
 * @returns {Promise<Array>} Array of summaries with unsent emails
 */
dailySummarySchema.statics.getUnsentEmails = async function () {
  return this.find({
    emailSent: false,
  })
    .sort({ date: -1 })
    .limit(10)
    .lean();
};

/**
 * Mark email as sent for a specific date
 * @param {Date} date - Date of the summary
 * @param {Array<String>} recipients - Email recipients
 * @returns {Promise<Object>} Updated summary
 */
dailySummarySchema.statics.markEmailSent = async function (date, recipients = []) {
  return this.findOneAndUpdate(
    { date: date },
    {
      emailSent: true,
      emailSentAt: new Date(),
      emailRecipients: recipients,
      emailError: null,
    },
    { new: true }
  );
};

/**
 * Mark email as failed for a specific date
 * @param {Date} date - Date of the summary
 * @param {String} error - Error message
 * @returns {Promise<Object>} Updated summary
 */
dailySummarySchema.statics.markEmailFailed = async function (date, error) {
  return this.findOneAndUpdate(
    { date: date },
    {
      emailSent: false,
      emailError: error,
    },
    { new: true }
  );
};

// ==========================================
// INSTANCE METHODS
// ==========================================

/**
 * Get critical alerts from this summary
 * @returns {Array<String>} Array of alert messages
 */
dailySummarySchema.methods.getCriticalAlerts = function () {
  const alerts = [];

  if (this.metrics.expiringToday > 0) {
    alerts.push({
      level: 'critical',
      message: `${this.metrics.expiringToday} license(s) expiring TODAY`,
      icon: '⚠️',
    });
  }

  if (this.metrics.expiredYesterday && this.metrics.expiredYesterday.length > 0) {
    alerts.push({
      level: 'critical',
      message: `${this.metrics.expiredYesterday.length} license(s) expired YESTERDAY`,
      icon: '🔴',
    });
  }

  if (this.metrics.pendingSuspensionRequests > 0) {
    alerts.push({
      level: 'warning',
      message: `${this.metrics.pendingSuspensionRequests} pending suspension request(s)`,
      icon: '⏸️',
    });
  }

  if (this.metrics.pendingReactivationRequests > 0) {
    alerts.push({
      level: 'warning',
      message: `${this.metrics.pendingReactivationRequests} pending reactivation request(s)`,
      icon: '▶️',
    });
  }

  if (this.metrics.failedTransactions > 0) {
    alerts.push({
      level: 'warning',
      message: `${this.metrics.failedTransactions} failed transaction(s) yesterday`,
      icon: '❌',
    });
  }

  if (this.metrics.expiringIn7Days > 10) {
    alerts.push({
      level: 'info',
      message: `${this.metrics.expiringIn7Days} licenses expiring in next 7 days`,
      icon: '📅',
    });
  }

  return alerts;
};

/**
 * Check if this summary is healthy (no critical issues)
 * @returns {Boolean} True if healthy
 */
dailySummarySchema.methods.isHealthy = function () {
  const alerts = this.getCriticalAlerts();
  const criticalAlerts = alerts.filter(a => a.level === 'critical');
  return criticalAlerts.length === 0;
};

const DailySummary = mongoose.model("DailySummary", dailySummarySchema);

export default DailySummary;