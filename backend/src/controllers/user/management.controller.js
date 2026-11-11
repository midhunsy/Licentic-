// Partner and customer lists, deactivation and reactivation
import { recordAudit } from "../../services/audit.service.js";
import RefreshToken from "../../models/refreshToken.model.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import User from "../../models/user.model.js";
import ApiError from "../../utils/ApiError.js";
import { withTransaction } from "../../utils/transaction.js";
import { deactivateCustomer, restoreCustomerLicenses, afterCustomerRestored, deletionBlockers } from "./lifecycle.controller.js";
import licenseModel from "../../models/license.model.js";
import { partnerNetwork } from "../../services/partnerScope.service.js";
import { sendAccountDeactivationEmail, sendAccountReactivationEmail, sendCompanyUserDeactivationNotificationEmail, sendCompanyUserReactivationNotificationEmail } from "../../services/email/email.service.js";
import { inviteStatus, neverChosePassword } from "../../services/invite.service.js";

// Whether someone still has to choose a password (and so can be sent an invitation link)
const withPasswordState = ({ passwordChangedAt, isDefaultPassword, ...u }) => ({
  ...u,
  awaitingPassword:
    ["pending", "expired"].includes(inviteStatus(u)) || isDefaultPassword === true || neverChosePassword({ ...u, passwordChangedAt }),
});

export const getBelowRoleUsers = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;

  // Find the requesting user
  const requestingUser = await User.findById(userId).sort({createdAt: -1});
  if (!requestingUser) {
    return next(new ApiError(404, "Requesting user not found"));
  }

  // Define the role hierarchy (highest to lowest)
  const roleHierarchy = [
    "company",
    "distributor",
    "channel_partner",
    "customer",
  ];

  // Find the index of the requesting user's role
  const requestingUserRoleIndex = roleHierarchy.indexOf(requestingUser.role);
  if (requestingUserRoleIndex === -1) {
    return next(new ApiError(400, "Invalid role for requesting user"));
  }

  // Get roles below the requesting user (lower in hierarchy)
  // If requesting user is "company", belowRoles = ["distributor", "channel_partner", "customer"]
  // If requesting user is "distributor", belowRoles = ["channel_partner", "customer"]
  // If requesting user is "channel_partner", belowRoles = ["customer"]
  // If requesting user is "customer", belowRoles = [] (no one below customer)
  const belowRoles = roleHierarchy.slice(requestingUserRoleIndex + 1);

  // If no roles below (like for customer), return empty array
  if (belowRoles.length === 0) {
    return sendResponse(res, 200, "No users found below your role level", {
      count: 0,
      users: [],
    });
  }

  // Fetch users with roles below the requesting user's role (exclude deleted)
  // Partners: only their own people, and only the fields a picker needs
  const isPartner = ["distributor", "channel_partner"].includes(requestingUser.role);
  const users = await User.find({
    role: { $in: belowRoles },
    isDeleted: { $ne: true }, // Exclude deactivated users
    ...(isPartner ? { _id: { $in: [...(await partnerNetwork(requestingUser))] } } : {}),
  })
    .select(isPartner ? "name email role orgName createdAt isActive parentDistributor" : "-password -__v")
    .sort({ createdAt: -1 });

  sendResponse(res, 200, "Users retrieved successfully", {
    count: users.length,
    users,
  });
});

export const getRoleUsers = catchAsync(async (req, res, next) => {
  const currentUserId = req.user.userid;
  
  console.log("🔍 getRoleUsers called by:", currentUserId);
  
  const currentUser = await User.findById(currentUserId);
  
  if (!currentUser) {
    return next(new ApiError(404, "Current user not found"));
  }
  
  console.log("👤 Current user role:", currentUser.role);

  // FIXED: Handle both missing and false isDeleted fields
  let filter = { 
    $or: [
      { isDeleted: false },
      { isDeleted: { $exists: false } }
    ]
  };

  // Based on current user's role, determine which users they can allocate to
  if (currentUser.role === "company") {
    filter.role = { $in: ["distributor", "channel_partner", "customer"] };
  } else if (currentUser.role === "distributor") {
    filter.role = { $in: ["channel_partner", "customer"] };
  } else if (currentUser.role === "channel_partner") {
    filter.role = "customer";
  } else {
    return next(new ApiError(403, "You don't have permission to allocate licenses"));
  }
  // A partner sees only their own channel partners and customers, never another partner's
  if (["distributor", "channel_partner"].includes(currentUser.role)) {
    filter._id = { $in: [...(await partnerNetwork(currentUser))] };
  }

  console.log("🔍 Query filter:", JSON.stringify(filter));

  const users = await User.find(filter)
    .select("name email role createdAt")
    .sort({ createdAt: -1 })
    .lean();

  console.log("📊 Users found:", users.length);
  // console.log("📊 Users:", users.map(u => `${u.name} (${u.role})`));

  sendResponse(res, 200, "Users fetched successfully", { users });
});

// fetch distributors for partner program re-assignment
export const fetchDistributors = catchAsync(async (req, res, next) => {
  const distributors = await User.find({ role: "distributor" }).select(
    "-password -__v -createdAt -updatedAt -activeLicenseId -ownedLicenseId"
  );

  sendResponse(res, 200, "Distributors retrieved successfully", {
    distributors,
  });
});

// ----------------------------------------------------------------------
// GET ACTIVE USERS FOR MANAGEMENT (Distributors & Channel Partners)
// ----------------------------------------------------------------------
export const getActiveUsersForManagement = catchAsync(async (req, res, next) => {
  const currentUserId = req.user.userid;
  const { productId } = req.query; // ✅ ADD THIS LINE
  
  const currentUser = await User.findById(currentUserId).lean();

  if (currentUser.role !== "company") {
    return next(new ApiError(403, "Only company can view user management"));
  }

  // ✅ NEW: If productId filter is provided, find users who have licenses for that product
  if (productId) {
    // Find all active (non-revoked) licenses for this product
    const licensesForProduct = await licenseModel
      .find({
        productId: productId,
        status: { $ne: "revoked" },
      })
      .select("ownerUserId")
      .lean();

    // Get unique user IDs who own licenses for this product
    const userIdsWithProduct = [
      ...new Set(licensesForProduct.map((l) => String(l.ownerUserId))),
    ];

    // Find active users who have licenses for this product
    const activeUsers = await User.find({
      _id: { $in: userIdsWithProduct }, // ✅ Only users with this product
      role: { $in: ["distributor", "channel_partner", "customer"] },
      $or: [{ isDeleted: false }, { isDeleted: { $exists: false } }],
    })
      .select("name email role orgName stateCode parentDistributor createdAt isActive isDeleted invite passwordChangedAt addedBy isDefaultPassword")
      .sort({ createdAt: -1 })
      .lean();

    return sendResponse(res, 200, "Active users fetched", {
      total: activeUsers.length,
      users: activeUsers.map(withPasswordState),
      filteredBy: { productId }, // ✅ Include filter info
    });
  }

  // ✅ ORIGINAL QUERY (no product filter)
  const activeUsers = await User.find({
    role: { $in: ["distributor", "channel_partner", "customer"] },
    $or: [{ isDeleted: false }, { isDeleted: { $exists: false } }],
  })
    .select("name email role orgName stateCode parentDistributor createdAt isActive isDeleted invite passwordChangedAt addedBy isDefaultPassword")
    .sort({ createdAt: -1 })
    .lean();

  sendResponse(res, 200, "Active users fetched", {
    total: activeUsers.length,
    users: activeUsers.map(withPasswordState),
  });
});
// ----------------------------------------------------------------------
// GET DEACTIVATION IMPACT (Preview before deactivating) - ✅ FIXED
// ----------------------------------------------------------------------
export const getDeactivationImpact = catchAsync(async (req, res, next) => {
  const { userId } = req.params;

  const userToDeactivate = await User.findById(userId).lean();
  if (!userToDeactivate) {
    return next(new ApiError(404, "User not found"));
  }

  if (!["distributor", "channel_partner", "customer"].includes(userToDeactivate.role)) {
    return next(
      new ApiError(400, "Can only deactivate distributors, channel partners or customers")
    );
  }

  // Whether the account could instead be erased for good (no licenses, payments, partners)
  const deleteBlockers = await deletionBlockers(userToDeactivate._id);

  if (userToDeactivate.role === "customer") {
    const toSuspend = await licenseModel.countDocuments({ ownerUserId: userId, status: { $in: ["active", "queued"] } });
    return sendResponse(res, 200, "Deactivation impact calculated", {
      impact: { role: "customer", licensesToSuspend: toSuspend, customersAffected: 0, licensesToReclaim: 0, childDistributors: 0, childChannelPartners: 0, reclaimBreakdown: [] },
      canDelete: deleteBlockers.length === 0,
      deleteBlockers,
    });
  }

  // ✅ FIXED: Exclude revoked licenses (from previous deactivations)
  const ownedLicenses = await licenseModel
    .find({ 
      ownerUserId: userId,
      status: { $ne: 'revoked' }  // ✅ ADDED - Only count active licenses
    })
    .populate('licenseTypeId', 'name')
    .populate('productId', 'name')
    .lean();

  console.log("\n" + "=".repeat(60));
  console.log("📊 DEACTIVATION IMPACT ANALYSIS");
  console.log("=".repeat(60));
  console.log(`User: ${userToDeactivate.name} (${userToDeactivate.role})`);
  console.log(`User ID: ${userId}`);
  console.log(`Total active licenses owned: ${ownedLicenses.length}`);
  console.log("=".repeat(60));

  const ownedLicenseIds = ownedLicenses.map((l) => l._id);

  // ✅ DETAILED BREAKDOWN
  let totalToReclaim = 0;
  const reclaimBreakdown = [];

  ownedLicenses.forEach((license, index) => {
    const unitsToReclaim = license.remainingUnits || 0;
    totalToReclaim += unitsToReclaim;

    console.log(`\n📦 License ${index + 1}/${ownedLicenses.length}:`);
    console.log(`   ID: ${license._id}`);
    console.log(`   Product: ${license.productId?.name || 'Unknown'}`);
    console.log(`   License Type: ${license.licenseTypeId?.name || 'Unknown'}`);
    console.log(`   License Type ID: ${license.licenseTypeId?._id || 'Unknown'}`);
    console.log(`   Status: ${license.status}`);
    console.log(`   ────────────────────────────`);
    console.log(`   Total Units:     ${license.totalUnits}`);
    console.log(`   Allocated:       ${license.allocatedUnits}`);
    console.log(`   Remaining:       ${license.remainingUnits}`);
    console.log(`   ────────────────────────────`);
    console.log(`   ✅ Will Reclaim: ${unitsToReclaim} units`);

    if (unitsToReclaim > 0) {
      reclaimBreakdown.push({
        licenseId: license._id.toString(),
        product: license.productId?.name || 'Unknown',
        licenseType: license.licenseTypeId?.name || 'Unknown',
        licenseTypeId: license.licenseTypeId?._id?.toString() || null,
        totalUnits: license.totalUnits,
        allocatedUnits: license.allocatedUnits,
        remainingUnits: license.remainingUnits,
        unitsToReclaim
      });
    }
  });

  console.log("\n" + "=".repeat(60));
  console.log(`✅ TOTAL UNITS TO RECLAIM: ${totalToReclaim}`);
  console.log("=".repeat(60));

  // ✅ FIXED: Exclude revoked child licenses
  const customerLicenses = await licenseModel
    .find({
      parentLicenseId: { $in: ownedLicenseIds },
      totalUnits: 1,
      status: { $ne: 'revoked' }  // ✅ ADDED
    })
    .lean();

  console.log(`\n👥 Child licenses found: ${customerLicenses.length}`);

  if (customerLicenses.length > 0) {
    console.log("Child license breakdown:");
    customerLicenses.forEach((child, idx) => {
      console.log(`  ${idx + 1}. Owner: ${child.ownerUserId} (units: ${child.totalUnits})`);
    });
  }

  // Count unique customers
  const uniqueCustomers = new Set(
    customerLicenses.map((l) => String(l.ownerUserId))
  );

  console.log(`\n📊 Summary:`);
  console.log(`   Unique customers: ${uniqueCustomers.size}`);
  console.log(`   Total units to reclaim: ${totalToReclaim}`);
  
  // Calculate units to reclaim (already calculated above)
  const licensesToReclaim = totalToReclaim;

  // Find child distributors/CPs (if user is distributor) - ✅ FIXED: exclude deactivated users
  let childDistributors = 0;
  let childChannelPartners = 0;

  if (userToDeactivate.role === "distributor") {
    const childUsers = await User.find({
      _id: { $in: customerLicenses.map((l) => l.ownerUserId) },
      isDeleted: { $ne: true }  // ✅ ADDED - Exclude already deactivated users
    }).lean();

    childDistributors = childUsers.filter((u) => u.role === "distributor").length;
    childChannelPartners = childUsers.filter((u) => u.role === "channel_partner").length;
  }

  sendResponse(res, 200, "Deactivation impact calculated", {
    impact: {
      customersAffected: uniqueCustomers.size,
      licensesToReclaim,
      childDistributors,
      childChannelPartners,
      reclaimBreakdown,
    },
    canDelete: deleteBlockers.length === 0,
    deleteBlockers,
  });
});

// ----------------------------------------------------------------------
// GET ALL DEACTIVATED USERS (Company only)
// ----------------------------------------------------------------------
export const getDeactivatedUsers = catchAsync(async (req, res, next) => {
  const { productId } = req.query; // ✅ ADD THIS LINE

  // ✅ NEW: If productId filter is provided
  if (productId) {
    // Find all licenses (including revoked) for this product
    // We need to include revoked because deactivated users had their licenses revoked
    const licensesForProduct = await licenseModel
      .find({
        productId: productId,
        // Don't filter by status - include revoked licenses
      })
      .select("ownerUserId")
      .lean();

    // Get unique user IDs who had licenses for this product
    const userIdsWithProduct = [
      ...new Set(licensesForProduct.map((l) => String(l.ownerUserId))),
    ];

    // Find deactivated users who had licenses for this product
    const users = await User.find({
      _id: { $in: userIdsWithProduct }, // ✅ Only users with this product
      isDeleted: true,
      mergedInto: { $exists: false }, // folded into another account, not deactivated
      role: { $in: ["distributor", "channel_partner", "customer"] }, // ✅ Add role filter for safety
    })
      .populate("deletedBy", "name") // ✅ ADD THIS to get who deactivated them
      .select("name email role orgName stateCode parentDistributor createdAt isDeleted deletedAt deletedBy") // ✅ Include deletedBy
      .sort({ deletedAt: -1 })
      .lean();

    return sendResponse(res, 200, "Deactivated users fetched successfully", {
      count: users.length,
      users,
      filteredBy: { productId }, // ✅ Include filter info
    });
  }

  // ✅ ORIGINAL QUERY (no product filter)
  const users = await User.find({ 
    isDeleted: true,
    mergedInto: { $exists: false }, // folded into another account, not deactivated
    role: { $in: ["distributor", "channel_partner", "customer"] }, // ✅ Add role filter for safety
  })
    .populate("deletedBy", "name") // ✅ ADD THIS
    .select("name email role orgName stateCode parentDistributor createdAt isDeleted deletedAt deletedBy") // ✅ Include deletedBy
    .sort({ deletedAt: -1 })
    .lean();

  sendResponse(res, 200, "Deactivated users fetched successfully", {
    count: users.length,
    users,
  });
});
// ----------------------------------------------------------------------
// REACTIVATE USER (Company only)
// ----------------------------------------------------------------------
export const reactivateUser = catchAsync(async (req, res, next) => {
  const { userId } = req.params;
  const currentUserId = req.user.userid;

  // Verify current user is company
  const currentUser = await User.findById(currentUserId);
  if (!currentUser || currentUser.role !== "company") {
    return next(new ApiError(403, "Only company can reactivate users"));
  }

  const user = await User.findById(userId);
  if (!user) {
    return next(new ApiError(404, "User not found"));
  }

  if (!user.isDeleted) {
    return next(new ApiError(400, "User is already active"));
  }

  // Check role
  if (!["distributor", "channel_partner", "customer"].includes(user.role)) {
    return next(new ApiError(400, "Can only reactivate distributors, channel partners or customers"));
  }

  // Customers get back the licenses that were suspended when they were deactivated
  if (user.role === "customer") {
    const session = await User.startSession();
    let restored = [];
    try {
      await session.withTransaction(async () => {
        await User.updateOne({ _id: user._id }, { $set: { isDeleted: false, deletedAt: null, deletedBy: null } }, { session });
        restored = await restoreCustomerLicenses({ customer: user, currentUser, session });
      });
    } finally {
      await session.endSession();
    }
    await recordAudit({ action: "user.reactivate", entityType: "user", entityId: user._id, meta: { role: "customer", licensesRestored: restored.length }, req });
    afterCustomerRestored(res, { customer: user, currentUser, restored });
    return sendResponse(res, 200, "Customer reactivated", {
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      licensesRestored: restored.length,
      message: restored.length
        ? `${restored.length} license(s) restored; their end dates were extended by the days they were suspended.`
        : "The customer can sign in again.",
    });
  }

  // Reactivate user
  user.isDeleted = false;
  user.deletedAt = null;
  user.deletedBy = null;

  // ✅ CRITICAL: Clear license references to ensure clean slate
  // (This handles users deactivated before we added the clearing logic)
  user.ownedLicenseId = [];
  user.activeLicenseId = [];

  await user.save();
  await recordAudit({ action: "user.reactivate", entityType: "user", entityId: user._id, req });

  // Note: Old licenses remain revoked (historical record)
  // User starts with 0 licenses - company can allocate new ones if needed

  // Send reactivation emails (user + company)
  sendAccountReactivationEmail({
    to: user.email,
    userName: user.name,
    role: user.role,
    reactivatedBy: currentUser.name,
    reactivatedAt: new Date(),
  });

  sendCompanyUserReactivationNotificationEmail({
    to: currentUser.email,
    companyUserName: currentUser.name,
    targetUserName: user.name,
    targetUserEmail: user.email,
    role: user.role,
    reactivatedAt: new Date(),
  });

  sendResponse(res, 200, "User reactivated successfully", {
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    message: "User has been reactivated with 0 licenses. You can allocate new licenses from the license management section.",
  });
});

export const deactivateDistributorOrCP = withTransaction(
  async (req, res, next, session) => {
    const { userId } = req.params;
    const currentUserId = req.user.userid;

    // 1. Validate current user is company
    const currentUser = await User.findById(currentUserId).session(session);
    if (!currentUser || currentUser.role !== "company") {
      return next(
        new ApiError(403, "Only company can deactivate distributors/channel partners")
      );
    }

    // 2. Fetch user to deactivate
    const userToDeactivate = await User.findById(userId).session(session);
    if (!userToDeactivate) {
      return next(new ApiError(404, "User not found"));
    }

    // 3. Validate role
    if (!["distributor", "channel_partner", "customer"].includes(userToDeactivate.role)) {
      return next(
        new ApiError(400, "Can only deactivate distributors, channel partners or customers")
      );
    }

    // 4. Check if already deactivated
    if (userToDeactivate.isDeleted) {
      return next(new ApiError(400, "User is already deactivated"));
    }

    // Customers: sign-in blocked and licenses suspended (restored on reactivation)
    if (userToDeactivate.role === "customer") {
      return deactivateCustomer({ req, res, session, currentUser, customer: userToDeactivate });
    }

    // ============================================================
    // STEP A: FIND ALL ACTIVE LICENSES OWNED BY THIS USER
    // ============================================================
    // ✅ FIXED: Exclude revoked licenses from previous deactivations
    const ownedLicenses = await licenseModel
      .find({ 
        ownerUserId: userId,
        status: { $ne: 'revoked' }  // ✅ ADDED
      })
      .session(session);

    const ownedLicenseIds = ownedLicenses.map((l) => l._id);

    console.log(`\n🔍 Found ${ownedLicenses.length} active licenses for ${userToDeactivate.name}`);

    // ============================================================
    // STEP B–D: FOR EACH LICENSE — MOVE ITS ALLOCATIONS UP ONE LEVEL,
    // RETURN ITS UNUSED UNITS TO THE POOL THEY CAME FROM, THEN REVOKE IT
    // ============================================================
    // Allocations move to the revoked license's own parent (the company pool for a
    // distributor; the distributor for a channel partner). That keeps every pool's
    // allocated/remaining counts exact: the parent already counts those units.
    const reassignedUsers = {
      customers: [],
      distributors: [],
      channelPartners: [],
    };

    const unitsReclaimed = [];
    let childLicenseCount = 0;

    for (const license of ownedLicenses) {
      const parentId = license.parentLicenseId;

      const children = await licenseModel
        .find({ parentLicenseId: license._id, status: { $ne: "revoked" } })
        .populate("ownerUserId", "name email role")
        .session(session);
      childLicenseCount += children.length;

      for (const childLicense of children) {
        if (!parentId) continue; // a root license is never owned by a partner
        const childOwner = childLicense.ownerUserId;

        childLicense.parentLicenseId = parentId;
        childLicense.transferredAt = new Date();
        childLicense.transferredFrom = userId;
        childLicense.transferReason = `Parent ${userToDeactivate.role} deactivated`;
        await childLicense.save({ session });

        const reassignmentData = {
          userId: childOwner?._id,
          name: childOwner?.name,
          email: childOwner?.email,
          licenseId: childLicense._id,
        };

        if (childOwner?.role === "customer") {
          reassignedUsers.customers.push(reassignmentData);
        } else if (childOwner?.role === "distributor") {
          reassignedUsers.distributors.push(reassignmentData);
        } else if (childOwner?.role === "channel_partner") {
          reassignedUsers.channelPartners.push(reassignmentData);
        }
      }

      const unusedUnits = license.remainingUnits || 0;
      if (parentId && unusedUnits > 0) {
        await licenseModel.updateOne(
          { _id: parentId },
          { $inc: { allocatedUnits: -unusedUnits, remainingUnits: unusedUnits } },
          { session }
        );
        unitsReclaimed.push({
          productId: license.productId,
          units: unusedUnits,
          fromLicenseId: license._id,
          toLicenseId: parentId,
        });
      }

      // Revoke the deactivated user's license; its units now live with the parent
      license.status = "revoked";
      license.revokedAt = new Date();
      license.revocationReason = `Owner ${userToDeactivate.role} deactivated`;
      license.remainingUnits = 0;
      await license.save({ session });
    }

    // ============================================================
    // STEP E: MARK USER AS DELETED
    // ============================================================
    userToDeactivate.isDeleted = true;
    userToDeactivate.tokenVersion = (userToDeactivate.tokenVersion || 0) + 1; // ends every session
    userToDeactivate.deletedAt = new Date();
    userToDeactivate.deletedBy = currentUserId;

    // ✅ CRITICAL: Clear all license references so reactivation starts fresh
    userToDeactivate.ownedLicenseId = [];
    userToDeactivate.activeLicenseId = [];

    await userToDeactivate.save({ session });
    await RefreshToken.updateMany({ userId: userToDeactivate._id, revokedAt: null }, { $set: { revokedAt: new Date() } });

    await recordAudit({
      action: "user.deactivate",
      entityType: "user",
      entityId: userToDeactivate._id,
      meta: { licensesRevoked: ownedLicenses.length, unitsReclaimed, childLicenses: childLicenseCount },
      req,
    });

    console.log(`\n✅ User ${userToDeactivate.name} deactivated successfully`);
    console.log(`   Licenses revoked: ${ownedLicenses.length}`);
    console.log(`   Units reclaimed: ${unitsReclaimed.reduce((sum, u) => sum + u.units, 0)}`);
    console.log(`   Children reassigned: ${childLicenseCount}`);

    // ============================================================
    // STEP F: SEND DEACTIVATION EMAIL
    // ============================================================
    // Fire-and-forget — do not await inside transaction to avoid delays
    const totalUnitsReclaimed = unitsReclaimed.reduce((sum, u) => sum + u.units, 0);

    sendAccountDeactivationEmail({
      to: userToDeactivate.email,
      userName: userToDeactivate.name,
      role: userToDeactivate.role,
      deactivatedBy: currentUser.name,
      deactivatedAt: new Date(),
      licensesRevoked: ownedLicenses.length,
    });

    sendCompanyUserDeactivationNotificationEmail({
      to: currentUser.email,
      companyUserName: currentUser.name,
      targetUserName: userToDeactivate.name,
      targetUserEmail: userToDeactivate.email,
      role: userToDeactivate.role,
      deactivatedAt: new Date(),
      licensesRevoked: ownedLicenses.length,
      customersReassigned: childLicenseCount,
      unitsReclaimed: totalUnitsReclaimed,
    });

    // ============================================================
    // RESPONSE
    // ============================================================
    sendResponse(res, 200, "User deactivated successfully", {
      deactivatedUser: {
        id: userToDeactivate._id,
        name: userToDeactivate.name,
        role: userToDeactivate.role,
      },
      customersReassigned: reassignedUsers.customers.length,
      distributorsReassigned: reassignedUsers.distributors.length,
      channelPartnersReassigned: reassignedUsers.channelPartners.length,
      licensesReclaimed: unitsReclaimed.reduce((sum, u) => sum + u.units, 0),
      details: {
        reassignedUsers,
        unitsReclaimed,
      },
    });
  }
);

