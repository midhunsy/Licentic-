// Account creation and the caller's own profile
import crypto from "crypto";
import Organization from "../../models/organization.model.js";
import { issueInvite, unusablePassword } from "../../services/invite.service.js";
import { dashboardLoginUrl } from "../../services/partnerProgram.service.js";
import logger from "../../config/logger.config.js";
import { createUserService, getUserService } from "../../services/user.service.js";
import { resolveTenantForPublicRequest } from "../../services/tenant.service.js";
import { recordAudit } from "../../services/audit.service.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import User from "../../models/user.model.js";
import ApiError from "../../utils/ApiError.js";
import { assertProjectUserUnique, normalizeEmail } from "../../utils/projectScope.js";
import { assertCustomerReachable } from "../../services/partnerScope.service.js";

// Which roles each caller may create. Anonymous sign-up is customer-only;
// company and admin accounts are created by an operator (scripts/create-user.mjs).
const CREATABLE_ROLES = {
  anonymous: ["customer"],
  company: ["distributor", "channel_partner", "customer"],
  distributor: ["channel_partner", "customer"],
  channel_partner: ["customer"],
};

// Controller to create a new user
export const createUser = catchAsync(async (req, res, next) => {
  const { name, email, role = "customer", orgName, source, tenant, stateCode } = req.body;
  let { password } = req.body;

  const callerRole = req.user?.role || "anonymous";
  if (!(CREATABLE_ROLES[callerRole] || []).includes(role)) {
    return next(new ApiError(403, `You are not allowed to create a ${role} account`));
  }
  if (!req.user && !password) return next(new ApiError(400, "Password is required"));

  // Someone adding a person from the dashboard: no password is chosen for them; they get an
  // invitation link and pick their own
  const invited = !password;
  if (invited) password = unusablePassword();

  // A channel partner sits under a distributor: the caller when a distributor adds one,
  // otherwise the active distributor the company picked
  let parentDistributor;
  if (role === "channel_partner" && req.user) {
    if (callerRole === "distributor") {
      parentDistributor = req.user.userid;
    } else if (req.body.parentDistributor) {
      const distributor = await User.findOne({ _id: req.body.parentDistributor, role: "distributor", isDeleted: { $ne: true } }).select("_id").lean();
      if (!distributor) return next(new ApiError(400, "Pick an active distributor for this channel partner"));
      parentDistributor = distributor._id;
    }
  }

  // Logged-in callers create inside their own organization; anonymous sign-ups go
  // to the organization named by `tenant`, else the one that owns the `source` product
  const tenantId = req.user?.tenantId || (await resolveTenantForPublicRequest({ tenant, source }));

  let user;
  try {
    user = await createUserService({
      name,
      email,
      password,
      role,
      orgName,
      source,
      tenantId,
      ...(stateCode ? { stateCode } : {}),
      ...(parentDistributor ? { parentDistributor } : {}),
      ...(req.user ? { addedBy: req.user.staff?.id || req.user.userid } : {}),
    });
  } catch (err) {
    // A customer already on file (say, for another product): the dashboard picks that account
    // instead, so one person keeps one login for all their licenses
    if (err.existingUserId && req.user && role === "customer") {
      const existing = await User.findById(err.existingUserId).select("name email role isDeleted").lean();
      if (existing.isDeleted) {
        throw new ApiError(409, `${existing.email} is a deactivated customer. Reactivate them in User Management to give them a license.`);
      }
      if (["distributor", "channel_partner"].includes(callerRole)) {
        await assertCustomerReachable({ _id: req.user.userid, role: callerRole }, existing._id);
      }
      return res.status(409).json({
        success: false,
        message: `${existing.email} is already a customer, so their existing account is used. Pick a plan to give them the new product.`,
        existingUser: { _id: existing._id, name: existing.name, email: existing.email, role: existing.role },
      });
    }
    throw err;
  }

  await recordAudit({ action: "user.create", entityType: "user", entityId: user._id, tenantId, after: { role, email: user.email } });

  const invite = invited ? await issueInvite(user._id, { invitedBy: req.user.staff?.id || req.user.userid, req }) : null;

  sendResponse(res, 201, "User created successfully", {
    user,
    // The link to pass on if the email doesn't arrive: it works once and expires
    ...(invite ? { invite } : {}),
  });
});

// Controller to get user by logged in User ID
export const getUser = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;

  const user = await getUserService(userId);
  if (!user) return next(new ApiError(404, "User not found"));

  // Check if user is deactivated
  if (user.isDeleted) {
    return next(new ApiError(403, "Your account has been deactivated. Please contact support."));
  }

  sendResponse(res, 200, "User retrieved successfully", { user });
});

export const updateUser = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;
  // Only profile fields are self-editable (schema enforces this too)
  const updateData = {};
  for (const field of ["name", "email", "orgName", "gstin", "stateCode", "billingAddress"]) {
    if (req.body[field] !== undefined) updateData[field] = req.body[field] === "" ? null : req.body[field];
  }
  // A GSTIN's first two digits are the state code (and win over a picked state, for the GST place of supply)
  if (updateData.gstin) updateData.stateCode = String(updateData.gstin).slice(0, 2);
  if (updateData.email) updateData.email = normalizeEmail(updateData.email);

  // Check if user exists
  const userExists = await User.findById(userId);
  if (!userExists) return next(new ApiError(404, "User not found"));

  // Check if email is already in use (within the same project scope)
  if (updateData.email && updateData.email.toLowerCase() !== userExists.email.toLowerCase()) {
    await assertProjectUserUnique(User, {
      role: userExists.role,
      email: updateData.email,
      excludeId: userId,
    });
  }

  // Update user
  const user = await User.findByIdAndUpdate(
    userId,
    {
      $set: updateData,
    },
    { new: true }
  );

  if (!user) return next(new ApiError(404, "User not found"));

  // Send response (credentials stripped by the model's toJSON)
  sendResponse(res, 200, "User updated successfully", { user });
});

