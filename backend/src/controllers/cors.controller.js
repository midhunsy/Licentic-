import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import CorsOrigin from "../models/corsOrigin.model.js";
import { isLocalOrigin } from "../config/corsDefaults.js";
import { getDefaultTenantId, withoutTenantScope } from "../utils/tenantPlugin.js";
import { recordAudit } from "../services/audit.service.js";
import {
  addCorsOrigin,
  updateCorsOrigin,
  removeCorsOrigin,
  getCorsOrigins,
  normalizeOrigin,
} from "../services/corsStore.js";

/**
 * The allowed-websites list is one list for the whole API: a site on it may call the API from a
 * browser with the visitor's sign-in. So only the platform's operators change it: the platform
 * admin, or the owner (and their staff with Settings) of the platform's own organization. Other
 * organizations' owners must not be able to open the API to a site of their choosing.
 */
const canManage = (req) =>
  req.user?.role === "admin" ||
  (req.user?.role === "company" && String(req.user.tenantId || "") === String(getDefaultTenantId() || ""));

export const requireCorsManager = (req, res, next) =>
  canManage(req)
    ? next()
    : next(new ApiError(403, "Only the platform's administrators can change the allowed websites"));

const cleanOrigin = (input) => {
  const origin = normalizeOrigin(input);
  if (!origin) throw new ApiError(400, "Enter a website address such as https://example.com");
  if (process.env.NODE_ENV === "production" && isLocalOrigin(origin)) {
    throw new ApiError(400, "Local addresses (localhost) are never allowed on the live server");
  }
  return origin;
};

export const listCorsOrigins = catchAsync(async (req, res) => {
  const origins = await withoutTenantScope(() => CorsOrigin.find().sort({ createdAt: -1 }).lean());
  sendResponse(res, 200, "CORS origins fetched", {
    origins: origins.map((o) => ({ ...o, effectiveOrigin: normalizeOrigin(o.origin) })),
    allowed: getCorsOrigins(),
    canManage: canManage(req),
  });
});

export const createCorsOrigin = catchAsync(async (req, res) => {
  const origin = cleanOrigin(req.body?.origin);
  const label = req.body?.label ? String(req.body.label).trim().slice(0, 100) : null;

  const doc = await withoutTenantScope(() => addCorsOrigin({ origin, label, createdBy: req.user.userid }));
  await recordAudit({ action: "cors.add", entityType: "cors_origin", entityId: doc._id, entityLabel: origin, after: { origin, label }, req });
  sendResponse(res, 201, `${origin} can now use the API`, { origin: doc });
});

export const updateCorsOriginById = catchAsync(async (req, res, next) => {
  const updates = {};
  if (req.body?.origin !== undefined) updates.origin = cleanOrigin(req.body.origin);
  if (req.body?.label !== undefined) updates.label = req.body.label ? String(req.body.label).trim().slice(0, 100) : null;
  if (req.body?.enabled !== undefined) updates.enabled = req.body.enabled === true;
  if (!Object.keys(updates).length) return next(new ApiError(400, "Nothing to change"));

  const doc = await withoutTenantScope(() => updateCorsOrigin(req.params.id, updates));
  if (!doc) return next(new ApiError(404, "CORS origin not found"));
  await recordAudit({ action: "cors.update", entityType: "cors_origin", entityId: doc._id, entityLabel: doc.origin, after: updates, req });
  sendResponse(res, 200, "Allowed website updated", { origin: doc });
});

export const deleteCorsOriginById = catchAsync(async (req, res, next) => {
  const doc = await withoutTenantScope(() => removeCorsOrigin(req.params.id));
  if (!doc) return next(new ApiError(404, "CORS origin not found"));
  await recordAudit({ action: "cors.remove", entityType: "cors_origin", entityId: doc._id, entityLabel: doc.origin, req });
  sendResponse(res, 200, `${doc.origin} removed`, { origin: doc });
});
