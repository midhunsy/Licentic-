import crypto from "crypto";
import mongoose from "mongoose";
import Organization from "../models/organization.model.js";
import User from "../models/user.model.js";
import License from "../models/license.model.js";
import Product from "../models/product.model.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import { slugify } from "../services/tenant.service.js";
import { createUserService } from "../services/user.service.js";
import { recordAudit } from "../services/audit.service.js";
import { sendAccountCredentialsEmail } from "../services/email/email.service.js";
import { dashboardLoginUrl } from "../services/partnerProgram.service.js";
import logger from "../config/logger.config.js";

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const pickOrgFields = (body) => {
  const out = {};
  for (const field of ["name", "legalName", "gstin", "stateCode", "address", "invoicePrefix"]) {
    if (body[field] !== undefined) out[field] = body[field];
  }
  if (out.gstin) {
    out.gstin = String(out.gstin).toUpperCase().trim();
    if (!GSTIN_RE.test(out.gstin)) throw new ApiError(400, "GSTIN format is invalid");
    // The first two digits of a GSTIN are the state code
    out.stateCode = out.stateCode || out.gstin.slice(0, 2);
  }
  if (out.stateCode && !/^\d{2}$/.test(String(out.stateCode))) {
    throw new ApiError(400, "stateCode must be the 2-digit GST state code");
  }
  if (out.invoicePrefix && !/^[A-Z0-9]{1,8}$/i.test(out.invoicePrefix)) {
    throw new ApiError(400, "invoicePrefix must be 1-8 letters or digits");
  }
  return out;
};

// ---------------------------------------------------------------- PLATFORM ADMIN

export const listOrganizations = catchAsync(async (req, res) => {
  const orgs = await Organization.find().sort({ createdAt: -1 }).lean();
  const ids = orgs.map((o) => o._id);

  // Headline counts per organization
  const count = (Model, match) =>
    Model.aggregate([{ $match: { tenantId: { $in: ids }, ...match } }, { $group: { _id: "$tenantId", n: { $sum: 1 } } }]);
  const [users, licenses, products] = await Promise.all([
    count(User, { isDeleted: { $ne: true } }),
    count(License, { status: "active" }),
    count(Product, {}),
  ]);
  const toMap = (rows) => new Map(rows.map((r) => [String(r._id), r.n]));
  const [u, l, p] = [toMap(users), toMap(licenses), toMap(products)];

  sendResponse(res, 200, "Organizations fetched", {
    organizations: orgs.map((o) => ({
      ...o,
      stats: { users: u.get(String(o._id)) || 0, activeLicenses: l.get(String(o._id)) || 0, products: p.get(String(o._id)) || 0 },
    })),
  });
});

/**
 * Creates an organization and its first owner (role company). The owner gets a
 * one-time password by email and must change it at first login. The password is
 * also returned once, for when email isn't configured yet.
 */
export const createOrganization = catchAsync(async (req, res, next) => {
  const { owner = {} } = req.body;
  const fields = pickOrgFields(req.body);
  if (!fields.name) return next(new ApiError(400, "name is required"));
  if (!owner.name || !owner.email) return next(new ApiError(400, "owner.name and owner.email are required"));

  const slug = slugify(req.body.slug || fields.name);
  if (!slug) return next(new ApiError(400, "Could not derive an organization ID from the name"));
  if (await Organization.exists({ slug })) return next(new ApiError(409, `Organization ID "${slug}" is taken`));

  const org = await Organization.create({ ...fields, slug });

  const tempPassword = crypto.randomBytes(12).toString("base64url");
  let ownerUser;
  try {
    ownerUser = await createUserService({
      name: owner.name,
      email: owner.email,
      role: "company",
      orgName: fields.name,
      password: tempPassword,
      mustChangePassword: true,
      isDefaultPassword: true,
      tenantId: org._id,
    });
  } catch (err) {
    await Organization.deleteOne({ _id: org._id });
    throw err;
  }

  try {
    await sendAccountCredentialsEmail({
      email: ownerUser.email,
      name: ownerUser.name,
      role: "company",
      password: tempPassword,
      loginUrl: dashboardLoginUrl(),
      organizationName: org.name,
    });
  } catch (err) {
    logger.error("Organization owner credentials email failed", { orgId: org._id, error: err.message });
  }

  await recordAudit({ action: "organization.create", entityType: "organization", entityId: org._id, tenantId: org._id, after: { name: org.name, slug }, req });

  sendResponse(res, 201, "Organization created", {
    organization: org,
    owner: { _id: ownerUser._id, name: ownerUser.name, email: ownerUser.email },
    temporaryPassword: tempPassword,
  });
});

export const updateOrganization = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return next(new ApiError(400, "Invalid organization ID"));
  const updates = pickOrgFields(req.body);
  if (req.body.status !== undefined) {
    if (!["active", "suspended"].includes(req.body.status)) return next(new ApiError(400, "status must be active or suspended"));
    updates.status = req.body.status;
  }

  const before = await Organization.findById(req.params.id).lean();
  if (!before) return next(new ApiError(404, "Organization not found"));
  if (before.isDefault && updates.status === "suspended") {
    return next(new ApiError(400, "The default organization can't be suspended"));
  }

  const org = await Organization.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
  await recordAudit({ action: "organization.update", entityType: "organization", entityId: org._id, tenantId: org._id, before, after: updates, req });
  sendResponse(res, 200, "Organization updated", { organization: org });
});

// ---------------------------------------------------------------- OWN ORGANIZATION (company)

export const getMyOrganization = catchAsync(async (req, res, next) => {
  const org = await Organization.findById(req.user.tenantId).lean();
  if (!org) return next(new ApiError(404, "Organization not found"));
  sendResponse(res, 200, "Organization fetched", { organization: org });
});

// A company can maintain its invoicing details; status and ID stay with the platform admin
export const updateMyOrganization = catchAsync(async (req, res, next) => {
  const updates = pickOrgFields(req.body);
  const before = await Organization.findById(req.user.tenantId).lean();
  if (!before) return next(new ApiError(404, "Organization not found"));

  const org = await Organization.findByIdAndUpdate(req.user.tenantId, { $set: updates }, { new: true });
  await recordAudit({ action: "organization.update", entityType: "organization", entityId: org._id, before, after: updates, req });
  sendResponse(res, 200, "Organization updated", { organization: org });
});
