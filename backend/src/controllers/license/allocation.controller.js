// Allocating licenses down the distribution chain
import { fulfilStockRequest } from "../stockRequest.controller.js";
import { assertCustomerReachable } from "../../services/partnerScope.service.js";
import licenseModel from "../../models/license.model.js";
import ApiError from "../../utils/ApiError.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import { checkOwner } from "../../utils/checkOwner.js";
import User from "../../models/user.model.js";
import { withTransaction, afterCommit } from "../../utils/transaction.js";
import { emitLicenseEvent } from "../../services/webhook.service.js";
import { generateLicenseKey } from "../../utils/generateLicenseKey.js";
import { provisionGeoTrackAccount } from "../../services/geotrack.service.js";
import { sendAllocationEmails, sendLicenseActivatedEmail, sendAllocationConfirmedEmail, sendCompanyAllocationNotificationEmail } from "../../services/email/email.service.js";
import { LICENSE_TYPE_TO_TIER, PRODUCT_TIER_MAP } from "../../config/planHierarchy.js";
import { getProductTiers } from "../../services/productTierStore.js";
import { recordAudit } from "../../services/audit.service.js";
import { oneEntryPerCustomerProduct } from "../../services/licenseGrouping.service.js";

// ----------------------------------------------------------------------
// LiCENSE Allocation
// ----------------------------------------------------------------------

export const allocationHandler = async (req, res, next, session) => {
    const { licenseId, units, newOwnerId, billingPeriod } = req.body;
    
    // ✅ Validate billingPeriod if provided (defaults to monthly)
    const validPeriods = ["monthly", "quarterly", "half-yearly", "yearly"];
    const selectedPeriod = billingPeriod || "monthly";
    
    if (!validPeriods.includes(selectedPeriod)) {
      return next(
        new ApiError(
          400,
          `Invalid billing period. Must be one of: ${validPeriods.join(", ")}`
        )
      );
    }

    // ------------------------------
    // 1. Fetch Parent License with LicenseType
    // ------------------------------
    const parent = await licenseModel
      .findById(licenseId)
      .populate('licenseTypeId') // ✅ Get full license type with validityConfig
      .populate('productId', 'name')
      .session(session);

    if (!parent) return next(new ApiError(404, "Parent license not found"));

    checkOwner(parent.ownerUserId, req.user.userid);

    // ✅ Get validity days for selected billing period
    const licenseType = parent.licenseTypeId;
    if (!licenseType) {
      return next(new ApiError(404, "License type not found"));
    }

    let validityDays;
    try {
      validityDays = licenseType.getValidityDays(selectedPeriod);
    } catch (err) {
      return next(new ApiError(400, err.message));
    }

    console.log(`📅 Selected period: ${selectedPeriod}, Validity: ${validityDays} days`);

    // ------------------------------
    // 2. Fetch New Owner
    // ------------------------------
    const newOwner = await User.findById(newOwnerId).session(session);
    if (!newOwner)
      return next(new ApiError(404, "New owner user not found"));

    if (String(newOwnerId) === String(req.user.userid)) {
      return next(
        new ApiError(400, "You cannot allocate license to yourself")
      );
    }

    // ------------------------------
    // 3. Fetch Current User & Role Validation
    // ------------------------------
    const currentUser = await User.findById(req.user.userid).session(session);

    const allocationMatrix = {
  company: ["distributor", "channel_partner", "customer"],
  distributor: ["channel_partner", "customer"],
  channel_partner: ["customer"],
};

    const fromRole = currentUser.role;
    const toRole = newOwner.role;

    if (fromRole === toRole) {
    return next(
      new ApiError(400, "You cannot allocate license to the same role")
    );
  }

   const allowedTargets = allocationMatrix[fromRole] || [];

if (!allowedTargets.includes(toRole)) {
  return next(
    new ApiError(
      400,
      `Invalid allocation: ${fromRole} → ${toRole} is not allowed`
    )
  );
}
console.log("ALLOCATOR ROLE:", currentUser.role);
console.log("RECIPIENT ROLE:", newOwner.role);
console.log("UNITS:", units);
console.log("BILLING PERIOD:", billingPeriod);

    // ------------------------------
    // 4. Units Validation
    // ------------------------------
    if (toRole === "customer" && units !== 1) {
      return next(
        new ApiError(400, "Customer can only receive exactly 1 unit")
      );
    }

    // A partner can't take over another partner's customer
    if (toRole === "customer" && ["distributor", "channel_partner"].includes(fromRole)) {
      await assertCustomerReachable(currentUser, newOwnerId);
    }

    if (parent.remainingUnits < units) {
      return next(
        new ApiError(
          400,
          `Not enough units. Available: ${parent.remainingUnits}`
        )
      );
    }

    // ============================================================================
    // ✅ CUSTOMER-SPECIFIC LOGIC (Active vs Queued)
    // ============================================================================
    let childStatus = "inactive";
    let scheduledStartDate = null;
    let isUpgrade = false;
    let actualStartDate = new Date();
    let existingLicense = null;

    if (toRole === "customer") {
      // ✅ Check if customer has ACTIVE OR SUSPENDED license for THIS PRODUCT
      existingLicense = await licenseModel
        .findOne({
          ownerUserId: newOwnerId,
          productId: parent.productId,
          status: { $in: ["active", "suspended"] }, // ✅ Check both statuses
        })
        .populate("licenseTypeId", "name")
        .session(session);

      if (existingLicense) {
        // ✅ Customer has active license for THIS product
        // Now check: Is it the SAME plan or DIFFERENT plan?
        
        const isSamePlan = String(existingLicense.licenseTypeId?._id || existingLicense.licenseTypeId) === 
                           String(parent.licenseTypeId?._id || parent.licenseTypeId);
    
        // ✅ Handle suspended license first
        if (existingLicense.status === "suspended") {
          if (isSamePlan) {
            // Same plan + suspended → Revoke old immediately, activate new
            console.log("🔄 Revoking suspended same-plan license, activating new one");

            // ✅ Decrement usage and fix units on old parent
            const oldParent = await licenseModel.findById(existingLicense.parentLicenseId).session(session);
            if (oldParent) {
              const userLimitKey = "user-limit";
              if (oldParent.usage instanceof Map) {
                const current = oldParent.usage.get(userLimitKey) || 0;
                oldParent.usage.set(userLimitKey, Math.max(0, current - 1));
              } else if (oldParent.usage && userLimitKey in oldParent.usage) {
                oldParent.usage[userLimitKey] = Math.max(0, (oldParent.usage[userLimitKey] || 0) - 1);
                oldParent.markModified("usage");
              }
              oldParent.allocatedUnits = Math.max(0, oldParent.allocatedUnits - 1);
              oldParent.remainingUnits += 1;
              await oldParent.save({ session });
            }

            // Revoke the suspended license
            await licenseModel.findByIdAndUpdate(
              existingLicense._id,
              {
                status: "revoked",
                revokedAt: new Date(),
                revocationReason: "Auto-revoked: Same plan re-allocated while suspended"
              },
              { session }
            );

            isUpgrade = false;
            childStatus = "active";

            console.log(`✅ Suspended license revoked. New same-plan license ACTIVATED for ${newOwner.email}`);
          } else {
            // Different plan + suspended → Auto-revoke and activate new
            console.log("🔄 Auto-revoking suspended license for upgrade");

            // ✅ Decrement usage from OLD parent before revoking
            const oldParent = await licenseModel.findById(existingLicense.parentLicenseId).session(session);
            if (oldParent) {
              const userLimitKey = "user-limit";
              if (oldParent.usage instanceof Map) {
                const current = oldParent.usage.get(userLimitKey) || 0;
                oldParent.usage.set(userLimitKey, Math.max(0, current - 1));
              } else if (oldParent.usage && userLimitKey in oldParent.usage) {
                oldParent.usage[userLimitKey] = Math.max(0, (oldParent.usage[userLimitKey] || 0) - 1);
                oldParent.markModified("usage");
              }
              oldParent.allocatedUnits = Math.max(0, oldParent.allocatedUnits - 1);
              oldParent.remainingUnits += 1;
              await oldParent.save({ session });
            }
            
            await licenseModel.findByIdAndUpdate(
              existingLicense._id,
              {
                status: "revoked",
                revokedAt: new Date(),
                revocationReason: "Auto-revoked: Upgraded to new plan while suspended"
              },
              { session }
            );
            
            // ❌ NO CREDIT - Treat as fresh purchase
            isUpgrade = false;
            childStatus = "active";
            
            console.log("💰 No credit applied - suspended license had no active value");
          }
        } else if (isSamePlan) {
          // ✅ SAME PRODUCT + SAME PLAN → QUEUE (Renewal/Extension)
          childStatus = "queued";
          scheduledStartDate = existingLicense.endDate;
          actualStartDate = existingLicense.endDate;
          isUpgrade = false;
          
          console.log(
            `📋 Customer ${newOwner.email} already has same plan for this product. New license QUEUED for ${existingLicense.endDate.toDateString()}.`
          );
        } else {
          // ✅ SAME PRODUCT + DIFFERENT PLAN → Check tier before allowing
          const existingPlanName = existingLicense.licenseTypeId?.name?.toLowerCase().trim();
          const newPlanName = licenseType?.name?.toLowerCase().trim();

          const productIdStr = String(parent.productId?._id || parent.productId);
          const productTiers =
            getProductTiers(productIdStr) || PRODUCT_TIER_MAP[productIdStr] || LICENSE_TYPE_TO_TIER;

          const existingTier = productTiers[existingPlanName] ?? LICENSE_TYPE_TO_TIER[existingPlanName] ?? -1;
          const newTier = productTiers[newPlanName] ?? LICENSE_TYPE_TO_TIER[newPlanName] ?? -1;

          console.log(`📊 Plan tiers — Existing: ${existingPlanName} (${existingTier}) → New: ${newPlanName} (${newTier})`);

          // ❌ Block downgrade or same tier (same tier is handled by isSamePlan above, but safety check)
          if (newTier <= existingTier) {
            return next(
              new ApiError(
                400,
                `Downgrade not allowed. Current plan: "${existingLicense.licenseTypeId?.name}", ` +
                `New plan: "${licenseType?.name}". Please choose a higher tier plan.`
              )
            );
          }

          // ✅ UPGRADE ALLOWED
          isUpgrade = true;
          childStatus = "active";

          // ✅ Decrement usage from the OLD parent license before revoking
          const oldParent = await licenseModel.findById(existingLicense.parentLicenseId).session(session);
          if (oldParent) {
            const userLimitKey = "user-limit";
            if (oldParent.usage instanceof Map) {
              const current = oldParent.usage.get(userLimitKey) || 0;
              oldParent.usage.set(userLimitKey, Math.max(0, current - 1));
            } else if (oldParent.usage && userLimitKey in oldParent.usage) {
              oldParent.usage[userLimitKey] = Math.max(0, (oldParent.usage[userLimitKey] || 0) - 1);
              oldParent.markModified("usage");
            }
            oldParent.allocatedUnits = Math.max(0, oldParent.allocatedUnits - 1);
            oldParent.remainingUnits += 1;
            await oldParent.save({ session });
          }

          // Revoke the old license
          await licenseModel.findByIdAndUpdate(
            existingLicense._id,
            {
              status: "upgraded",
              endDate: new Date(),
              revokedAt: new Date(),
            },
            { session }
          );

          // Remove from user's active licenses
          await User.findByIdAndUpdate(
            newOwnerId,
            {
              $pull: { activeLicenseId: existingLicense._id },
            },
            { session }
          );

          console.log(
            `⬆️ Customer ${newOwner.email} UPGRADED within same product. Old plan revoked, new plan ACTIVATED.`
          );
        }
      } else if (!existingLicense) {
        // ✅ No license (active or suspended) for THIS product → ACTIVATE immediately
        // (Customer may have licenses for OTHER products, but that's fine)
        childStatus = "active";
        console.log(
          `✅ Customer ${newOwner.email} has no active license for this product. ACTIVATING immediately.`
        );
      }
    }

    // ============================================================================
    // ✅ CALCULATE END DATE BASED ON BILLING PERIOD
    // ============================================================================
    const endDate = new Date(actualStartDate);
    endDate.setDate(endDate.getDate() + validityDays);

    console.log(`📅 License will be valid for ${validityDays} days`);
    console.log(`📅 Start: ${actualStartDate.toDateString()}`);
    console.log(`📅 End: ${endDate.toDateString()}`);

    // ============================================================================
    // ✅ CALCULATE USAGE CYCLE BASED ON BILLING PERIOD
    // ============================================================================
    let usageCycleEnd;
    
    switch (selectedPeriod) {
      case "yearly":
        usageCycleEnd = new Date(
          actualStartDate.getFullYear() + 1,
          actualStartDate.getMonth(),
          actualStartDate.getDate()
        );
        break;
      case "half-yearly":
        usageCycleEnd = new Date(
          actualStartDate.getFullYear(),
          actualStartDate.getMonth() + 6,
          actualStartDate.getDate()
        );
        break;
      case "quarterly":
        usageCycleEnd = new Date(
          actualStartDate.getFullYear(),
          actualStartDate.getMonth() + 3,
          actualStartDate.getDate()
        );
        break;
      case "monthly":
      default:
        usageCycleEnd = new Date(
          actualStartDate.getFullYear(),
          actualStartDate.getMonth() + 1,
          actualStartDate.getDate()
        );
    }

    // ------------------------------
    // 6. Create Child License
    // ------------------------------
    const [childLicense] = await licenseModel.create(
      [
        {
          licenseKey: generateLicenseKey(),

          licenseTypeId: parent.licenseTypeId,
          productId: parent.productId,
          ownerUserId: newOwnerId,
          parentLicenseId: parent._id,
          createdBy: parent.createdBy,

          usageCycle: {
            period: selectedPeriod, // ✅ Store selected billing period
            cycleStart: actualStartDate,
            cycleEnd: usageCycleEnd,
          },
          
          maxLimits: parent.maxLimits,
          usage: (() => {
            const usageMap = {};
            const features = parent.maxLimits instanceof Map
              ? Object.fromEntries(parent.maxLimits)
              : parent.maxLimits || {};

            Object.keys(features).forEach((slug) => {
              const isUserSlug = slug === "user-limit" || slug === "users" || slug === "user";

              if (isUpgrade && existingLicense) {
                // Carry over old usage, capped at new plan limit
                const oldUsage = existingLicense.usage instanceof Map
                  ? (existingLicense.usage.get(slug) ?? (isUserSlug ? 1 : 0))
                  : (existingLicense.usage?.[slug] ?? (isUserSlug ? 1 : 0));
                
                // For user slugs, resolve limit as max of plan base vs previous limit
                if (isUserSlug) {
                  const oldLimit = existingLicense.maxLimits instanceof Map
                    ? (existingLicense.maxLimits.get(slug) || 0)
                    : (existingLicense.maxLimits?.[slug] || 0);
                  
                  const resolvedLimit = Math.max(features[slug], oldLimit);
                  
                  // Update maxLimits to reflect resolved limit
                  if (parent.maxLimits instanceof Map) {
                    parent.maxLimits.set(slug, resolvedLimit);
                  } else {
                    parent.maxLimits[slug] = resolvedLimit;
                  }
                  
                  usageMap[slug] = Math.min(oldUsage, resolvedLimit);
                } else {
                  usageMap[slug] = Math.min(oldUsage, features[slug]);
                }
              } else {
                usageMap[slug] = isUserSlug ? 1 : 0;
              }
            });

            return usageMap;
          })(),

          totalUnits: units,
          allocatedUnits: 0,
          remainingUnits: units,

          startDate: actualStartDate,
          endDate: endDate, // ✅ Calculated based on billing period
          scheduledStartDate, // ✅ For queued licenses

          billingPeriod: selectedPeriod, // ✅ Store billing period for reference
          validityDays: validityDays, // ✅ Store actual validity days used

          status: childStatus, // "active" or "queued"
          isUpgrade, // Track if it's an upgrade
        },
      ],
      { session }
    );

    childLicense.autoRenew = {
      enabled: false,
      paymentMethodId: null,
      reminderDays: 30,
      lastProcessedAt: null,
      updatedAt: new Date(),
      updatedBy: childLicense.ownerUserId,
    };
    await childLicense.save({ session });

    // ------------------------------
    // 7. Update New Owner
    // ------------------------------
    if (toRole === "customer") {
      newOwner.activeLicenseId = Array.isArray(newOwner.activeLicenseId)
        ? newOwner.activeLicenseId
        : [];

      // Only add to active if status is "active"
      if (childStatus === "active") {
        newOwner.activeLicenseId.push(childLicense._id);
      }
    } else {
      newOwner.ownedLicenseId = Array.isArray(newOwner.ownedLicenseId)
        ? newOwner.ownedLicenseId
        : [];

      newOwner.ownedLicenseId.push(childLicense._id);
    }

    await newOwner.save({ session });

    parent.autoRenew = {
      enabled: parent.autoRenew?.enabled || false,
      paymentMethodId: parent.autoRenew?.paymentMethodId || null,
      reminderDays: parent.autoRenew?.reminderDays || 30,
      lastProcessedAt: parent.autoRenew?.lastProcessedAt || null,
      updatedAt: new Date(),
      updatedBy: parent.ownerUserId,
    };

    // ------------------------------
    // 8. Update Parent License Units
    // ------------------------------
    parent.allocatedUnits += units;
    parent.remainingUnits -= units;

    if (toRole === "customer") {
      const userLimitKey = "user-limit";
      // ✅ Count actual active licenses — avoids drift across suspend/revoke cycles
      const activeCount = await licenseModel.countDocuments({
        parentLicenseId: parent._id,
        status: "active",
        totalUnits: 1,
      }).session(session);

      // +1 because childLicense is active but not yet in DB count
      const newCount = activeCount + (childStatus === "active" ? 1 : 0);

      if (parent.usage instanceof Map) {
        parent.usage.set(userLimitKey, newCount);
      } else if (parent.usage && userLimitKey in parent.usage) {
        parent.usage[userLimitKey] = newCount;
        parent.markModified("usage");
      }
    }

    await parent.save({ session });

    // ============================================================================
    // ✅ GEOTRACK PROVISIONING (for GeoTrack products)
    // ============================================================================
    if (toRole === "customer" && childStatus === "active") {
      afterCommit(res, async () => {
        try {
          await provisionGeoTrackAccount({
            licenseId: childLicense._id.toString(),
            userId: String(newOwnerId),
            transactionId: childLicense._id.toString(),
            parentLicenseId: parent._id.toString(),
            isUpgrade: isUpgrade
          });
        } catch (err) {
          console.error("❌ GeoTrack provisioning failed (allocation):", err.message);
        }
      });
    }

    // ============================================================================
    // ✅ SEND EMAILS
    // ============================================================================
    afterCommit(res, async () => {
      try {
        // Use the in-memory document: this runs before the transaction commits,
        // so re-reading the new license from the database could find nothing
        const freshLicense = childLicense;

        const productName = `${licenseType.name} - ${parent.productId?.name}`;

        if (toRole === "customer") {
          if (childStatus === "active") {
            console.log("📧 Sending ACTIVATION email to customer...");
            await sendLicenseActivatedEmail({
              to: newOwner.email,
              userName: newOwner.name || "User",
              productName,
              licenseKey: freshLicense.licenseKey,
              expiryDate: freshLicense.endDate.toDateString(),
              billingPeriod: selectedPeriod, // ✅ Include billing period in email
            });
          } else if (childStatus === "queued") {
            console.log("📧 Sending UPGRADE/QUEUED email to customer...");
            await sendLicenseActivatedEmail({
              to: newOwner.email,
              userName: newOwner.name || "User",
              productName,
              licenseKey: freshLicense.licenseKey,
              expiryDate: freshLicense.endDate.toDateString(),
              isUpgrade: true,
              scheduledStartDate: freshLicense.scheduledStartDate?.toDateString(),
              billingPeriod: selectedPeriod,
            });
          }

          console.log("📧 Sending CONFIRMATION email to allocator...");
          await sendAllocationConfirmedEmail({
            to: currentUser.email,
            userName: currentUser.name || "User",
            productName,
            recipientName: newOwner.name || "User",
            recipientRole: toRole,
            units,
            remainingUnits: parent.remainingUnits,
            expiryDate: freshLicense.endDate.toDateString(),
            billingPeriod: selectedPeriod,
          });
        } else {
          await sendAllocationEmails({
            allocatorEmail: currentUser.email,
            allocatorName: currentUser.name || "User",
            allocatorRole: fromRole,

            recipientEmail: newOwner.email,
            recipientName: newOwner.name || "User",
            recipientRole: toRole,

            productName,
            units,
            remainingUnits: parent.remainingUnits,
            expiryDate: freshLicense.endDate.toDateString(),
            billingPeriod: selectedPeriod,
          });
        }

        // ✅ COMPANY + DISTRIBUTOR NOTIFICATION: When distributor/CP allocates to customer
        if (
          toRole === "customer" &&
          ["distributor", "channel_partner"].includes(fromRole)
        ) {
          // Build list of users to notify
          const notifyUsers = [];

          // 1. Always notify all company users
          const companyUsers = await User.find({ role: "company" }).select("email name").lean();
          notifyUsers.push(...companyUsers);

          // 2. If allocator is channel_partner → also notify their parent distributor
          if (fromRole === "channel_partner") {
            // Find the parent license of the CP's license (parent is distributor-owned)
            const cpParentLicense = await licenseModel
              .findById(parent._id)
              .populate("parentLicenseId")
              .lean();

            if (cpParentLicense?.parentLicenseId) {
              // Get the distributor license
              const distributorLicense = await licenseModel
                .findById(cpParentLicense.parentLicenseId)
                .populate("ownerUserId", "name email role")
                .lean();

              if (
                distributorLicense?.ownerUserId?.role === "distributor" &&
                distributorLicense?.ownerUserId?.email
              ) {
                notifyUsers.push({
                  _id: distributorLicense.ownerUserId._id,
                  name: distributorLicense.ownerUserId.name,
                  email: distributorLicense.ownerUserId.email,
                  role: distributorLicense.ownerUserId.role,
                });
                console.log(`📧 Will also notify distributor: ${distributorLicense.ownerUserId.email}`);
              }
            }
          }

          // 3. Send email to all collected recipients (deduplicate by email)
          const emailsSent = new Set();
          for (const recipient of notifyUsers) {
            if (emailsSent.has(recipient.email)) continue;
            emailsSent.add(recipient.email);

            await sendCompanyAllocationNotificationEmail({
              to: recipient.email,
              companyUserName: recipient.name || "Admin",
              allocatorName: currentUser.name || "Unknown",
              allocatorRole: fromRole,
              customerName: newOwner.name || "Unknown",
              customerEmail: newOwner.email,
              productName,
              licenseKey: freshLicense.licenseKey,
              billingPeriod: selectedPeriod,
              expiryDate: freshLicense.endDate.toDateString(),
              units,
              recipientRole: recipient.role || "company",
            });
          }

          console.log(`✅ Notification emails sent to ${emailsSent.size} recipient(s): ${[...emailsSent].join(", ")}`);
        }

        console.log("✅ All emails sent successfully");
      } catch (emailError) {
        console.error("❌ Email automation failed:", emailError.message);
      }
    });

    // A caller running this inside its own transaction (the wallet) charges for the allocation here
    if (res.locals.onAllocated) {
      await res.locals.onAllocated({ childLicense, childStatus, isUpgrade, existingLicense, parent });
    }

    // Filling a partner's stock request: closed in this same transaction (rolls back with it)
    const stockRequest = req.body.stockRequestId
      ? await fulfilStockRequest({ requestId: req.body.stockRequestId, user: req.user, parent, newOwnerId, units, childLicenseId: childLicense._id, session })
      : null;
    if (stockRequest) {
      await recordAudit({ action: "stock_request.fulfil", entityType: "stock_request", entityId: stockRequest._id, entityLabel: `${units} × ${licenseType.name}`, after: { units, requested: stockRequest.units, licenseId: childLicense._id }, subjectUserIds: [newOwnerId], req });
    }

    // ------------------------------
    // 10. Response
    // ------------------------------
    await recordAudit({ action: "license.allocate", entityType: "license", entityId: childLicense._id, after: { fromLicenseId: parent._id, toUserId: newOwnerId, units, status: childStatus, billingPeriod: selectedPeriod }, req });
    // Pool crossed below 10% of its units with this allocation
    const poolTotal = parent.totalUnits || 0;
    if (poolTotal > 0 && (parent.remainingUnits + units) / poolTotal >= 0.1 && parent.remainingUnits / poolTotal < 0.1) {
      afterCommit(res, () =>
        emitLicenseEvent("pool.low_stock", parent._id, { remainingUnits: parent.remainingUnits, totalUnits: poolTotal })
      );
    }
    afterCommit(res, () =>
      emitLicenseEvent("license.created", childLicense._id, {
        source: "allocation",
        allocatedByRole: fromRole,
        recipientRole: toRole,
        units,
        parentLicenseId: String(parent._id),
      })
    );
    sendResponse(res, 201, "License allocated successfully", {
      parentUpdated: parent,
      allocatedLicense: childLicense,
      newOwner: { _id: newOwner._id, name: newOwner.name, email: newOwner.email, role: newOwner.role },
      status: childStatus,
      billingPeriod: selectedPeriod,
      validityDays: validityDays,
      expiryDate: endDate,
      emailStatus: "Sending in background",
    });
};

export const allocateLicense = withTransaction(allocationHandler);

//  getCustomerAllocations with proper hierarchy traversal

export const getCustomerAllocations = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;
  const { productId } = req.query; // ✅ Get product filter from query params

  // 1. Fetch user
  const user = await User.findById(userId);
  if (!user) return next(new ApiError(404, "User not found"));

  const userRole = user.role;

  console.log(`📊 Fetching customer allocations for ${userRole}: ${userId}`);
  if (productId) {
    console.log(`🔍 Filtering by product: ${productId}`);
  }

  let customerLicenses = [];

  // ============================================================================
  // COMPANY: See ALL customer licenses in the system
  // ============================================================================
  if (userRole === "company") {
    const filter = {
      status: { $in: ["active", "suspended", "queued"] },
      totalUnits: 1, // Customer rule
    };
    
    // ✅ Add product filter if provided
    if (productId) {
      filter.productId = productId;
    }

    customerLicenses = await licenseModel
      .find(filter)
      .populate("ownerUserId", "name email role")
      .populate("licenseTypeId", "name")
      .populate("productId", "name description")
      .populate("parentLicenseId", "licenseTypeId ownerUserId")
      .sort({ createdAt: -1 })
      .lean();

    // Filter to only customer licenses
    customerLicenses = customerLicenses.filter(
      (l) => l.ownerUserId?.role === "customer"
    );

    console.log(`✅ Company found ${customerLicenses.length} total customer licenses`);
  }

  // ============================================================================
  // DISTRIBUTOR: See their customers + CP's customers
  // ============================================================================
  else if (userRole === "distributor") {
    // Step 1: Find all licenses owned by the distributor
    const distFilter = {
      ownerUserId: userId,
      status: { $ne: "revoked" },
    };
    
    // ✅ Add product filter if provided
    if (productId) {
      distFilter.productId = productId;
    }

    const distributorLicenses = await licenseModel
      .find(distFilter)
      .select("_id")
      .lean();

    if (distributorLicenses.length === 0) {
      return sendResponse(res, 200, "No customer allocations found", {
        overview: {
          totalAllocations: 0,
          totalCustomers: 0,
          productWise: [],
        },
        allocations: [],
        filteredBy: productId ? { productId } : null, // ✅ Include filter info
      });
    }

    const distributorLicenseIds = distributorLicenses.map((l) => l._id);

    // Step 2: Find ALL descendants (recursively)
    const findAllDescendants = async (parentIds) => {
      const childFilter = {
        parentLicenseId: { $in: parentIds },
        status: { $in: ["active", "suspended", "queued"] },
      };
      
      // ✅ Add product filter if provided
      if (productId) {
        childFilter.productId = productId;
      }

      const children = await licenseModel
        .find(childFilter)
        .populate("ownerUserId", "name email role")
        .populate("licenseTypeId", "name")
        .populate("productId", "name description")
        .populate("parentLicenseId", "licenseTypeId ownerUserId")
        .lean();

      if (children.length === 0) return [];

      const childIds = children.map((c) => c._id);
      const grandchildren = await findAllDescendants(childIds);

      return [...children, ...grandchildren];
    };

    const allDescendants = await findAllDescendants(distributorLicenseIds);

    // Step 3: Filter to only customer licenses (totalUnits: 1)
    customerLicenses = allDescendants.filter(
      (l) => l.totalUnits === 1 && l.ownerUserId?.role === "customer"
    );

    console.log(`✅ Distributor found ${customerLicenses.length} customer licenses in hierarchy`);
  }

  // ============================================================================
  // CHANNEL PARTNER: See only their direct customer licenses
  // ============================================================================
  else if (userRole === "channel_partner") {
    // Find CP's owned licenses
    const cpFilter = {
      ownerUserId: userId,
      status: { $ne: "revoked" },
    };
    
    // ✅ Add product filter if provided
    if (productId) {
      cpFilter.productId = productId;
    }

    const cpLicenses = await licenseModel
      .find(cpFilter)
      .select("_id")
      .lean();

    if (cpLicenses.length === 0) {
      return sendResponse(res, 200, "No customer allocations found", {
        overview: {
          totalAllocations: 0,
          totalCustomers: 0,
          productWise: [],
        },
        allocations: [],
        filteredBy: productId ? { productId } : null, // ✅ Include filter info
      });
    }

    const cpLicenseIds = cpLicenses.map((l) => l._id);

    // Find direct children only
    const childFilter = {
      parentLicenseId: { $in: cpLicenseIds },
      status: { $in: ["active", "suspended", "queued"] },
      totalUnits: 1,
    };
    
    // ✅ Add product filter if provided
    if (productId) {
      childFilter.productId = productId;
    }

    customerLicenses = await licenseModel
      .find(childFilter)
      .populate("ownerUserId", "name email role")
      .populate("licenseTypeId", "name")
      .populate("productId", "name description")
      .populate("parentLicenseId", "licenseTypeId ownerUserId")
      .sort({ createdAt: -1 })
      .lean();

    // Filter to customer role
    customerLicenses = customerLicenses.filter(
      (l) => l.ownerUserId?.role === "customer"
    );

    console.log(`✅ Channel Partner found ${customerLicenses.length} customer licenses`);
  }

  // ============================================================================
  // CUSTOMER or other roles: No access
  // ============================================================================
  else {
    return sendResponse(res, 200, "No customer allocations found", {
      overview: {
        totalAllocations: 0,
        totalCustomers: 0,
        productWise: [],
      },
      allocations: [],
      filteredBy: productId ? { productId } : null, // ✅ Include filter info
    });
  }

  // One entry per customer per product: a renewal queued behind the current license is shown on
  // that license, not as another customer
  const queuedAllocations = customerLicenses.filter((l) => l.status === "queued").length;
  customerLicenses = oneEntryPerCustomerProduct(customerLicenses);

  // ============================================================================
  // Calculate Overview (Product → License Type)
  // ============================================================================
  const totalAllocations = customerLicenses.length;

  // Unique customers
  const uniqueCustomers = new Set(
    customerLicenses.map((l) => String(l.ownerUserId?._id))
  );

  // Product → LicenseType → Count
  const productMap = {};

  customerLicenses.forEach((lic) => {
    const productName = lic.productId?.name || "Unknown";
    const licenseTypeName = lic.licenseTypeId?.name || "Unknown";

    if (!productMap[productName]) {
      productMap[productName] = {
        product: productName,
        totalAllocations: 0,
        licenseTypes: {},
      };
    }

    productMap[productName].totalAllocations += 1;

    productMap[productName].licenseTypes[licenseTypeName] =
      (productMap[productName].licenseTypes[licenseTypeName] || 0) + 1;
  });

  // Convert maps → arrays
  const productWise = Object.values(productMap).map((p) => ({
    product: p.product,
    totalAllocations: p.totalAllocations,
    licenseTypes: Object.entries(p.licenseTypes).map(
      ([licenseType, count]) => ({
        licenseType,
        allocations: count,
      })
    ),
  }));

  // ============================================================================
  // Response
  // ============================================================================
  sendResponse(res, 200, "Customer allocations fetched", {
    overview: {
      totalAllocations,
      totalCustomers: uniqueCustomers.size,
      queuedAllocations,
      productWise,
    },
    allocations: customerLicenses,
    filteredBy: productId ? { productId } : null, // ✅ Include filter info in response
  });
});

