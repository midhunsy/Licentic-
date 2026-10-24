/**
 * Staff accounts of the caller's organization. Owner-only: staff can never
 * manage staff, so nobody can widen their own access.
 */
import crypto from "crypto";
import mongoose from "mongoose";
import User from "../models/user.model.js";
import Organization from "../models/organization.model.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import { createUserService } from "../services/user.service.js";
import { revokeAllSessions } from "../services/session.service.js";
import { recordAudit } from "../services/audit.service.js";
import { sendAccountCredentialsEmail } from "../services/email/email.service.js";
import { dashboardLoginUrl } from "../services/partnerProgram.service.js";
import { STAFF_MODULES, normalizePermissions } from "../utils/staffAccess.js";
import logger from "../config/logger.config.js";

const STAFF_FIELDS = "name email permissions isDeleted deletedAt mustChangePassword mfaEnabled createdAt";

const validatePermissions = (permissions) => {
  if (!Array.isArray(permissions)) throw new ApiError(400, "permissions must be a list");
  const unknown = permissions.filter((p) => !(p in STAFF_MODULES));
  if (unknown.length) throw new ApiError(400, `Unknown permission(s): ${unknown.join(", ")}`);
  return normalizePermissions(permissions);
};

const findStaff = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid staff ID");
  // Tenant scope keeps this inside the caller's organization
  const staff = await User.findOne({ _id: id, role: "staff" });
  if (!staff) throw new ApiError(404, "Staff member not found");
  return staff;
};

// GET /api/organization/staff — members plus the module catalogue for the UI
export const listStaff = catchAsync(async (req, res) => {
  const staff = await User.find({ role: "staff" }).select(STAFF_FIELDS).sort({ createdAt: -1 }).lean();
  sendResponse(res, 200, "Staff fetched", {
    staff,
    modules: Object.entries(STAFF_MODULES).map(([key, label]) => ({ key, label })),
  });
});

// POST /api/organization/staff { name, email, permissions }
export const createStaff = catchAsync(async (req, res, next) => {
  const { name, email } = req.body || {};
  if (!name || String(name).trim().length < 3) return next(new ApiError(400, "Name must be at least 3 characters"));
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return next(new ApiError(400, "A valid email is required"));
  const permissions = validatePermissions(req.body.permissions || []);
  if (!permissions.length) return next(new ApiError(400, "Give the staff member at least one permission"));

  const tempPassword = crypto.randomBytes(12).toString("base64url");
  const staff = await createUserService({
    name: String(name).trim(),
    email,
    role: "staff",
    password: tempPassword,
    mustChangePassword: true,
    isDefaultPassword: true,
    tenantId: req.user.tenantId,
    permissions,
  });

  try {
    await sendAccountCredentialsEmail({
      email: staff.email,
      name: staff.name,
      role: "staff",
      password: tempPassword,
      loginUrl: dashboardLoginUrl(),
      organizationName: (await Organization.findById(req.user.tenantId).select("name").lean())?.name,
    });
  } catch (err) {
    logger.error("Staff credentials email failed", { staffId: staff._id, error: err.message });
  }

  await recordAudit({ action: "staff.create", entityType: "user", entityId: staff._id, after: { email: staff.email, permissions }, req });
  sendResponse(res, 201, "Staff member created", {
    staff: { _id: staff._id, name: staff.name, email: staff.email, permissions },
    // Shown once, for when email isn't configured; they must change it at first login
    temporaryPassword: tempPassword,
  });
});

// PATCH /api/organization/staff/:id { name?, permissions? }
export const updateStaff = catchAsync(async (req, res) => {
  const staff = await findStaff(req.params.id);
  const before = { name: staff.name, permissions: staff.permissions };
  const updates = {};
  if (req.body.name !== undefined) {
    if (String(req.body.name).trim().length < 3) throw new ApiError(400, "Name must be at least 3 characters");
    updates.name = String(req.body.name).trim();
  }
  if (req.body.permissions !== undefined) updates.permissions = validatePermissions(req.body.permissions);

  await User.updateOne({ _id: staff._id }, { $set: updates });
  await recordAudit({ action: "staff.update", entityType: "user", entityId: staff._id, before, after: updates, req });
  const updated = await User.findById(staff._id).select(STAFF_FIELDS).lean();
  sendResponse(res, 200, "Staff member updated", { staff: updated });
});

// POST /api/organization/staff/:id/deactivate — ends every session at once
export const deactivateStaff = catchAsync(async (req, res) => {
  const staff = await findStaff(req.params.id);
  await User.updateOne(
    { _id: staff._id },
    { $set: { isDeleted: true, isActive: false, deletedAt: new Date(), deletedBy: req.user.userid } }
  );
  await revokeAllSessions(staff._id);
  await recordAudit({ action: "staff.deactivate", entityType: "user", entityId: staff._id, req });
  sendResponse(res, 200, "Staff member deactivated", {});
});

// POST /api/organization/staff/:id/reactivate
export const reactivateStaff = catchAsync(async (req, res) => {
  const staff = await findStaff(req.params.id);
  await User.updateOne(
    { _id: staff._id },
    { $set: { isDeleted: false, isActive: true, deletedAt: null, deletedBy: null } }
  );
  await recordAudit({ action: "staff.reactivate", entityType: "user", entityId: staff._id, req });
  sendResponse(res, 200, "Staff member reactivated", {});
});
