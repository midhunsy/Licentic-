// Suspension and reactivation, direct and by request/approval
import licenseModel from "../../models/license.model.js";
import ApiError from "../../utils/ApiError.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import User from "../../models/user.model.js";
import { withTransaction, afterCommit } from "../../utils/transaction.js";
import { emitForLicenses } from "../../services/webhook.service.js";
import { sendSuspensionEmail, sendReactivationEmail, sendSuspensionRequestEmail, sendReactivationRequestEmail, sendCompanyLicenseSuspensionNotificationEmail, sendAllocatorLicenseSuspensionNotificationEmail, sendCompanyLicenseReactivationNotificationEmail, sendAllocatorLicenseReactivationNotificationEmail, sendRequestApprovedEmail, sendRequestRejectedEmail } from "../../services/email/email.service.js";
import SuspensionRequest from "../../models/suspensionRequest.model.js";
import { recordAudit } from "../../services/audit.service.js";

// ----------------------------------------------------------------------
// SUSPEND LICENSE (WITH CASCADE)
// ----------------------------------------------------------------------
export const suspendLicense = withTransaction(
  async (req, res, next, session) => {
    const { licenseId } = req.params;
    const { reason } = req.body;
    const currentUserId = req.user.userid;

    // 1. Fetch the license to suspend
    const license = await licenseModel
      .findById(licenseId)
      .populate("ownerUserId", "name email role")
      .populate("productId", "name")
      .session(session);

    if (!license) {
      return next(new ApiError(404, "License not found"));
    }

    // 2. Fetch current user
    const currentUser = await User.findById(currentUserId).session(session);

    // 3. Authorization check - who can suspend whom
    const canSuspend = checkSuspensionPermission(
      currentUser.role,
      license.ownerUserId.role
    );

    if (!canSuspend) {
      return next(
        new ApiError(
          403,
          `${currentUser.role} cannot suspend ${license.ownerUserId.role}'s license`
        )
      );
    }

    // 4. Check if already suspended
    if (license.status === "suspended") {
      return next(new ApiError(400, "License is already suspended"));
    }

    // 5. Store previous status for potential reactivation
    const previousStatus = license.status;

    // 6. Suspend the license
    license.status = "suspended";
    license.suspendedAt = new Date();
    license.suspendedBy = currentUserId;
    license.suspensionReason = reason || "No reason provided";
    license.previousStatus = previousStatus; // Store for reactivation

    await license.save({ session });

    // 7. CASCADE: Suspend all child licenses recursively
    const suspendedChildren = await suspendChildLicenses(
      licenseId,
      currentUserId,
      reason,
      session
    );

    // 8. Update user's active licenses if customer
    if (license.ownerUserId.role === "customer") {
      await User.findByIdAndUpdate(
        license.ownerUserId._id,
        {
          $pull: { activeLicenseId: licenseId },
        },
        { session }
      );
    }

    // 9. Send notification emails (async)
    afterCommit(res, async () => {
      try {
        const productName = license.productId?.name || "Your Product";
        const suspendedAt = new Date();
        const suspensionReason = reason || "No reason provided";

        // Email 1: Customer whose license was suspended
        await sendSuspensionEmail({
          to: license.ownerUserId.email,
          userName: license.ownerUserId.name,
          productName,
          licenseKey: license.licenseKey,
          reason: suspensionReason,
          suspendedBy: currentUser.name,
          suspendedAt,
        });

        // Email 2 & 3: Find allocator (parent license owner) + all company users
        let allocator = null;
        if (license.parentLicenseId) {
          const parentLicense = await licenseModel
            .findById(license.parentLicenseId)
            .populate("ownerUserId", "name email role")
            .lean();

          if (
            parentLicense?.ownerUserId &&
            ["distributor", "channel_partner"].includes(parentLicense.ownerUserId.role)
          ) {
            allocator = parentLicense.ownerUserId;

            // Email 2: Allocator (distributor/CP) notification
            await sendAllocatorLicenseSuspensionNotificationEmail({
              to: allocator.email,
              allocatorName: allocator.name,
              allocatorRole: allocator.role,
              customerName: license.ownerUserId.name,
              customerEmail: license.ownerUserId.email,
              productName,
              licenseKey: license.licenseKey,
              reason: suspensionReason,
              suspendedBy: currentUser.name,
              suspendedAt,
            });
          }
        }

        // Email 3: All company users
        const companyUsers = await User.find({ role: "company" }).select("name email").lean();
        for (const companyUser of companyUsers) {
          await sendCompanyLicenseSuspensionNotificationEmail({
            to: companyUser.email,
            companyUserName: companyUser.name,
            customerName: license.ownerUserId.name,
            customerEmail: license.ownerUserId.email,
            productName,
            licenseKey: license.licenseKey,
            reason: suspensionReason,
            suspendedBy: currentUser.name,
            suspendedAt,
            allocatorName: allocator?.name || null,
            allocatorRole: allocator?.role || null,
          });
        }
      } catch (emailError) {
        console.error("Failed to send suspension emails:", emailError);
      }
    });

    await recordAudit({ action: "license.suspend", entityType: "license", entityId: license._id, meta: { reason: license.suspensionReason, cascaded: suspendedChildren.length }, req });
    afterCommit(res, () => emitForLicenses("license.suspended", [license, ...suspendedChildren], { reason: license.suspensionReason || null, rootLicenseId: String(license._id) }));
    sendResponse(res, 200, "License suspended successfully", {
      suspendedLicense: license,
      totalSuspended: 1 + suspendedChildren.length,
      cascadedLicenses: suspendedChildren,
    });
  }
);

// ----------------------------------------------------------------------
// REACTIVATE LICENSE (WITH CASCADE)
// ----------------------------------------------------------------------
export const reactivateLicense = withTransaction(
  async (req, res, next, session) => {
    const { licenseId } = req.params;
    const currentUserId = req.user.userid;

    // 1. Fetch the suspended license
    const license = await licenseModel
      .findById(licenseId)
      .populate("ownerUserId", "name email role")
      .populate("productId", "name")
      .session(session);

    if (!license) {
      return next(new ApiError(404, "License not found"));
    }

    // 2. Check if actually suspended
    if (license.status !== "suspended") {
      return next(new ApiError(400, "License is not suspended"));
    }

    // 3. Authorization check
    const currentUser = await User.findById(currentUserId).session(session);
    const canReactivate = checkSuspensionPermission(
      currentUser.role,
      license.ownerUserId.role
    );

    if (!canReactivate) {
      return next(
        new ApiError(
          403,
          `${currentUser.role} cannot reactivate ${license.ownerUserId.role}'s license`
        )
      );
    }

    // ✅ NEW: Check if customer has already upgraded to a different active plan
    if (license.ownerUserId.role === "customer") {
      const currentActiveLicense = await licenseModel
        .findOne({
          ownerUserId: license.ownerUserId._id,
          productId: license.productId,
          status: "active",
          _id: { $ne: license._id }, // Exclude current license
        })
        .populate("licenseTypeId", "name")
        .session(session);

      if (currentActiveLicense) {
        const isDifferentPlan = String(currentActiveLicense.licenseTypeId._id) !== 
                              String(license.licenseTypeId._id);
        
        if (isDifferentPlan) {
          return next(
            new ApiError(
              400,
              `Cannot reactivate: Customer has already upgraded to ${currentActiveLicense.licenseTypeId.name}. ` +
              `The suspended ${license.licenseTypeId?.name || 'license'} cannot be reactivated.`
            )
          );
        }
      }
    }

    // 4. Check if parent is still suspended
    if (license.parentLicenseId) {
      const parent = await licenseModel
        .findById(license.parentLicenseId)
        .session(session);

      if (parent && parent.status === "suspended") {
        return next(
          new ApiError(
            400,
            "Cannot reactivate: Parent license is still suspended"
          )
        );
      }
    }

    // 5. Calculate suspended duration and extend license
    const now = new Date();
    const suspendedAt = new Date(license.suspendedAt);
    const daysSuspended = Math.ceil(
      (now - suspendedAt) / (1000 * 60 * 60 * 24)
    );

    console.log(`⏱️ License was suspended for ${daysSuspended} days`);

    // ✅ EXTEND the expiry date by suspended duration
    const newEndDate = new Date(license.endDate);
    newEndDate.setDate(newEndDate.getDate() + daysSuspended);

    console.log(`📅 Extending expiry from ${license.endDate.toDateString()} to ${newEndDate.toDateString()}`);

    // Check if already expired (even with extension)
    if (now > newEndDate) {
      license.status = "expired";
      license.endDate = newEndDate;
    } else {
      license.status = license.previousStatus || "active";
      license.endDate = newEndDate; // ✅ Set new extended date
      license.previousStatus = "suspended";
    }

    license.reactivatedAt = now;
    license.reactivatedBy = currentUserId;
    license.suspendedDays = (license.suspendedDays || 0) + daysSuspended; // Track total suspended time

    await license.save({ session });

    // 6. CASCADE: Reactivate child licenses
    const reactivatedChildren = await reactivateChildLicenses(
      licenseId,
      currentUserId,
      session
    );

    // 7. Update user's active licenses if customer
    if (license.ownerUserId.role === "customer" && license.status === "active") {
      await User.findByIdAndUpdate(
        license.ownerUserId._id,
        {
          $addToSet: { activeLicenseId: licenseId },
        },
        { session }
      );
    }

    // 8. Send reactivation emails (customer + allocator + company)
    afterCommit(res, async () => {
      try {
        const productName = license.productId?.name || "Your Product";
        const reactivatedAt = new Date();
        const newExpiryDate = license.endDate?.toDateString();

        // Email 1: Customer
        await sendReactivationEmail({
          to: license.ownerUserId.email,
          userName: license.ownerUserId.name,
          productName,
          licenseKey: license.licenseKey,
          reactivatedBy: currentUser.name,
          reactivatedAt,
          expiryDate: license.endDate,
        });

        // Email 2 & 3: Find allocator + company users
        let allocator = null;
        if (license.parentLicenseId) {
          const parentLicense = await licenseModel
            .findById(license.parentLicenseId)
            .populate("ownerUserId", "name email role")
            .lean();

          if (
            parentLicense?.ownerUserId &&
            ["distributor", "channel_partner"].includes(parentLicense.ownerUserId.role)
          ) {
            allocator = parentLicense.ownerUserId;

            // Email 2: Allocator notification
            await sendAllocatorLicenseReactivationNotificationEmail({
              to: allocator.email,
              allocatorName: allocator.name,
              allocatorRole: allocator.role,
              customerName: license.ownerUserId.name,
              customerEmail: license.ownerUserId.email,
              productName,
              licenseKey: license.licenseKey,
              reactivatedBy: currentUser.name,
              reactivatedAt,
              newExpiryDate,
            });
          }
        }

        // Email 3: All company users
        const companyUsers = await User.find({ role: "company" }).select("name email").lean();
        for (const companyUser of companyUsers) {
          await sendCompanyLicenseReactivationNotificationEmail({
            to: companyUser.email,
            companyUserName: companyUser.name,
            customerName: license.ownerUserId.name,
            customerEmail: license.ownerUserId.email,
            productName,
            licenseKey: license.licenseKey,
            reactivatedBy: currentUser.name,
            reactivatedAt,
            newExpiryDate,
            allocatorName: allocator?.name || null,
            allocatorRole: allocator?.role || null,
          });
        }
      } catch (emailError) {
        console.error("Failed to send reactivation emails:", emailError);
      }
    });

    await recordAudit({ action: "license.reactivate", entityType: "license", entityId: license._id, after: { status: license.status, endDate: license.endDate }, meta: { cascaded: reactivatedChildren.length }, req });
    afterCommit(res, () => emitForLicenses("license.reactivated", [license, ...reactivatedChildren], { rootLicenseId: String(license._id) }));
    sendResponse(res, 200, "License reactivated successfully", {
      reactivatedLicense: license,
      totalReactivated: 1 + reactivatedChildren.length,
      cascadedLicenses: reactivatedChildren,
    });
  }
);

// ----------------------------------------------------------------------
// REQUEST SUSPENSION (For Distributors & Channel Partners)
// ----------------------------------------------------------------------
export const requestSuspension = catchAsync(async (req, res, next) => {
  const { licenseId } = req.params;
  const { reason } = req.body;
  const currentUserId = req.user.userid;

  if (!reason || !reason.trim()) {
    return next(new ApiError(400, "Suspension reason is required"));
  }

  // 1. Fetch the license
  const license = await licenseModel
    .findById(licenseId)
    .populate("ownerUserId", "name email role")
    .populate("licenseTypeId", "name")
    .populate("productId", "name");

  if (!license) {
    return next(new ApiError(404, "License not found"));
  }

  // 2. Fetch current user
  const currentUser = await User.findById(currentUserId);

  // 3. Only distributors and channel partners can request
  if (!["distributor", "channel_partner"].includes(currentUser.role)) {
    return next(
      new ApiError(403, "Only distributors and channel partners can request suspension")
    );
  }

  // ✅ 4. NEW: Verify the user has permission for this license
  // They must either:
  // a) Own a parent license of this license (they allocated it)
  // b) Own this license directly (but this would be weird for customer licenses)
  
  let hasPermission = false;

  // Check if they own a parent license
  if (license.parentLicenseId) {
    const parentLicense = await licenseModel.findById(license.parentLicenseId);
    if (parentLicense && String(parentLicense.ownerUserId) === String(currentUserId)) {
      hasPermission = true;
    }
  }

  // Or check if they own the license directly
  if (String(license.ownerUserId._id) === String(currentUserId)) {
    hasPermission = true;
  }

  if (!hasPermission) {
    return next(
      new ApiError(403, "You do not have permission to request suspension for this license")
    );
  }

  // ✅ 5. Check if license is already suspended
  if (license.status === "suspended") {
    return next(new ApiError(400, "License is already suspended"));
  }

  // ✅ 6. Check if there's already a pending request for this license
  const existingRequest = await SuspensionRequest.findOne({
    licenseId: license._id,
    requestType: "suspension",
    status: "pending",
  });

  if (existingRequest) {
    return next(new ApiError(400, "A suspension request for this license is already pending"));
  }

  // 7. Save suspension request to database
  const suspensionRequest = await SuspensionRequest.create({
    licenseId: license._id,
    requestType: "suspension",
    requestedBy: currentUserId,
    reason: reason.trim(),
    status: "pending",
  });

  // 8. Populate for response
  await suspensionRequest.populate([
    { path: "requestedBy", select: "name email role" },
    {
      path: "licenseId",
      populate: [
        { path: "ownerUserId", select: "name email role" },
        { path: "productId", select: "name" },
        { path: "licenseTypeId", select: "name" },
      ],
    },
  ]);

  // 9. Send email notification to company admins
  afterCommit(res, async () => {
    try {
      const companyUsers = await User.find({ role: "company" }).select("email name");

      for (const companyUser of companyUsers) {
        await sendSuspensionRequestEmail({
          to: companyUser.email,
          companyUserName: companyUser.name,
          requesterName: currentUser.name,
          requesterRole: currentUser.role,
          reason: reason.trim(),
          licenseOwner: license.ownerUserId.name,
          licenseOwnerEmail: license.ownerUserId.email,
          product: license.productId.name,
          licenseType: license.licenseTypeId.name,
          licenseId: license._id,
        });
      }
    } catch (emailError) {
      console.error("Failed to send suspension request email:", emailError);
    }
  });

  sendResponse(res, 201, "Suspension request submitted successfully", {
    request: suspensionRequest,
  });
});

// ----------------------------------------------------------------------
// REQUEST REACTIVATION (For Distributors & Channel Partners)
// ----------------------------------------------------------------------
export const requestReactivation = catchAsync(async (req, res, next) => {
  const { licenseId } = req.params;
  const currentUserId = req.user.userid;

  // 1. Fetch the license
  const license = await licenseModel
    .findById(licenseId)
    .populate("ownerUserId", "name email role")
    .populate("licenseTypeId", "name")
    .populate("productId", "name");

  if (!license) {
    return next(new ApiError(404, "License not found"));
  }

  if (license.status !== "suspended") {
    return next(new ApiError(400, "License is not suspended"));
  }

  // 2. Fetch current user
  const currentUser = await User.findById(currentUserId);

  // 3. Only distributors and channel partners can request
  if (!["distributor", "channel_partner"].includes(currentUser.role)) {
    return next(
      new ApiError(403, "Only distributors and channel partners can request reactivation")
    );
  }

  // ✅ 4. NEW: Verify permission
  let hasPermission = false;

  if (license.parentLicenseId) {
    const parentLicense = await licenseModel.findById(license.parentLicenseId);
    if (parentLicense && String(parentLicense.ownerUserId) === String(currentUserId)) {
      hasPermission = true;
    }
  }

  if (String(license.ownerUserId._id) === String(currentUserId)) {
    hasPermission = true;
  }

  if (!hasPermission) {
    return next(
      new ApiError(403, "You do not have permission to request reactivation for this license")
    );
  }

  // ✅ 5. Check for existing pending request
  const existingRequest = await SuspensionRequest.findOne({
    licenseId: license._id,
    requestType: "reactivation",
    status: "pending",
  });

  if (existingRequest) {
    return next(new ApiError(400, "A reactivation request for this license is already pending"));
  }

  // 6. Save reactivation request to database
  const reactivationRequest = await SuspensionRequest.create({
    licenseId: license._id,
    requestType: "reactivation",
    requestedBy: currentUserId,
    status: "pending",
  });

  // 7. Populate for response
  await reactivationRequest.populate([
    { path: "requestedBy", select: "name email role" },
    {
      path: "licenseId",
      populate: [
        { path: "ownerUserId", select: "name email role" },
        { path: "productId", select: "name" },
        { path: "licenseTypeId", select: "name" },
      ],
    },
  ]);

  // 8. Send email notification to company admins
  afterCommit(res, async () => {
    try {
      const companyUsers = await User.find({ role: "company" }).select("email name");

      for (const companyUser of companyUsers) {
        await sendReactivationRequestEmail({
          to: companyUser.email,
          companyUserName: companyUser.name,
          requesterName: currentUser.name,
          requesterRole: currentUser.role,
          licenseOwner: license.ownerUserId.name,
          licenseOwnerEmail: license.ownerUserId.email,
          product: license.productId.name,
          licenseType: license.licenseTypeId.name,
          suspensionReason: license.suspensionReason,
          licenseId: license._id,
        });
      }
    } catch (emailError) {
      console.error("Failed to send reactivation request email:", emailError);
    }
  });

  sendResponse(res, 201, "Reactivation request submitted successfully", {
    request: reactivationRequest,
  });
});

// ----------------------------------------------------------------------
// HELPER: Check suspension permission
// ----------------------------------------------------------------------
function checkSuspensionPermission(suspenderRole, targetRole) {
  // Only company can actually suspend
  const suspensionRules = {
    company: ["distributor", "channel_partner", "customer"],
    distributor: [],
    channel_partner: [],
    customer: [],
  };

  return (
    suspensionRules[suspenderRole] &&
    suspensionRules[suspenderRole].includes(targetRole)
  );
}

// ----------------------------------------------------------------------
// HELPER: Recursively suspend child licenses
// ----------------------------------------------------------------------
async function suspendChildLicenses(parentId, suspendedBy, reason, session) {
  // Finished licenses (revoked, upgraded, renewed, expired) keep their status;
  // already-suspended ones are left as they are
  const children = await licenseModel
    .find({ parentLicenseId: parentId, status: { $in: ["active", "queued", "inactive"] } })
    .session(session);

  const suspended = [];

  for (const child of children) {
    if (child.status !== "suspended") {
      child.previousStatus = child.status;
      child.status = "suspended";
      child.suspendedAt = new Date();
      child.suspendedBy = suspendedBy;
      child.suspensionReason = `Cascaded: ${reason || "Parent license suspended"}`;

      await child.save({ session });
      suspended.push(child);

      // Recursively suspend grandchildren
      const grandchildren = await suspendChildLicenses(
        child._id,
        suspendedBy,
        reason,
        session
      );
      suspended.push(...grandchildren);
    }
  }

  return suspended;
}

// ----------------------------------------------------------------------
// HELPER: Recursively reactivate child licenses
// ----------------------------------------------------------------------
async function reactivateChildLicenses(parentId, reactivatedBy, session) {
  // Only undo suspensions the parent cascaded; a child suspended on its own stays suspended
  const children = await licenseModel
    .find({ parentLicenseId: parentId, status: "suspended", suspensionReason: /^Cascaded:/ })
    .session(session);

  const reactivated = [];

  for (const child of children) {
    const now = new Date();
    const childSuspendedAt = new Date(child.suspendedAt);
    const childDaysSuspended = Math.ceil(
      (now - childSuspendedAt) / (1000 * 60 * 60 * 24)
    );

    const newChildEndDate = new Date(child.endDate);
    newChildEndDate.setDate(newChildEndDate.getDate() + childDaysSuspended);

    if (now > newChildEndDate) {
      child.status = "expired";
    } else {
      child.status = child.previousStatus || "active";
    }

    child.endDate = newChildEndDate;
    child.suspendedDays = (child.suspendedDays || 0) + childDaysSuspended;
    child.reactivatedAt = now;
    child.reactivatedBy = reactivatedBy;

    await child.save({ session });
    reactivated.push(child);

    // Recursively reactivate grandchildren
    const grandchildren = await reactivateChildLicenses(
      child._id,
      reactivatedBy,
      session
    );
    reactivated.push(...grandchildren);
  }

  return reactivated;
}

// ----------------------------------------------------------------------
// GET SUSPENDED LICENSES (For management view)
// ----------------------------------------------------------------------
export const getSuspendedLicenses = catchAsync(async (req, res, next) => {
  const currentUserId = req.user.userid;
  const currentUser = await User.findById(currentUserId).lean();

  // Build filter based on role
  let filter = { status: "suspended" };

  if (currentUser.role !== "company") {
    // Only show licenses they own or allocated
    const ownedLicenses = await licenseModel
      .find({ ownerUserId: currentUserId })
      .select("_id")
      .lean();

    const ownedIds = ownedLicenses.map((l) => l._id);

    filter = {
      status: "suspended",
      $or: [
        { ownerUserId: currentUserId },
        { parentLicenseId: { $in: ownedIds } },
      ],
    };
  }

  const suspendedLicenses = await licenseModel
    .find(filter)
    .populate("ownerUserId", "name email role")
    .populate("suspendedBy", "name role")
    .populate("licenseTypeId", "name")
    .populate("productId", "name")
    .sort({ suspendedAt: -1 })
    .lean();

  sendResponse(res, 200, "Suspended licenses fetched", {
    total: suspendedLicenses.length,
    licenses: suspendedLicenses,
  });
});

// ----------------------------------------------------------------------
// GET PENDING REQUESTS (For company dashboard)
// ----------------------------------------------------------------------
export const getPendingRequests = catchAsync(async (req, res, next) => {
  const { productId } = req.query; // ✅ ADD THIS LINE

  // Build filter with product support
  const filter = { status: "pending" };
  
  // ✅ ADD PRODUCT FILTER
  if (productId) {
    filter.licenseId = { $exists: true }; // Ensure licenseId exists
  }

  const requests = await SuspensionRequest.find(filter)
    .populate("requestedBy", "name email role")
    .populate({
      path: "licenseId",
      populate: [
        { path: "ownerUserId", select: "name email role" },
        { path: "productId", select: "name" },
        { path: "licenseTypeId", select: "name" },
      ],
    })
    .sort({ createdAt: -1 })
    .lean();

  // ✅ FILTER BY PRODUCT AFTER POPULATION (since productId is nested)
  let filteredRequests = requests;
  if (productId) {
    filteredRequests = requests.filter(
      (req) => 
        req.licenseId?.productId?._id?.toString() === productId ||
        req.licenseId?.productId?.toString() === productId
    );
  }

  sendResponse(res, 200, "Pending requests fetched successfully", {
    total: filteredRequests.length,
    requests: filteredRequests,
  });
});

// ----------------------------------------------------------------------
// GET MY PENDING REQUESTS (For Distributors & Channel Partners)
// ----------------------------------------------------------------------
export const getMyPendingRequests = catchAsync(async (req, res, next) => {
  const currentUserId = req.user.userid;

  const requests = await SuspensionRequest.find({ 
    requestedBy: currentUserId,
    status: "pending"
  })
    .populate("requestedBy", "name email role")
    .populate({
      path: "licenseId",
      populate: [
        { path: "ownerUserId", select: "name email role" },
        { path: "productId", select: "name" },
        { path: "licenseTypeId", select: "name" },
      ],
    })
    .sort({ createdAt: -1 })
    .lean();

  // Create a map for quick lookup
  const requestMap = {};
  requests.forEach(req => {
    if (req.licenseId?._id) {
      requestMap[req.licenseId._id] = {
        type: req.requestType,
        status: req.status,
        requestId: req._id
      };
    }
  });

  sendResponse(res, 200, "My pending requests fetched successfully", {
    total: requests.length,
    requests,
    requestMap, // ✅ Send formatted map for easy frontend consumption
  });
});

// ----------------------------------------------------------------------
// APPROVE REQUEST
// ----------------------------------------------------------------------
export const approveRequest = withTransaction(
  async (req, res, next, session) => {
    const { requestId } = req.params;
    const currentUserId = req.user.userid;

    const request = await SuspensionRequest.findById(requestId).session(session);

    if (!request) {
      return next(new ApiError(404, "Request not found"));
    }

    if (request.status !== "pending") {
      return next(new ApiError(400, "Request has already been processed"));
    }

    // Update request status
    request.status = "approved";
    request.processedBy = currentUserId;
    request.processedAt = new Date();
    await request.save({ session });

    // Execute the actual suspension/reactivation
    if (request.requestType === "suspension") {
      const license = await licenseModel.findById(request.licenseId).session(session);

      if (license && license.status !== "suspended") {
        const previousStatus = license.status;
        license.status = "suspended";
        license.suspendedAt = new Date();
        license.suspendedBy = currentUserId;
        license.suspensionReason = request.reason;
        license.previousStatus = previousStatus;
        await license.save({ session });

        // Suspend children
        await suspendChildLicenses(
          request.licenseId,
          currentUserId,
          request.reason,
          session
        );
      }
    } else if (request.requestType === "reactivation") {
      const license = await licenseModel.findById(request.licenseId).session(session);

      if (license && license.status === "suspended") {
        const now = new Date();
        const suspendedAt = new Date(license.suspendedAt);
        const daysSuspended = Math.ceil(
          (now - suspendedAt) / (1000 * 60 * 60 * 24)
        );

        const newEndDate = new Date(license.endDate);
        newEndDate.setDate(newEndDate.getDate() + daysSuspended);

        const newStatus = license.previousStatus || "active";

        if (now > newEndDate) {
          license.status = "expired";
        } else {
          license.status = newStatus;
          license.previousStatus = "suspended";
        }

        license.endDate = newEndDate;
        license.reactivatedAt = now;
        license.reactivatedBy = currentUserId;
        license.suspendedDays = (license.suspendedDays || 0) + daysSuspended;
        await license.save({ session });

        // Reactivate children
        await reactivateChildLicenses(request.licenseId, currentUserId, session);
      }
    }

    // ============================================================================
    // ✅ SEND EMAILS AFTER APPROVAL
    // ============================================================================
    afterCommit(res, async () => {
      try {
        const populatedRequest = await SuspensionRequest.findById(requestId)
          .populate("requestedBy", "name email role")
          .populate({
            path: "licenseId",
            populate: [
              { path: "ownerUserId", select: "name email role" },
              { path: "productId", select: "name" },
              { path: "licenseTypeId", select: "name" },
            ],
          })
          .lean();

        if (!populatedRequest) return;

        const requester = populatedRequest.requestedBy;
        const license = populatedRequest.licenseId;
        const customer = license?.ownerUserId;
        const productName = license?.productId?.name || "Your Product";
        const licenseKey = license?.licenseKey || "N/A";
        const approver = await User.findById(currentUserId).lean();

        // ✅ Fetch the UPDATED license to get the new expiry date after extension
        let newExpiryDate = null;
        if (request.requestType === "reactivation") {
          const updatedLicense = await licenseModel
            .findById(license?._id)
            .select("endDate")
            .lean();
          newExpiryDate = updatedLicense?.endDate || license?.endDate;
        }

        // ── Email 1: Notify the CP/Distributor who raised the request ──
        if (requester?.email) {
          await sendRequestApprovedEmail({
            to: requester.email,
            userName: requester.name,
            requesterRole: requester.role,
            requestType: populatedRequest.requestType,
            productName,
            licenseKey,
            customerName: customer?.name || "N/A",
            customerEmail: customer?.email || "N/A",
            reason: populatedRequest.reason || null,
            approvedBy: approver?.name || "Company Admin",
            approvedAt: new Date(),
            newExpiryDate,
          });
          console.log(`✅ Approval notification sent to requester: ${requester.email}`);
        }

        // ── Email 2: Notify the Customer ──
        if (customer?.email) {
          if (populatedRequest.requestType === "suspension") {
            await sendSuspensionEmail({
              to: customer.email,
              userName: customer.name,
              productName,
              licenseKey,
              reason: populatedRequest.reason || "No reason provided",
              suspendedBy: approver?.name || "Company Admin",
              suspendedAt: new Date(),
            });
          } else if (populatedRequest.requestType === "reactivation") {
            await sendReactivationEmail({
              to: customer.email,
              userName: customer.name,
              productName,
              licenseKey,
              reactivatedBy: approver?.name || "Company Admin",
              reactivatedAt: new Date(),
              expiryDate: license?.endDate,
            });
          }
          console.log(`✅ Action notification sent to customer: ${customer.email}`);
        }

        console.log("✅ All approval emails sent successfully");
      } catch (emailError) {
        console.error("❌ Failed to send approval emails:", emailError.message);
      }
    });

    await recordAudit({ action: `license_request.approve_${request.requestType}`, entityType: "suspension_request", entityId: request._id, meta: { licenseId: request.licenseId }, req });
    afterCommit(res, () => emitForLicenses(request.requestType === "suspension" ? "license.suspended" : "license.reactivated", [request.licenseId], { viaRequest: String(request._id) }));
    sendResponse(res, 200, "Request approved and processed successfully", {
      request,
    });
  }
);

// ----------------------------------------------------------------------
// REJECT REQUEST
// ----------------------------------------------------------------------
export const rejectRequest = catchAsync(async (req, res, next) => {
  const { requestId } = req.params;
  const { rejectionReason } = req.body;
  const currentUserId = req.user.userid;

  const request = await SuspensionRequest.findById(requestId);

  if (!request) {
    return next(new ApiError(404, "Request not found"));
  }

  if (request.status !== "pending") {
    return next(new ApiError(400, "Request has already been processed"));
  }

  request.status = "rejected";
  request.processedBy = currentUserId;
  request.processedAt = new Date();
  request.rejectionReason = rejectionReason || "No reason provided";
  await request.save();

  // ============================================================================
  // ✅ SEND REJECTION EMAIL TO CP/DISTRIBUTOR WHO RAISED THE REQUEST
  // ============================================================================
  afterCommit(res, async () => {
    try {
      const populatedRequest = await SuspensionRequest.findById(requestId)
        .populate("requestedBy", "name email role")
        .populate({
          path: "licenseId",
          populate: [
            { path: "ownerUserId", select: "name email role" },
            { path: "productId", select: "name" },
            { path: "licenseTypeId", select: "name" },
          ],
        })
        .lean();

      if (!populatedRequest) return;

      const requester = populatedRequest.requestedBy;
      const license = populatedRequest.licenseId;
      const customer = license?.ownerUserId;
      const productName = license?.productId?.name || "Your Product";
      const licenseKey = license?.licenseKey || "N/A";
      const rejecter = await User.findById(currentUserId).lean();

      if (requester?.email) {
        await sendRequestRejectedEmail({
          to: requester.email,
          userName: requester.name,
          requesterRole: requester.role,
          requestType: populatedRequest.requestType,
          productName,
          licenseKey,
          customerName: customer?.name || "N/A",
          customerEmail: customer?.email || "N/A",
          rejectionReason: rejectionReason || "No reason provided",
          rejectedBy: rejecter?.name || "Company Admin",
          rejectedAt: new Date(),
        });
        console.log(`✅ Rejection notification sent to requester: ${requester.email}`);
      }

      console.log("✅ Rejection email sent successfully");
    } catch (emailError) {
      console.error("❌ Failed to send rejection email:", emailError.message);
    }
  });

  await recordAudit({ action: `license_request.reject_${request.requestType}`, entityType: "suspension_request", entityId: request._id, meta: { licenseId: request.licenseId, rejectionReason: request.rejectionReason }, req });
  sendResponse(res, 200, "Request rejected successfully", {
    request,
  });
});

// ----------------------------------------------------------------------
// CANCEL REQUEST (For Distributors & Channel Partners)
// ----------------------------------------------------------------------
export const cancelRequest = catchAsync(async (req, res, next) => {
  const { requestId } = req.params;
  const currentUserId = req.user.userid;

  const request = await SuspensionRequest.findById(requestId);

  if (!request) {
    return next(new ApiError(404, "Request not found"));
  }

  // Only the requester can cancel their own request
  if (String(request.requestedBy) !== String(currentUserId)) {
    return next(new ApiError(403, "You can only cancel your own requests"));
  }

  if (request.status !== "pending") {
    return next(new ApiError(400, "Only pending requests can be cancelled"));
  }

  request.status = "cancelled";
  request.processedAt = new Date();
  await request.save();

  sendResponse(res, 200, "Request cancelled successfully", {
    request,
  });
});

