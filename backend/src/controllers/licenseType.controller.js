import LicenseTypeModel from "../models/licenseType.model.js";
import Product from "../models/product.model.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import User from "../models/user.model.js";
import { getFeatureRegistryDoc } from "../services/featureRegistryStore.js";
import { buildLicenseFeaturesForUI } from "../utils/licenseFeatureFormatter.js";
import mongoose from "mongoose";
import licenseModel from "../models/license.model.js";
import { addOnsSchema } from "../schemas/licenseType.schema.js";

// Add-ons are checked here as well: the update route has no schema of its own
const checkAddOns = (addOns) => {
  if (addOns === undefined) return undefined;
  const { error, value } = addOnsSchema.validate(addOns);
  if (error) throw new ApiError(400, error.details?.[0]?.message || error.message);
  return value;
};
import {sendLicenseExpiryReminder} from "../services/email/email.service.js";
import { recordAudit } from "../services/audit.service.js";

export const createLicenseType = catchAsync(async (req, res, next) => {
  const { name, productId, price, features, validityConfig, validityDays, discountConfig, fixedDays, addOns } = req.body;

  // 1️⃣ Validate Product
  const product = await Product.findById(productId);
  if (!product) {
    return next(new ApiError(404, "Product not found"));
  }

  // 2️⃣ Fetch product feature registry
  const registry = await getFeatureRegistryDoc(productId);

  if (!registry) {
    return next(
      new ApiError(400, "Feature registry not found for this product")
    );
  }

  // 3️⃣ Validate features against registry
  const registryFeatures = registry.features || [];
  const validatedFeatureMap = {};

  for (const [slug, value] of Object.entries(features || {})) {
    const feature = registryFeatures.find(
      (f) => f.featureSlug === slug
    );

    if (!feature) {
      return next(new ApiError(400, `Invalid feature slug: ${slug}`));
    }

    // Type validation
    if (feature.featureType === "boolean") {
      if (typeof value !== "boolean") {
        return next(
          new ApiError(400, `Feature ${slug} must be boolean`)
        );
      }
    }

    if (feature.featureType === "limit") {
      if (typeof value !== "number" || value < 0) {
        return next(
          new ApiError(400, `Feature ${slug} must be a non-negative number`)
        );
      }
    }

    validatedFeatureMap[slug] = value;
  }

  // 4️⃣ Create License Type with validityConfig
  const licenseTypeData = {
    name,
    productId,
    price,
    features: validatedFeatureMap,
  };

  // ADD after validityConfig handling, before LicenseType.create()
if (discountConfig) {
  licenseTypeData.discountConfig = discountConfig;
}

  // One fixed length (e.g. a 7-day trial) applies to every period
  licenseTypeData.fixedDays = fixedDays || null;
  if (addOns !== undefined) licenseTypeData.addOns = checkAddOns(addOns);

  // ✅ Handle both validityConfig and legacy validityDays
  if (validityConfig) {
    licenseTypeData.validityConfig = validityConfig;
    // Set validityDays to monthly as default fallback
    licenseTypeData.validityDays = validityConfig.monthly || 30;
  } else if (validityDays) {
    // Legacy support - set all periods to same value
    licenseTypeData.validityDays = validityDays;
    licenseTypeData.validityConfig = {
      monthly: validityDays,
      quarterly: validityDays * 3,
      "half-yearly": validityDays * 6,
      yearly: validityDays * 12,
    };
  } else {
    // Default values
    licenseTypeData.validityDays = 30;
    licenseTypeData.validityConfig = {
      monthly: 30,
      quarterly: 90,
      "half-yearly": 180,
      yearly: 365,
    };
  }

//   if (discountConfig) {
//   licenseType.discountConfig = {
//     ...licenseType.discountConfig,
//     ...discountConfig,
//   };
// }

  const licenseType = await LicenseTypeModel.create(licenseTypeData);
  await recordAudit({ action: "plan.create", entityType: "license_type", entityId: licenseType._id, after: { name, price, features: validatedFeatureMap }, req });

  sendResponse(res, 201, "License type created successfully", {
    licenseType,
  });
});

// ===============================
//  GET ALL LICENSE TYPES
// ===============================
export const getAllLicenseTypes = catchAsync(async (req, res) => {
  const licenseTypes = await LicenseTypeModel.find().populate("productId");

  const enrichedTypes = licenseTypes.map((lt) => ({
    _id: lt._id,
    name: lt.name,
    productId: lt.productId,
    price: lt.price,
    validityDays: lt.validityDays, // Legacy fallback
    validityConfig: lt.validityConfig, // ✅ Include validityConfig
    fixedDays: lt.fixedDays || null,
    addOns: lt.addOns || [],
    discountConfig: lt.discountConfig,  // ✅ ADD THIS LINE
    features: buildLicenseFeaturesForUI(lt),
    createdAt: lt.createdAt,
  }));

  sendResponse(res, 200, "License types fetched", {
    count: enrichedTypes.length,
    types: enrichedTypes,
  });
});

// ===============================
//  GET LICENSE TYPE BY ID
// ===============================
export const getLicenseTypeById = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const type = await LicenseTypeModel.findById(id).populate("productId");

  if (!type) {
    return next(new ApiError(404, "License type not found"));
  }

  sendResponse(res, 200, "License type details", { type });
});

// ===============================
//  UPDATE LICENSE TYPE
// ===============================
export const updateLicenseType = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { name, price, features, validityConfig, validityDays, discountConfig, fixedDays, addOns } = req.body;
  const cleanAddOns = checkAddOns(addOns); // before anything is changed

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // 1️⃣ Fetch existing license type
    const licenseType = await LicenseTypeModel.findById(id).session(session);
    if (!licenseType) {
      await session.abortTransaction();
      return next(new ApiError(404, "License type not found"));
    }

    // ✅ Track old validity config for comparison
    const oldValidityConfig = { ...licenseType.validityConfig };

    // 2️⃣ Validate features if provided
    if (features) {
      const registry = await getFeatureRegistryDoc(licenseType.productId);

      if (!registry) {
        await session.abortTransaction();
        return next(new ApiError(400, "Feature registry not found"));
      }

      const validatedFeatureMap = {};
      for (const [slug, value] of Object.entries(features)) {
        const feature = (registry.features || []).find(f => f.featureSlug === slug);
        if (!feature) {
          await session.abortTransaction();
          return next(new ApiError(400, `Invalid feature slug: ${slug}`));
        }

        if (feature.featureType === "boolean" && typeof value !== "boolean") {
          await session.abortTransaction();
          return next(new ApiError(400, `Feature ${slug} must be boolean`));
        }

        if (feature.featureType === "limit" && (typeof value !== "number" || value < 0)) {
          await session.abortTransaction();
          return next(new ApiError(400, `Feature ${slug} must be non-negative number`));
        }

        validatedFeatureMap[slug] = value;
      }
      licenseType.features = validatedFeatureMap;
    }

    // 3️⃣ Update license type fields
    if (name) licenseType.name = name;
    if (price) {
      licenseType.price = {
        ...( licenseType.price?.toObject?.() ?? licenseType.price ?? {} ),
        ...price,
      };
      licenseType.markModified('price');
    }

    // ✅ Handle validityConfig updates (the edit form always sends it, so compare values)
    const periods = ["monthly", "quarterly", "half-yearly", "yearly"];
    const before = Object.fromEntries(periods.map((p) => [p, licenseType.validityConfig?.[p]]));

    if (validityConfig) {
      for (const p of periods) {
        if (validityConfig[p] !== undefined) licenseType.validityConfig[p] = validityConfig[p];
      }
      // Update legacy validityDays to match monthly
      licenseType.validityDays = licenseType.validityConfig.monthly;
    } else if (validityDays) {
      // Legacy update - update both validityDays and validityConfig
      licenseType.validityDays = validityDays;
      licenseType.validityConfig.monthly = validityDays;
    }

    // Fixed length: new allocations, checkouts and renewals of this plan get exactly that many days
    if (fixedDays !== undefined) licenseType.fixedDays = fixedDays || null;
    // add-on prices apply to new purchases and the next renewal; limits already bought stay
    if (cleanAddOns !== undefined) licenseType.addOns = cleanAddOns;

    const validityChanged = periods.some((p) => licenseType.validityConfig?.[p] !== before[p]);

    // New validity applies to new purchases, allocations and renewals. Existing terms are
    // only recalculated on explicit request, and only for live (active/queued) licenses.
    const propagateValidity = validityChanged && req.body.propagateValidity === true;

    if (discountConfig) {
    licenseType.discountConfig = {
      ...licenseType.discountConfig,
      ...discountConfig,
    };
  }



    await licenseType.save({ session });

    // 4️⃣ Propagate changes if validity changed
    let updateStats = {
      totalLicensesChecked: 0,
      licensesByPeriod: {
        monthly: 0,
        quarterly: 0,
        "half-yearly": 0,
        yearly: 0,
      },
      licensesUpdated: 0,
      licensesExpired: 0,
      errors: []
    };

    if (propagateValidity) {
      console.log(`🔄 Validity config changed for license type ${id}`);

      // Live licenses only: finished terms (expired, revoked, renewed...) are history
      const affectedLicenses = await licenseModel
        .find({ licenseTypeId: id, status: { $in: ["active", "queued"] } })
        .populate('ownerUserId', 'email name role')
        .populate('licenseTypeId', 'name')
        .populate('productId', 'name')
        .session(session);

      updateStats.totalLicensesChecked = affectedLicenses.length;

      const now = new Date();

      for (const license of affectedLicenses) {
        try {
          // ✅ Get the billing period for this specific license
          const billingPeriod = license.billingPeriod || "monthly";
          const oldValidityDays = license.validityDays;
          
          // ✅ Get new validity days for this license's billing period
          const newValidityDays = licenseType.getValidityDays(billingPeriod);

          // Track by period
          updateStats.licensesByPeriod[billingPeriod]++;

          // Only update if validity actually changed for this period
          if (oldValidityDays !== newValidityDays) {
            const startDate = new Date(license.startDate);
            const daysElapsed = Math.floor((now - startDate) / (1000 * 60 * 60 * 24));
            
            // Calculate new end date based on new validity
            const newEndDate = new Date(startDate);
            newEndDate.setDate(startDate.getDate() + newValidityDays);

            license.endDate = newEndDate;
            license.validityDays = newValidityDays; // ✅ Update stored validity days

            // Process active licenses
            if (license.status === "active") {
              if (daysElapsed >= newValidityDays) {
                // License expired
                license.status = "expired";
                license.expiredAt = now;
                updateStats.licensesExpired++;
                
                console.log(`⏰ License ${license._id} EXPIRED (${daysElapsed}/${newValidityDays} days)`);

                // Send expiry email
                if (license.ownerUserId?.role === 'customer') {
                  setImmediate(async () => {
                    try {
                      await sendLicenseExpiryReminder({
                        to: license.ownerUserId.email,
                        userName: license.ownerUserId.name || "User",
                        productName: `${license.licenseTypeId?.name} - ${license.productId?.name}`,
                        licenseKey: license.licenseKey,
                        expiryDate: newEndDate,
                        daysRemaining: 0,
                      });
                      console.log(`📧 Expiry email sent to ${license.ownerUserId.email}`);
                    } catch (emailErr) {
                      console.error("❌ Email failed:", emailErr.message);
                    }
                  });
                }
              } else {
                updateStats.licensesUpdated++;
                console.log(`✅ License ${license._id} UPDATED (${billingPeriod}: ${daysElapsed}/${newValidityDays} days)`);
              }
            } else if (license.status === "queued") {
              updateStats.licensesUpdated++;
            }

            // ✅ Update usage cycle end date to match billing period
            if (license.usageCycle) {
              const cycleStart = new Date(license.usageCycle.cycleStart);
              
              switch (billingPeriod) {
                case "yearly":
                  license.usageCycle.cycleEnd = new Date(
                    cycleStart.getFullYear() + 1,
                    cycleStart.getMonth(),
                    cycleStart.getDate()
                  );
                  break;
                case "half-yearly":
                  license.usageCycle.cycleEnd = new Date(
                    cycleStart.getFullYear(),
                    cycleStart.getMonth() + 6,
                    cycleStart.getDate()
                  );
                  break;
                case "quarterly":
                  license.usageCycle.cycleEnd = new Date(
                    cycleStart.getFullYear(),
                    cycleStart.getMonth() + 3,
                    cycleStart.getDate()
                  );
                  break;
                case "monthly":
                default:
                  license.usageCycle.cycleEnd = new Date(
                    cycleStart.getFullYear(),
                    cycleStart.getMonth() + 1,
                    cycleStart.getDate()
                  );
              }
            }

            await license.save({ session });
          }

        } catch (err) {
          console.error(`❌ Error updating license ${license._id}:`, err.message);
          updateStats.errors.push({
            licenseId: license._id,
            error: err.message
          });
        }
      }

      console.log(`✅ Propagation complete:`, updateStats);
    }

    let featureUpdateStats = {
      licensesUpdated: 0,
      errors: []
    };

    const { propagateFeatures } = req.body; // 👈 read new flag from request

  if (propagateFeatures && features) {
  console.log(`🔄 Propagating feature changes...`);
  console.log(`📦 Updated features from licenseType:`, licenseType.features);

  const affectedLicenses = await licenseModel
    .find({ licenseTypeId: id, status: { $in: ["active", "queued"] } })
    .session(session);

  console.log(`🔍 Found ${affectedLicenses.length} affected licenses`);

  const updatedFeatures = licenseType.features instanceof Map
    ? Object.fromEntries(licenseType.features)
    : licenseType.features || {};

  console.log(`📋 updatedFeatures object:`, updatedFeatures);

  for (const license of affectedLicenses) {
  try {
    const updatedMaxLimits = {};

    // Start with existing maxLimits
    const existingLimits = license.maxLimits instanceof Map
      ? Object.fromEntries(license.maxLimits)
      : license.maxLimits || {};

    // Copy existing values
    Object.entries(existingLimits).forEach(([key, val]) => {
      updatedMaxLimits[key] = val;
    });

    // Overwrite with new values from licenseType
    Object.entries(updatedFeatures).forEach(([slug, value]) => {
      if (typeof value === "number") {
        updatedMaxLimits[slug] = value; // 👈 overwrite limit
      }
    });

    console.log(`✏️ New maxLimits for ${license._id}:`, updatedMaxLimits);

    // ✅ Use findByIdAndUpdate with $set — bypass Mongoose Map mutation issue entirely
    await licenseModel.findByIdAndUpdate(
      license._id,
      { $set: { maxLimits: updatedMaxLimits } },
      { session, new: true }
    );

    featureUpdateStats.licensesUpdated++;
    console.log(`✅ Updated license ${license._id}`);
  } catch (err) {
    console.error(`❌ Feature update failed for license ${license._id}:`, err.message);
    featureUpdateStats.errors.push({ licenseId: license._id, error: err.message });
  }
}
}

    await session.commitTransaction();
    await recordAudit({
      action: "plan.update",
      entityType: "license_type",
      entityId: licenseType._id,
      after: { name, price, features, validityConfig, discountConfig },
      meta: { propagateFeatures: !!propagateFeatures, propagateValidity },
      req,
    });

    sendResponse(res, 200, "License type updated successfully", {
      licenseType,
  propagationStats: propagateValidity ? updateStats : null,
  featurePropagationStats: propagateFeatures ? featureUpdateStats : null, 
});

  } catch (err) {
    await session.abortTransaction();
    console.error("❌ Update failed:", err);
    return next(new ApiError(500, "Failed to update license type"));
  } finally {
    session.endSession();
  }
});

// ===============================
//  DELETE LICENSE TYPE
// ===============================
export const deleteLicenseType = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return next(new ApiError(400, "Invalid license type ID"));

  // Licenses and invoices keep pointing at their plan; deleting it would break them
  if (await licenseModel.exists({ licenseTypeId: id })) {
    return next(new ApiError(409, "This plan is used by existing licenses and can't be deleted"));
  }

  const deleted = await LicenseTypeModel.findByIdAndDelete(id);

  if (!deleted) {
    return next(new ApiError(404, "License type not found"));
  }
  await recordAudit({ action: "plan.delete", entityType: "license_type", entityId: deleted._id, before: { name: deleted.name }, req });

  sendResponse(res, 200, "License type deleted", { deleted });
});