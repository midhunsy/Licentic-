import mongoose from "mongoose";
import AuditLog from "../models/auditLog.model.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";

/**
 * Paginated audit trail. A company sees its own organization (tenant scoping);
 * the platform admin sees everything and may filter by organization.
 * Filters: action (prefix, e.g. "license."), entityId, actorId, from, to.
 */
export const listAuditLogs = catchAsync(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 25));

  const filter = {};
  if (req.query.action) filter.action = new RegExp(`^${String(req.query.action).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
  for (const field of ["entityId", "actorId"]) {
    if (req.query[field] && mongoose.isValidObjectId(req.query[field])) filter[field] = req.query[field];
  }
  if (req.user.role === "admin" && mongoose.isValidObjectId(req.query.tenantId)) filter.tenantId = req.query.tenantId;
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) filter.createdAt.$lte = new Date(req.query.to);
  }

  const [total, entries] = await Promise.all([
    AuditLog.countDocuments(filter),
    AuditLog.find(filter)
      .populate("actorId", "name email role")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  sendResponse(res, 200, "Audit log fetched", {
    entries,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});
