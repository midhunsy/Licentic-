import License from "../models/license.model.js";
import User from "../models/user.model.js";
import AlertRead from "../models/alertRead.model.js";
import logger from "../config/logger.config.js";

// ============================================================
// GET /api/alerts/partner-allocations  (COMPANY)
// ============================================================
export const getPartnerAllocations = async (req, res) => {
  try {
    const companyUserId = req.user.userid;
    const page  = parseInt(req.query.page)  || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip  = (page - 1) * limit;

    const customerUsers    = await User.find({ role: "customer" }).select("_id").lean();
    const customerUserIds  = customerUsers.map(u => u._id);

    const customerLicenses = await License.find({ ownerUserId: { $in: customerUserIds } })
      .populate("ownerUserId",   "name email role")
      .populate("licenseTypeId", "name")
      .populate("productId",     "name")
      .sort({ createdAt: -1 })
      .lean();

    const partnerAllocations = [];

    for (const license of customerLicenses) {
      if (!license.parentLicenseId) continue;

      const parentLicense = await License.findById(license.parentLicenseId)
        .populate("ownerUserId", "name email role")
        .lean();

      if (!parentLicense) continue;

      const parentRole = parentLicense.ownerUserId?.role;
      if (!["distributor", "channel_partner"].includes(parentRole)) continue;

      partnerAllocations.push({
        licenseId: license._id,
        customer: {
          name:  license.ownerUserId?.name  || "Unknown",
          email: license.ownerUserId?.email || "",
        },
        allocator: {
          name: parentLicense.ownerUserId?.name || "Unknown",
          role: parentRole,
        },
        product:     license.productId?.name     || license.product || "Unknown",
        licenseType: license.licenseTypeId?.name || "Unknown",
        licenseKey:  license.licenseKey,
        allocatedAt: license.createdAt,
        units:       license.totalUnits || 1,
        status:      license.status,
      });
    }

    const licenseIds  = partnerAllocations.map(a => a.licenseId);
    const readRecords = await AlertRead.find({ licenseId: { $in: licenseIds }, readBy: companyUserId }).lean();
    const readSet     = new Set(readRecords.map(r => String(r.licenseId)));

    const alerts     = partnerAllocations.map(alert => ({ ...alert, isRead: readSet.has(String(alert.licenseId)) }));
    const unreadCount = alerts.filter(a => !a.isRead).length;

    res.status(200).json({
      success: true,
      data:    alerts.slice(skip, skip + limit),
      unreadCount,
      total:      alerts.length,
      page,
      totalPages: Math.ceil(alerts.length / limit),
    });
  } catch (error) {
    logger.error("❌ Failed to get partner allocations:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch alerts" });
  }
};

// ============================================================
// GET /api/alerts/unread-count  (COMPANY)
// ============================================================
export const getUnreadCount = async (req, res) => {
  try {
    const companyUserId   = req.user.userid;
    const customerUsers   = await User.find({ role: "customer" }).select("_id").lean();
    const customerUserIds = customerUsers.map(u => u._id);
    const customerLicenses = await License.find({ ownerUserId: { $in: customerUserIds } }).lean();

    const partnerLicenseIds = [];
    for (const license of customerLicenses) {
      if (!license.parentLicenseId) continue;
      const parentLicense = await License.findById(license.parentLicenseId).populate("ownerUserId", "role").lean();
      if (!parentLicense) continue;
      if (["distributor", "channel_partner"].includes(parentLicense.ownerUserId?.role)) {
        partnerLicenseIds.push(license._id);
      }
    }

    const readCount = await AlertRead.countDocuments({ licenseId: { $in: partnerLicenseIds }, readBy: companyUserId });
    res.status(200).json({ success: true, unreadCount: Math.max(0, partnerLicenseIds.length - readCount) });
  } catch (error) {
    logger.error("❌ Failed to get unread count:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch unread count" });
  }
};

// ============================================================
// PATCH /api/alerts/:licenseId/read  (COMPANY)
// ============================================================
export const markAlertAsRead = async (req, res) => {
  try {
    const { licenseId } = req.params;
    const companyUserId = req.user.userid;
    await AlertRead.findOneAndUpdate(
      { licenseId, readBy: companyUserId },
      { licenseId, readBy: companyUserId, readAt: new Date() },
      { upsert: true, new: true }
    );
    res.status(200).json({ success: true, message: "Alert marked as read" });
  } catch (error) {
    logger.error("❌ Failed to mark alert as read:", error.message);
    res.status(500).json({ success: false, message: "Failed to mark alert as read" });
  }
};

// ============================================================
// PATCH /api/alerts/mark-all-read  (COMPANY)
// ============================================================
export const markAllAlertsAsRead = async (req, res) => {
  try {
    const companyUserId    = req.user.userid;
    const customerUsers    = await User.find({ role: "customer" }).select("_id").lean();
    const customerUserIds  = customerUsers.map(u => u._id);
    const customerLicenses = await License.find({ ownerUserId: { $in: customerUserIds } }).lean();

    const partnerLicenseIds = [];
    for (const license of customerLicenses) {
      if (!license.parentLicenseId) continue;
      const parentLicense = await License.findById(license.parentLicenseId).populate("ownerUserId", "role").lean();
      if (!parentLicense) continue;
      if (["distributor", "channel_partner"].includes(parentLicense.ownerUserId?.role)) {
        partnerLicenseIds.push(license._id);
      }
    }

    const ops = partnerLicenseIds.map(licenseId => ({
      updateOne: {
        filter: { licenseId, readBy: companyUserId },
        update: { licenseId, readBy: companyUserId, readAt: new Date() },
        upsert: true,
      },
    }));
    if (ops.length > 0) await AlertRead.bulkWrite(ops);

    res.status(200).json({ success: true, message: "All alerts marked as read" });
  } catch (error) {
    logger.error("❌ Failed to mark all alerts as read:", error.message);
    res.status(500).json({ success: false, message: "Failed to mark all alerts as read" });
  }
};


// ============================================================
// ============================================================
// DISTRIBUTOR ALERT FUNCTIONS
// ============================================================
// ============================================================
//
// Mirrors company logic exactly — starts from ALL customer licenses,
// walks UP the parent chain, and filters to only those whose
// parent or grandparent belongs to THIS distributor.
//
// Alert types:
//   "allocated"  — license was allocated to customer
//   "activated"  — license status is active
//   "upgraded"   — license status is upgraded
//   "expired"    — license status is expired
// ============================================================

const STATUS_ALERT_TYPE = {
  active:   "activated",
  upgraded: "upgraded",
  expired:  "expired",
};

const makeAlert = ({ license, allocatorName, allocatorRole, alertType, eventAt }) => ({
  licenseId:   license._id,
  alertType:   alertType || "allocated",
  allocator: {
    name: allocatorName || "Unknown",
    role: allocatorRole || "unknown",
  },
  customer: {
    name:  license.ownerUserId?.name  || "Unknown",
    email: license.ownerUserId?.email || "",
  },
  product:     license.productId?.name     || "Unknown",
  licenseType: license.licenseTypeId?.name || "Unknown",
  licenseKey:  license.licenseKey,
  allocatedAt: eventAt || license.createdAt,
  units:       license.totalUnits || 1,
  status:      license.status,
});

// ── Core helper — identical structure to company getPartnerAllocations ────────
const buildDistributorAlerts = async (distributorUserId) => {
  const distIdStr = String(distributorUserId);
  const results   = [];

  // Step 1: all customer users (same as company)
  const customerUsers    = await User.find({ role: "customer" }).select("_id").lean();
  const customerUserIds  = customerUsers.map(u => u._id);

  // Step 2: all customer-owned licenses (same as company)
  const customerLicenses = await License.find({ ownerUserId: { $in: customerUserIds } })
    .populate("ownerUserId",   "name email role")
    .populate("licenseTypeId", "name")
    .populate("productId",     "name")
    .sort({ createdAt: -1 })
    .lean();

  // Step 3: for each customer license, walk up (same as company — just filter tighter)
  for (const license of customerLicenses) {
    if (!license.parentLicenseId) continue;

    const parentLicense = await License.findById(license.parentLicenseId)
      .populate("ownerUserId", "name email role")
      .lean();

    if (!parentLicense) continue;

    const parentRole  = parentLicense.ownerUserId?.role;
    const parentIdStr = String(parentLicense.ownerUserId?._id);

    if (parentRole === "distributor") {
      // Direct dist→customer allocation — only if parent IS this distributor
      if (parentIdStr !== distIdStr) continue;

      results.push(makeAlert({
        license,
        allocatorName: parentLicense.ownerUserId?.name || "Unknown",
        allocatorRole: "distributor",
        alertType:     "allocated",
      }));

      const st = STATUS_ALERT_TYPE[license.status];
      if (st) {
        results.push(makeAlert({
          license,
          allocatorName: parentLicense.ownerUserId?.name || "Unknown",
          allocatorRole: "distributor",
          alertType:     st,
          eventAt:       license.updatedAt || license.createdAt,
        }));
      }

    } else if (parentRole === "channel_partner") {
      // CP→customer — check if this CP's parent license belongs to our distributor
      if (!parentLicense.parentLicenseId) continue;

      const grandParent = await License.findById(parentLicense.parentLicenseId)
        .populate("ownerUserId", "name email role")
        .lean();

      if (!grandParent) continue;
      if (grandParent.ownerUserId?.role !== "distributor") continue;
      if (String(grandParent.ownerUserId?._id) !== distIdStr) continue;

      const cpName = parentLicense.ownerUserId?.name || "Unknown CP";

      results.push(makeAlert({
        license,
        allocatorName: cpName,
        allocatorRole: "channel_partner",
        alertType:     "allocated",
      }));

      const st = STATUS_ALERT_TYPE[license.status];
      if (st) {
        results.push(makeAlert({
          license,
          allocatorName: cpName,
          allocatorRole: "channel_partner",
          alertType:     st,
          eventAt:       license.updatedAt || license.createdAt,
        }));
      }
    }
  }

  results.sort((a, b) => new Date(b.allocatedAt) - new Date(a.allocatedAt));
  return results;
};

// ============================================================
// GET /api/alerts/distributor-allocations  (DISTRIBUTOR)
// ============================================================
export const getDistributorAllocations = async (req, res) => {
  try {
    const distributorUserId = req.user.userid;
    const page  = parseInt(req.query.page)  || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip  = (page - 1) * limit;

    const allAlerts = await buildDistributorAlerts(distributorUserId);

    const licenseIds  = allAlerts.map(a => a.licenseId);
    const readRecords = await AlertRead.find({ licenseId: { $in: licenseIds }, readBy: distributorUserId }).lean();
    const readSet     = new Set(readRecords.map(r => String(r.licenseId)));

    const alertsWithRead = allAlerts.map(a => ({ ...a, isRead: readSet.has(String(a.licenseId)) }));
    const unreadCount    = alertsWithRead.filter(a => !a.isRead).length;

    res.status(200).json({
      success:    true,
      data:       alertsWithRead.slice(skip, skip + limit),
      unreadCount,
      total:      alertsWithRead.length,
      page,
      totalPages: Math.ceil(alertsWithRead.length / limit),
    });
  } catch (error) {
    logger.error("❌ Failed to get distributor allocations:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch distributor alerts" });
  }
};

// ============================================================
// GET /api/alerts/distributor-unread-count  (DISTRIBUTOR)
// ============================================================
export const getDistributorUnreadCount = async (req, res) => {
  try {
    const distributorUserId = req.user.userid;

    const allAlerts  = await buildDistributorAlerts(distributorUserId);
    const licenseIds = allAlerts.map(a => a.licenseId);
    const readCount  = await AlertRead.countDocuments({ licenseId: { $in: licenseIds }, readBy: distributorUserId });

    res.status(200).json({ success: true, unreadCount: Math.max(0, licenseIds.length - readCount) });
  } catch (error) {
    logger.error("❌ Failed to get distributor unread count:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch unread count" });
  }
};

// ============================================================
// PATCH /api/alerts/distributor/:licenseId/read  (DISTRIBUTOR)
// ============================================================
export const markDistributorAlertAsRead = async (req, res) => {
  try {
    const { licenseId }     = req.params;
    const distributorUserId = req.user.userid;
    await AlertRead.findOneAndUpdate(
      { licenseId, readBy: distributorUserId },
      { licenseId, readBy: distributorUserId, readAt: new Date() },
      { upsert: true, new: true }
    );
    res.status(200).json({ success: true, message: "Alert marked as read" });
  } catch (error) {
    logger.error("❌ Failed to mark distributor alert as read:", error.message);
    res.status(500).json({ success: false, message: "Failed to mark alert as read" });
  }
};

// ============================================================
// PATCH /api/alerts/distributor-mark-all-read  (DISTRIBUTOR)
// ============================================================
export const markAllDistributorAlertsAsRead = async (req, res) => {
  try {
    const distributorUserId = req.user.userid;

    const allAlerts  = await buildDistributorAlerts(distributorUserId);
    const licenseIds = allAlerts.map(a => a.licenseId);

    const ops = licenseIds.map(licenseId => ({
      updateOne: {
        filter: { licenseId, readBy: distributorUserId },
        update: { licenseId, readBy: distributorUserId, readAt: new Date() },
        upsert: true,
      },
    }));
    if (ops.length > 0) await AlertRead.bulkWrite(ops);

    res.status(200).json({ success: true, message: "All distributor alerts marked as read" });
  } catch (error) {
    logger.error("❌ Failed to mark all distributor alerts as read:", error.message);
    res.status(500).json({ success: false, message: "Failed to mark all alerts as read" });
  }
};

// ============================================================
// GET /api/alerts/expiry-warnings  (COMPANY + DISTRIBUTOR)
// Returns licenses expiring in 1, 2, 3 days for the caller's hierarchy
// ============================================================
export const getExpiryWarnings = async (req, res) => {
  try {
    const userId   = req.user.userid;
    const userRole = req.user.role;

    const now  = new Date();
    const in3d = new Date(now); in3d.setDate(in3d.getDate() + 3); in3d.setHours(23, 59, 59, 999);

    // Get all customer-owned licenses expiring within 3 days
    let customerOwnerIds = [];

    if (userRole === "company") {
      const customers = await User.find({ role: "customer" }).select("_id").lean();
      customerOwnerIds = customers.map(c => c._id);

    } else if (userRole === "distributor") {
      // Direct customers under this distributor
      const myLicenses = await License.find({ ownerUserId: userId }).select("_id").lean();
      const myLicenseIds = myLicenses.map(l => l._id);

      const directCustomerLics = await License.find({
        parentLicenseId: { $in: myLicenseIds },
      }).populate("ownerUserId", "_id role").lean();

      const cpLics = directCustomerLics.filter(l => l.ownerUserId?.role === "channel_partner");
      const cpLicIds = cpLics.map(l => l._id);

      const cpCustomerLics = await License.find({
        parentLicenseId: { $in: cpLicIds },
      }).populate("ownerUserId", "_id role").lean();

      const allUnderMe = [...directCustomerLics, ...cpCustomerLics];
      customerOwnerIds = allUnderMe
        .filter(l => l.ownerUserId?.role === "customer")
        .map(l => l.ownerUserId._id);

    } else if (userRole === "channel_partner") {
      // Only direct customers allocated by this CP
      const myLicenses = await License.find({ ownerUserId: userId }).select("_id").lean();
      const myLicenseIds = myLicenses.map(l => l._id);

      const directCustomerLics = await License.find({
        parentLicenseId: { $in: myLicenseIds },
      }).populate("ownerUserId", "_id role").lean();

      customerOwnerIds = directCustomerLics
        .filter(l => l.ownerUserId?.role === "customer")
        .map(l => l.ownerUserId._id);
    }

    if (customerOwnerIds.length === 0) {
      return res.status(200).json({ success: true, data: [] });
    }

    const expiringLicenses = await License.find({
      ownerUserId: { $in: customerOwnerIds },
      status:      "active",
      endDate:     { $gte: now, $lte: in3d },
    })
      .populate("ownerUserId",   "name email")
      .populate("licenseTypeId", "name")
      .populate("productId",     "name")
      .lean();

    // Check which ones have been dismissed
    const licenseIds  = expiringLicenses.map(l => l._id);
    const readRecords = await AlertRead.find({
      licenseId: { $in: licenseIds },
      readBy:    userId,
    }).lean();
    const dismissedSet = new Set(readRecords.map(r => String(r.licenseId)));

    const now2 = new Date();
    const data = expiringLicenses
      .map(lic => {
        const msLeft      = new Date(lic.endDate).getTime() - now2.getTime();
        const daysRemaining = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
        return {
          licenseId:     lic._id,
          customerName:  lic.ownerUserId?.name  || "Unknown",
          customerEmail: lic.ownerUserId?.email || "",
          product:       lic.productId?.name     || "Unknown",
          licenseType:   lic.licenseTypeId?.name || "Unknown",
          licenseKey:    lic.licenseKey,
          expiryDate:    lic.endDate,
          daysRemaining,
          isDismissed:   dismissedSet.has(String(lic._id)),
        };
      })
      .filter(a => a.daysRemaining >= 1 && a.daysRemaining <= 3)
      .sort((a, b) => a.daysRemaining - b.daysRemaining);

    res.status(200).json({ success: true, data });
  } catch (error) {
    logger.error("❌ getExpiryWarnings:", error.message);
    res.status(500).json({ success: false, message: "Failed to fetch expiry warnings" });
  }
};

// ============================================================
// PATCH /api/alerts/expiry/:licenseId/dismiss  (COMPANY + DISTRIBUTOR)
// Reuses AlertRead model — licenseId = the expiring license's _id
// ============================================================
export const dismissExpiryWarning = async (req, res) => {
  try {
    const { licenseId } = req.params;
    const userId        = req.user.userid;
    await AlertRead.findOneAndUpdate(
      { licenseId, readBy: userId },
      { licenseId, readBy: userId, readAt: new Date() },
      { upsert: true, new: true }
    );
    res.status(200).json({ success: true, message: "Expiry warning dismissed" });
  } catch (error) {
    logger.error("❌ dismissExpiryWarning:", error.message);
    res.status(500).json({ success: false, message: "Failed to dismiss warning" });
  }
};