import crypto from "crypto";
import ApiError from "../utils/ApiError.js";
import { PartnerProgram } from "../models/partnerProgram.model.js";
import { createUserService } from "./user.service.js";
import { toStateCode } from "../utils/zones.js";
import { sendPartnerCredentialsEmail } from "./email/email.service.js";
import User from "../models/user.model.js"; // ✅ FIXED: Import at top level instead of using require

export const generateTempPassword = () => crypto.randomBytes(12).toString("base64url");

export const dashboardLoginUrl = () =>
  `${(process.env.DASHBOARD_URL || process.env.FRONTEND_URL || process.env.CLIENT_URL || "").replace(/\/+$/, "")}/login`;

/**
 * Get pending partner applications for distributors
 * Only returns channel_partner applications assigned to this distributor
 */
export const getPendingPartnerApplicationsForDistributors = async (
  userId, 
  productName = null
) => {
  const query = {
    "approval.distributor.distributorId": userId,
    "partnershipDetails.joinAs": "channel_partner",
  };

  // ✅ Filter by product name if provided (case-insensitive)
  if (productName) {
    // Use regex for case-insensitive matching
    query.source = new RegExp(`^${productName}$`, 'i');
    console.log("🔍 Distributor query with product filter:", JSON.stringify(query, null, 2));
  }

  const results = await PartnerProgram.find(query)
    .populate("approval.distributor.distributorId", "name email")
    .populate("approval.distributor.assignedBy", "name email")
    .sort({ createdAt: -1 });

  console.log("📊 Distributor results:", results.length);
  
  return results;
};

/**
 * Get all partner applications for company
 * Returns both distributor and channel_partner applications
 */
export const getAllPartnerApplicationsForCompany = async (productName = null) => {
  const query = {};

  // ✅ Filter by product name if provided (case-insensitive)
  if (productName) {
    // Use regex for case-insensitive matching
    query.source = new RegExp(`^${productName}$`, 'i');
    console.log("🔍 Company query with product filter:", JSON.stringify(query, null, 2));
  }

  const results = await PartnerProgram.find(query)
    .populate("approval.distributor.distributorId", "name email")
    .populate("approval.company.actionBy", "name email")
    .populate("userId", "name email role")
    .sort({ createdAt: -1 });

  console.log("📊 Company results:", results.length);
  
  return results;
};

/**
 * Check if application is ready for user creation and create user
 * This is called after status updates
 * 
 * FLOW FOR CHANNEL PARTNERS:
 * 1. Company approves first
 * 2. Company assigns to distributor
 * 3. Distributor approves
 * 4. User is created
 */
export const registerPartnerService = async (application, actionByUserId) => {
  try {
    const joinAs = application.partnershipDetails.joinAs;
    const companyApproved = application.approval.company.status === "accepted";
    const distributorApproved =
      application.approval.distributor.status === "accepted";

    // Check if user already created
    if (application.userCreated) {
      console.log("User already created for this application");
      return null;
    }

    let shouldCreateUser = false;

    // Determine if user should be created based on application type
    if (joinAs === "distributor") {
      // For distributor: only company approval needed
      shouldCreateUser = companyApproved;
    } else if (joinAs === "channel_partner") {
      // For channel_partner: both approvals needed (company THEN distributor)
      shouldCreateUser = companyApproved && distributorApproved;
    }

    if (!shouldCreateUser) {
      console.log("Application not ready for user creation");
      return null;
    }

    // One-time random password, emailed once and never stored in plaintext;
    // mustChangePassword forces the partner to replace it at first login.
    const defaultPassword = generateTempPassword();

    // Prepare user data
    const userData = {
      name: application.contactInformation.fullName,
      email: application.contactInformation.email,
      role: joinAs,
      orgName: application.companyInformation.companyName,
      password: defaultPassword,
      createdVia: "partner_program",
     partnerProgramId: application._id,
      mustChangePassword: true,
      isDefaultPassword: true,
      tenantId: application.tenantId,
      // Zone reporting: the state from the application, when it's a known Indian state
      stateCode: toStateCode(application.companyInformation?.state),
    };

    // For channel partners, link to distributor
    if (joinAs === "channel_partner") {
  const distributorId = application.approval.distributor.distributorId;
  userData.parentDistributor = distributorId?._id || distributorId; // ✅ Handle both object and string
}

    // Create user
    const user = await createUserService(userData);

    if (!user) {
      throw new ApiError(500, "Failed to create user");
    }

    // Update application with user info
    application.userId = user._id;
    application.userCreated = true;
    await application.save();

    // Send credentials email
    try {
      await sendPartnerCredentialsEmail({
        email: user.email,
        name: user.name,
        role: user.role,
        password: defaultPassword,
        loginUrl: dashboardLoginUrl(),
      });

      // Mark email as sent
      application.passwordEmailSent = true;
      await application.save();

      console.log(`Credentials email sent to ${user.email}`);
    } catch (emailError) {
      console.error("Failed to send credentials email:", emailError);
      // Don't fail user creation if email fails
    }

    return user;
  } catch (error) {
    console.error("Error in registerPartnerService:", error);
    throw error;
  }
};

/**
 * Validate distributor assignment
 * ✅ FIXED: Ensures company approves FIRST before distributor assignment
 */
export const validateDistributorAssignment = async (applicationId, distributorId) => {
  const application = await PartnerProgram.findById(applicationId);

  if (!application) {
    throw new ApiError(404, "Partner application not found");
  }

  // Check if application type is channel_partner
  if (application.partnershipDetails.joinAs !== "channel_partner") {
    throw new ApiError(
      400,
      "Distributor assignment is only allowed for channel partner applications"
    );
  }

  // ✅ FIXED: Check if company has accepted first
  if (application.approval.company.status !== "accepted") {
    throw new ApiError(
      400,
      "Company must accept the application before assigning to a distributor"
    );
  }

  // Check if already approved by distributor
  if (application.approval.distributor.status === "accepted") {
    throw new ApiError(400, "Cannot reassign - already accepted by distributor");
  }

  // ✅ FIXED: Use proper ES6 import instead of require
  const distributor = await User.findById(distributorId);

  if (!distributor) {
    throw new ApiError(404, "Distributor not found");
  }

  if (distributor.role !== "distributor") {
    throw new ApiError(400, "Selected user is not a distributor");
  }

  return { application, distributor };
};

/**
 * Get statistics for partner program
 */
export const getPartnerProgramStats = async () => {
  const stats = await PartnerProgram.aggregate([
    {
      $facet: {
        byType: [
          {
            $group: {
              _id: "$partnershipDetails.joinAs",
              count: { $sum: 1 },
            },
          },
        ],
        byStatus: [
          {
            $group: {
              _id: {
                type: "$partnershipDetails.joinAs",
                companyStatus: "$approval.company.status",
                distributorStatus: "$approval.distributor.status",
              },
              count: { $sum: 1 },
            },
          },
        ],
        usersCreated: [
          {
            $match: { userCreated: true },
          },
          {
            $count: "total",
          },
        ],
      },
    },
  ]);

  return stats[0];
};