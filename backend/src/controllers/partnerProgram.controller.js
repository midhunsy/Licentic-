import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/ApiError.js";
import { PartnerProgram } from "../models/partnerProgram.model.js";
import User from "../models/user.model.js"; // ✅ ADDED
import { sendPartnerCredentialsEmail } from "../services/email/email.service.js"; // ✅ ADDED
import {
  getAllPartnerApplicationsForCompany,
  getPendingPartnerApplicationsForDistributors,
  registerPartnerService,
  validateDistributorAssignment,
  getPartnerProgramStats,
  generateTempPassword,
  dashboardLoginUrl,
} from "../services/partnerProgram.service.js";
import Product from "../models/product.model.js"; // ✅ ADD THIS
import { resolveTenantForPublicRequest } from "../services/tenant.service.js";
import { recordAudit } from "../services/audit.service.js";

/**
 * Create new partner program application
 */
export const createPartnerProgram = catchAsync(async (req, res, next) => {
  const partnerProgramData = req.body;

  // Set initial distributor status based on joinAs
  if (partnerProgramData.partnershipDetails.joinAs === "distributor") {
    partnerProgramData.approval = {
      distributor: {
        status: "not_required",
      },
      company: {
        status: "pending",
      },
    };
  }

  // Public form: the application goes to the organization that owns the product (`source`)
  partnerProgramData.tenantId = await resolveTenantForPublicRequest({
    tenant: req.query.tenant,
    source: partnerProgramData.source,
  });

  const partnerProgram = await PartnerProgram.create(partnerProgramData);

  sendResponse(res, 201, "Partner program application submitted successfully", {
    partnerProgram,
  });
});

/**
 * Get all partner programs based on user role
 */
export const getAllPartnerPrograms = catchAsync(async (req, res, next) => {
  const { role, userid } = req.user;
  const { productId } = req.query;

  console.log("🔍 Fetching partner programs...");
  console.log("📦 Product ID from query:", productId);

  // ✅ If productId is provided, get the product name
  let productName = null;
  if (productId) {
    try {
      const product = await Product.findById(productId).select("name").lean();
      
      if (product) {
        productName = product.name;
        console.log("✅ Found product name:", productName);
      } else {
        console.log("⚠️ Product not found for ID:", productId);
      }
    } catch (error) {
      console.error("❌ Error finding product:", error);
    }
  }

  let partnerPrograms;

  if (role === "distributor") {
    partnerPrograms = await getPendingPartnerApplicationsForDistributors(
      userid, 
      productName
    );
  } else {
    partnerPrograms = await getAllPartnerApplicationsForCompany(productName);
  }

  console.log("📊 Found programs:", partnerPrograms.length);
  if (productName) {
    console.log("🔍 Filtered by product:", productName);
  }

  sendResponse(res, 200, "Partner programs retrieved successfully", {
    partnerPrograms,
    count: partnerPrograms.length,
    filteredBy: productId ? { productId, productName } : null,
  });
});

/**
 * Get single partner program by ID
 */
export const getPartnerProgramById = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  
  const partnerProgram = await PartnerProgram.findById(id)
    .populate("approval.distributor.distributorId", "name email")
    .populate("approval.distributor.assignedBy", "name email")
    .populate("approval.company.actionBy", "name email")
    .populate("userId", "name email role");

  if (!partnerProgram) {
    return next(new ApiError(404, "Partner program not found"));
  }

  // Distributors only see applications assigned to them
  if (req.user.role === "distributor") {
    const assignedTo = partnerProgram.approval?.distributor?.distributorId?._id;
    if (!assignedTo || String(assignedTo) !== String(req.user.userid)) {
      return next(new ApiError(403, "You are not authorized to view this application"));
    }
  }

  sendResponse(res, 200, "Partner program retrieved successfully", {
    partnerProgram,
  });
});

/**
 * Update status (accept/reject) by distributor or company
 */
export const updateStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { status, remarks } = req.body;
  const role = req.user.role;
  const userId = req.user.userid;

  // Validate status
  if (!["accepted", "rejected"].includes(status)) {
    return next(new ApiError(400, "Invalid status. Must be 'accepted' or 'rejected'"));
  }

  const application = await PartnerProgram.findById(id);

  if (!application) {
    return next(new ApiError(404, "Partner application not found"));
  }

  // Check if user already created
  if (application.userCreated) {
    return next(new ApiError(400, "User already created for this application"));
  }

  // Validate based on role and application type
  if (role === "distributor") {
    // Distributors can only act on channel_partner applications assigned to them
    if (application.partnershipDetails.joinAs !== "channel_partner") {
      return next(
        new ApiError(400, "Distributors can only review channel partner applications")
      );
    }

    if (!application.approval.distributor.distributorId) {
      return next(new ApiError(400, "This application is not assigned to any distributor"));
    }

    if (
      application.approval.distributor.distributorId.toString() !== userId.toString()
    ) {
      return next(
        new ApiError(403, "You are not authorized to review this application")
      );
    }

    // Check if already acted upon
    if (application.approval.distributor.status !== "pending") {
      return next(
        new ApiError(400, `Application already ${application.approval.distributor.status}`)
      );
    }

    // Update distributor approval
    application.approval.distributor.status = status;
    application.approval.distributor.actionAt = new Date();
    application.approval.distributor.remarks = remarks;
  } else if (role === "company" || role === "admin") {
    // Company can act on all applications

    // Check if already acted upon
    if (application.approval.company.status !== "pending") {
      return next(
        new ApiError(400, `Application already ${application.approval.company.status}`)
      );
    }

    // ✅ REMOVED: The blocking check for channel_partner applications
    // Company can now approve WITHOUT waiting for distributor

    // Update company approval
    application.approval.company.status = status;
    application.approval.company.actionBy = userId;
    application.approval.company.actionAt = new Date();
    application.approval.company.remarks = remarks;
  } else {
    return next(new ApiError(403, "You are not authorized to update application status"));
  }

  await application.save();
  await recordAudit({ action: `partner_application.${status}`, entityType: "partner_application", entityId: application._id, meta: { remarks }, req });

  // Try to create user if all approvals are in place
  let user = null;
  if (status === "accepted") {
    try {
      user = await registerPartnerService(application, userId);
      if (user) {
        console.log(`User created successfully: ${user.email}`);
      }
    } catch (error) {
      console.error("Error creating user:", error);
      // Don't fail the status update if user creation fails
      // Admin can retry user creation manually
    }
  }

  // Reload application with populated fields
  const updatedApplication = await PartnerProgram.findById(id)
    .populate("approval.distributor.distributorId", "name email")
    .populate("approval.company.actionBy", "name email")
    .populate("userId", "name email role");

  sendResponse(res, 200, "Status updated successfully", {
    application: updatedApplication,
    userCreated: !!user,
  });
});

/**
 * Assign or reassign distributor to channel partner application
 * Only for company/admin role
 * Only for channel_partner applications
 */
export const assignDistributor = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { distributorId } = req.body;
  const userId = req.user.userid;

  if (!distributorId) {
    return next(new ApiError(400, "Distributor ID is required"));
  }

  // Validate assignment
  const { application, distributor } = await validateDistributorAssignment(
    id,
    distributorId
  );

  // Update application
  application.approval.distributor.distributorId = distributorId;
  application.approval.distributor.assignedBy = userId;
  application.approval.distributor.assignedAt = new Date();
  application.approval.distributor.status = "pending";
  application.approval.distributor.actionAt = null;
  application.approval.distributor.remarks = null;

  await application.save();

  const updated = await PartnerProgram.findById(id)
    .populate("approval.distributor.distributorId", "name email")
    .populate("approval.distributor.assignedBy", "name email");

  sendResponse(res, 200, "Distributor assigned successfully", {
    application: updated,
    distributor: {
      id: distributor._id,
      name: distributor.name,
      email: distributor.email,
    },
  });
});

/**
 * Get partner program statistics (for company/admin)
 */
export const getPartnerStats = catchAsync(async (req, res, next) => {
  const stats = await getPartnerProgramStats();

  sendResponse(res, 200, "Partner program statistics retrieved successfully", {
    stats,
  });
});

/**
 * Resend credentials email
 * The password remains "12345" until the user changes it
 */
export const resendCredentials = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const application = await PartnerProgram.findById(id);

  if (!application) {
    return next(new ApiError(404, "Partner application not found"));
  }

  if (!application.userCreated) {
    return next(new ApiError(400, "User not yet created for this application"));
  }

  // Check if user has changed password
  // ✅ REMOVED: const User = require("../models/user.model.js").default;
  // Now using the import at the top
  const user = await User.findById(application.userId);

  if (!user) {
    return next(new ApiError(404, "User not found"));
  }

  // If user has changed password, don't allow resending default password
  if (!user.isDefaultPassword) {
    return next(
      new ApiError(
        400,
        "User has already changed their password. Use password reset instead."
      )
    );
  }

  // Passwords aren't stored in plaintext, so issue a fresh one-time password
  const tempPassword = generateTempPassword();
  user.password = tempPassword; // hashed by the model hook
  user.mustChangePassword = true;
  user.isDefaultPassword = true;
  await user.save();

  await sendPartnerCredentialsEmail({
    email: user.email,
    name: user.name,
    role: user.role,
    password: tempPassword,
    loginUrl: dashboardLoginUrl(),
  });

  application.passwordEmailSent = true;
  application.defaultPassword = undefined; // clear any plaintext left by older versions
  await application.save();

  sendResponse(res, 200, "Credentials email resent successfully");
});