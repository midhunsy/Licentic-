// License pools: create, read, update, delete, own licenses, enterprise customization
import licenseModel from "../../models/license.model.js";
import ApiError from "../../utils/ApiError.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import User from "../../models/user.model.js";
import LicenseType from "../../models/licenseType.model.js";
import Product from "../../models/product.model.js";
import { withTransaction } from "../../utils/transaction.js";
import Transaction from "../../models/transaction.model.js";
import { buildLicenseFeaturesForUI } from "../../utils/licenseFeatureFormatter.js";
import { buildDashboardResponse } from "../../utils/dashboardHelper.js";
import { canAccessLicense } from "../../middleware/auth.middleware.js";
import { recordAudit } from "../../services/audit.service.js";
import { emitLicenseEvent } from "../../services/webhook.service.js";

function normalizeAutoRenew(license) {
  if (!license) return;

  if (
    typeof license.autoRenew !== "object" ||
    license.autoRenew === null ||
    Array.isArray(license.autoRenew)
  ) {
    license.autoRenew = {
      enabled: false,
      paymentMethodId: null,
      reminderDays: 30,
      lastProcessedAt: null,
      updatedAt: new Date(),
      updatedBy: license.ownerUserId,
    };
  }
}

// ----------------------------------------------------------------------
// CREATE ROOT LICENSE
// ----------------------------------------------------------------------
export const createRootLicense = withTransaction(
  async (req, res, next, session) => {
    const body = { ...req.body };

    // ---------------------------------
    // 1. Root license must NOT have parent
    // ---------------------------------
    if (body.parentLicenseId) {
      return next(
        new ApiError(400, "Root license cannot have a parent license")
      );
    }

    // ---------------------------------
    // 2. Validate License Type
    // ---------------------------------
    const licenseType = await LicenseType.findById(body.licenseTypeId).session(
      session
    );

    if (!licenseType) {
      return next(new ApiError(404, "LicenseType not found"));
    }

    // ---------------------------------
    // 3. Validate Product
    // ---------------------------------
    const product = await Product.findById(licenseType.productId).session(
      session
    );

    if (!product) {
      return next(new ApiError(404, "Product not found"));
    }

    // ---------------------------------
    // 4. Validate Units
    // ---------------------------------
    if (!body.totalUnits || body.totalUnits <= 0) {
      return next(
        new ApiError(400, "Total units must be greater than 0")
      );
    }

    body.remainingUnits = body.totalUnits;

    // ---------------------------------
    // 5. Ownership
    // ---------------------------------
    body.ownerUserId = req.user.userid;
    body.createdBy = req.user.userid;

    // ---------------------------------
    // 6. Dates & Billing Period
    // ---------------------------------
    const startDate = body.startDate ? new Date(body.startDate) : new Date();
    body.startDate = startDate;

    // ✅ NEW: Support billingPeriod in root license creation
    const validPeriods = ["monthly", "quarterly", "half-yearly", "yearly"];
    const selectedPeriod = body.billingPeriod || "monthly";
    
    if (!validPeriods.includes(selectedPeriod)) {
      return next(
        new ApiError(
          400,
          `Invalid billing period. Must be one of: ${validPeriods.join(", ")}`
        )
      );
    }

    // ✅ Get validity days for selected period
    let validityDays;
    try {
      validityDays = licenseType.getValidityDays(selectedPeriod);
    } catch (err) {
      return next(new ApiError(400, err.message));
    }

    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + validityDays);
    body.endDate = endDate;

    // ✅ Store billing period info
    body.billingPeriod = selectedPeriod;
    body.validityDays = validityDays; // Keep this for backward compatibility

    console.log(`📅 Root License - Period: ${selectedPeriod}, Validity: ${validityDays} days`);

    // ---------------------------------
    // 7. Max Limits (derived from LicenseType.features)
    // ---------------------------------
    const features =
      licenseType.features instanceof Map
        ? Object.fromEntries(licenseType.features)
        : licenseType.features || {};

    const maxLimits = {};
    const usage = {};

    const isEnterprise = licenseType.name?.toLowerCase().trim() === "enterprise";

    if (!isEnterprise) {
      Object.entries(features).forEach(([slug, feature]) => {
        if (typeof feature === "number") {
          const key = slug;
          maxLimits[key] = feature ?? 0;
          usage[key] = 0;
        }
      });
    }

    body.maxLimits = isEnterprise ? {} : maxLimits;
    body.usage = isEnterprise ? {} : usage;

    // ---------------------------------
    // 8. Usage Cycle - Based on Billing Period
    // ---------------------------------
    let usageCycleEnd;
    
    switch (selectedPeriod) {
      case "yearly":
        usageCycleEnd = new Date(
          startDate.getFullYear() + 1,
          startDate.getMonth(),
          startDate.getDate()
        );
        break;
      case "half-yearly":
        usageCycleEnd = new Date(
          startDate.getFullYear(),
          startDate.getMonth() + 6,
          startDate.getDate()
        );
        break;
      case "quarterly":
        usageCycleEnd = new Date(
          startDate.getFullYear(),
          startDate.getMonth() + 3,
          startDate.getDate()
        );
        break;
      case "monthly":
      default:
        usageCycleEnd = new Date(
          startDate.getFullYear(),
          startDate.getMonth() + 1,
          startDate.getDate()
        );
    }

    body.usageCycle = {
      period: selectedPeriod,
      cycleStart: startDate,
      cycleEnd: usageCycleEnd,
    };

    body.productId = licenseType.productId;

    // ---------------------------------
    // 9. Create Root License
    // ---------------------------------
    const [license] = await licenseModel.create([body], { session });

    // ---------------------------------
    // 10. Attach License to User
    // ---------------------------------
    const user = await User.findById(req.user.userid).session(session);

    if (!user) {
      return next(new ApiError(404, "User not found"));
    }

    user.ownedLicenseId = Array.isArray(user.ownedLicenseId)
      ? user.ownedLicenseId
      : [];

    user.ownedLicenseId.push(license._id);

    await user.save({ session });

    // ---------------------------------
    // 11. Response
    // ---------------------------------
    await recordAudit({ action: "license.create_pool", entityType: "license", entityId: license._id, after: { totalUnits: license.totalUnits, licenseTypeId: license.licenseTypeId, billingPeriod: selectedPeriod }, req });
    sendResponse(res, 201, "Root license created successfully", {
      license,
      billingPeriod: selectedPeriod,
      validityDays: validityDays,
      expiryDate: endDate,
    });
  }
);

// ----------------------------------------------------------------------
// GET ALL LICENSES
// ----------------------------------------------------------------------
// IDs of the user's own licenses plus everything allocated beneath them
const getSubtreeLicenseIds = async (userId) => {
  const ids = await licenseModel.find({ ownerUserId: userId }).distinct("_id");
  let frontier = ids;
  for (let depth = 0; frontier.length && depth < 6; depth++) {
    frontier = await licenseModel.find({ parentLicenseId: { $in: frontier } }).distinct("_id");
    ids.push(...frontier);
  }
  return ids;
};

export const getLicenses = catchAsync(async (req, res, next) => {
  const filter = ["company", "admin"].includes(req.user.role)
    ? {}
    : { _id: { $in: await getSubtreeLicenseIds(req.user.userid) } };

  const licenses = await licenseModel.find(filter).populate("productId", "name");
  sendResponse(res, 200, "Licenses fetched successfully", { licenses });
});

// ----------------------------------------------------------------------
// GET LICENSE BY ID
// ----------------------------------------------------------------------
export const getLicenseById = catchAsync(async (req, res, next) => {
  const licenseId = req.params.id;
  const license = await licenseModel
    .findById(licenseId)
    .populate("productId", "name");

  if (!license) {
    return next(new ApiError(404, "License not found"));
  }
  if (!(await canAccessLicense(req.user, license))) {
    return next(new ApiError(403, "You do not have access to this license"));
  }

  sendResponse(res, 200, "License fetched successfully", { license });
});

// ----------------------------------------------------------------------
// DELETE LICENSE
// ----------------------------------------------------------------------
export const deleteLicenseById = withTransaction(async (req, res, next, session) => {
  const licenseId = req.params.id;

  const license = await licenseModel.findById(licenseId).session(session);
  if (!license) return next(new ApiError(404, "License not found"));

  // Deleting would orphan allocations or break invoices; revoke or suspend instead
  const hasChildren = await licenseModel
    .exists({ parentLicenseId: license._id, status: { $ne: "revoked" } })
    .session(session);
  if (hasChildren) {
    return next(new ApiError(409, "This license has allocations under it. Revoke or reclaim them first."));
  }
  const hasPayments = await Transaction.exists({
    $or: [{ licenseId: license._id }, { createdLicenseId: license._id }],
  }).session(session);
  if (hasPayments) {
    return next(new ApiError(409, "This license has payment records and can't be deleted. Suspend it instead."));
  }

  // Give the units back to the pool they came from
  if (license.parentLicenseId && license.status !== "revoked") {
    await licenseModel.updateOne(
      { _id: license.parentLicenseId },
      { $inc: { allocatedUnits: -license.totalUnits, remainingUnits: license.totalUnits } },
      { session }
    );
  }

  await User.updateOne(
    { _id: license.ownerUserId },
    { $pull: { ownedLicenseId: license._id, activeLicenseId: license._id } },
    { session }
  );
  await licenseModel.deleteOne({ _id: license._id }, { session });

  await recordAudit({ action: "license.delete", entityType: "license", entityId: license._id, before: { totalUnits: license.totalUnits, ownerUserId: license.ownerUserId, status: license.status }, req });
  sendResponse(res, 200, "License deleted successfully", { license });
});

// ----------------------------------------------------------------------
// UPDATE LICENSE (pool top-up and end date)
// ----------------------------------------------------------------------
export const updateLicense = catchAsync(async (req, res, next) => {
  const licenseId = req.params.id;

  const license = await licenseModel.findById(licenseId);
  if (!license) return next(new ApiError(404, "License not found"));

  if (req.body.licenseType) {
    return next(new ApiError(400, "Plan details live on the license type. Edit the license type instead."));
  }

  normalizeAutoRenew(license);

  const updates = {};

  // Units can only be changed on a company pool; allocated licenses are fixed at allocation
  if (req.body.totalUnits !== undefined) {
    if (license.parentLicenseId) {
      return next(new ApiError(400, "Only root (company pool) licenses can be resized"));
    }
    if (!Number.isInteger(req.body.totalUnits) || req.body.totalUnits < license.allocatedUnits) {
      return next(
        new ApiError(
          400,
          `totalUnits must be a whole number no lower than allocatedUnits (${license.allocatedUnits})`
        )
      );
    }
    updates.totalUnits = req.body.totalUnits;
    updates.remainingUnits = req.body.totalUnits - license.allocatedUnits;
  }

  if (req.body.endDate !== undefined) {
    updates.endDate = new Date(req.body.endDate);
  }

  Object.assign(license, updates);
  await license.save();

  await recordAudit({ action: "license.update", entityType: "license", entityId: license._id, after: updates, req });
  sendResponse(res, 200, "License updated successfully", { license });
});

export const getLicenseofOwn = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;

  const licenses = await licenseModel
    .find({ 
      ownerUserId: userId,
      status: { $ne: "revoked" } 
    })
    .populate("productId", "name")
    .populate("licenseTypeId", "name validityConfig validityDays fixedDays price")
    .lean().sort({ createdAt: -1 });

  sendResponse(res, 200, "Licenses fetched", { licenses });
});

export const fetchLicenseByProduct = catchAsync(async (req, res, next) => {
  const productId = req.params.id;

  const licenses = await licenseModel
    .find({
      productId: productId,
      parentLicenseId: null,
      status: { $ne: "revoked" }  // ✅ Exclude revoked licenses
    })
    .populate({
      path: "licenseTypeId",
      select: "name price metrics features validityDays discountConfig  productId", // ALL plan-level fields
    })
    .populate({
      path: "productId",
      select: "name description category", // product info
    })
    .lean();

  const formattedLicenses = licenses.map((license) => {
    const lt = license.licenseTypeId;

    return {
      _id: license._id,
      status: license.status,
      startDate: license.startDate,
      endDate: license.endDate,

      totalUnits: license.totalUnits,
      allocatedUnits: license.allocatedUnits,
      remainingUnits: license.remainingUnits,

      product: license.productId,

      licenseType: {
        _id: lt._id,
        name: lt.name,
        price: lt.price,
        validityDays: lt.validityDays,
        validityConfig: lt.validityConfig,       
        discountConfig: lt.discountConfig,  
        productId: license.productId._id,
       // features: buildLicenseFeaturesForUI(lt, featureRegistry),
       features: buildLicenseFeaturesForUI(lt),
      },
    };
  });

  sendResponse(res, 200, "Licenses fetched", {
    licenses: formattedLicenses,
  });
});

export const customerPurchase = catchAsync(async (req, res, next) => {
  const licenseId = req.params.id;

  // Public plan lookup: only root (company pool) licenses, without keys, owners or usage
  const license = await licenseModel
    .findOne({ _id: licenseId, parentLicenseId: null, status: { $ne: "revoked" } })
    .select("licenseTypeId productId status startDate endDate remainingUnits billingPeriod")
    .populate({
      path: "licenseTypeId",
      select: "name price metrics features validityDays",
    })
    .populate({
      path: "productId",
      select: "name description category",
    })
    .lean();

  if (!license) return next(new ApiError(404, "License not found"));

  sendResponse(res, 200, "Customer purchase successful", { license });
});

export const getLicenseDashboard = async (req, res) => {
  const { licenseId } = req.params;

  const license = await licenseModel.findById(licenseId);
  if (!license) throw new ApiError(404, "License not found");

  if (license.status !== "active") {
    const message =
      license.status === "suspended"
        ? "License has been suspended. Access is blocked. Contact your administrator."
        : `License is ${license.status}. Access is blocked.`;
    throw new ApiError(403, message);
  }

  return res.status(200).json({
    success: true,
    licenseId,
    status: license.status,
    dashboard: buildDashboardResponse(license),
  });
};

// ----------------------------------------------------------------------
// ENTERPRISE LICENSE CUSTOMIZATION
// ----------------------------------------------------------------------
export const customizeEnterpriseLicense = catchAsync(async (req, res, next) => {
  const { licenseId } = req.params;
  const { overrides, customValidityDays, customBillingPeriod, notes } = req.body;

  const license = await licenseModel.findById(licenseId);
  if (!license) return next(new ApiError(404, "License not found"));

  // ✅ Apply each override to maxLimits with usage validation
  if (overrides && typeof overrides === "object") {
    for (const [key, value] of Object.entries(overrides)) {
      if (typeof value !== "number" || value < 0) {
        return next(new ApiError(400, `Invalid value for feature: ${key}`));
      }

      // Don't allow reducing below current usage
      const currentUsage =
        license.usage instanceof Map
          ? license.usage.get(key) || 0
          : license.usage?.[key] || 0;

      if (value < currentUsage) {
        return next(
          new ApiError(
            400,
            `Cannot set ${key} to ${value} — current usage is ${currentUsage}`
          )
        );
      }

      if (license.maxLimits instanceof Map) {
        license.maxLimits.set(key, value);
      } else {
        license.maxLimits[key] = value;
        license.markModified("maxLimits");
      }
    }
  }

  // ✅ Update validity if provided
  if (customValidityDays && customValidityDays > 0) {
    const newEndDate = new Date(license.startDate);
    newEndDate.setDate(newEndDate.getDate() + customValidityDays);
    license.endDate = newEndDate;
    license.validityDays = customValidityDays;
  }

  // ✅ Build history entry
  const previousOverrides =
    license.enterpriseCustomization?.overrides instanceof Map
      ? Object.fromEntries(license.enterpriseCustomization.overrides)
      : license.enterpriseCustomization?.overrides || {};

  // ✅ Store customization metadata
  license.enterpriseCustomization = {
    isEnterprise: true,
    customizedBy: req.user.userid,
    customizedAt: new Date(),
    overrides: overrides || {},
    customValidityDays: customValidityDays || null,
    customBillingPeriod: customBillingPeriod || null,
    notes: notes || null,
    history: [
      ...(license.enterpriseCustomization?.history || []),
      {
        changedAt: new Date(),
        changedBy: req.user.userid,
        previousOverrides,
        newOverrides: overrides || {},
        notes: notes || null,
      },
    ],
  };

  license.markModified("enterpriseCustomization");
  await license.save();

  await recordAudit({ action: "license.customize", entityType: "license", entityId: license._id, after: { overrides, customValidityDays }, req });
  await emitLicenseEvent("license.updated", license._id, { reason: "customized", overrides: overrides || {} });
  sendResponse(res, 200, "Enterprise license customized successfully", {
    license,
    appliedOverrides: overrides,
    newEndDate: customValidityDays ? license.endDate : null,
  });
});

