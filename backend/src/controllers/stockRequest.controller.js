import mongoose from "mongoose";
import StockRequest from "../models/stockRequest.model.js";
import LicenseType from "../models/licenseType.model.js";
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import { recordAudit } from "../services/audit.service.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/ApiError.js";

/**
 * Stock requests: a partner asks their upline for more licenses of a plan.
 *   channel partner -> their distributor (or the organization if they have none)
 *   distributor     -> the organization
 * The approver fills it with a normal allocation that passes `stockRequestId`
 * (POST /api/license/allocate), which closes the request in the same transaction.
 */
const PARTNERS = ["distributor", "channel_partner"];
const PERIODS = ["monthly", "quarterly", "half-yearly", "yearly"];
const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);

// Who fills this partner's requests
const approverFor = async (partner) => {
  if (partner.role === "channel_partner" && partner.parentDistributor) {
    const dist = await User.findOne({ _id: partner.parentDistributor, role: "distributor", isDeleted: { $ne: true }, isActive: { $ne: false } })
      .select("name email")
      .lean();
    if (dist) return { approverRole: "distributor", approverId: dist._id, approverName: dist.name };
  }
  return { approverRole: "company", approverId: null, approverName: "your organization" };
};

const isApprover = (request, user) =>
  request.approverRole === "company" ? user.role === "company" : String(request.approverId) === String(user.userid);

const present = (r, pools) => ({
  id: r._id,
  status: r.status,
  units: r.units,
  unitsGiven: r.unitsGiven,
  billingPeriod: r.billingPeriod,
  note: r.note,
  rejectionReason: r.rejectionReason,
  createdAt: r.createdAt,
  decidedAt: r.decidedAt,
  requester: r.requestedBy ? { id: r.requestedBy._id, name: r.requestedBy.name, email: r.requestedBy.email, role: r.requesterRole } : null,
  approver: r.approverRole === "company" ? { role: "company", name: "Organization" } : r.approverId ? { id: r.approverId._id, name: r.approverId.name, role: "distributor" } : null,
  decidedBy: r.decidedBy ? { id: r.decidedBy._id, name: r.decidedBy.name } : null,
  product: r.productId ? { id: r.productId._id, name: r.productId.name } : null,
  plan: r.licenseTypeId ? { id: r.licenseTypeId._id, name: r.licenseTypeId.name } : null,
  allocationLicenseId: r.allocationLicenseId,
  ...(pools ? { pools } : {}),
});

const populate = (q) =>
  q
    .populate("requestedBy", "name email")
    .populate("approverId", "name")
    .populate("decidedBy", "name")
    .populate("productId", "name")
    .populate("licenseTypeId", "name");

// GET /api/stock-requests/options — plans a partner can ask for, and who will answer
export const requestOptions = catchAsync(async (req, res) => {
  const me = await User.findById(req.user.userid).select("role parentDistributor").lean();
  const [plans, approver] = await Promise.all([
    LicenseType.find({}).select("name productId").populate("productId", "name").sort({ name: 1 }).lean(),
    approverFor(me),
  ]);
  sendResponse(res, 200, "Stock request options", {
    approver: { role: approver.approverRole, name: approver.approverName },
    plans: plans.filter((p) => p.productId).map((p) => ({ id: p._id, name: p.name, product: { id: p.productId._id, name: p.productId.name } })),
  });
});

// POST /api/stock-requests — { licenseTypeId, units, billingPeriod?, note? }
export const createStockRequest = catchAsync(async (req, res) => {
  const { licenseTypeId, billingPeriod = "yearly", note } = req.body || {};
  const units = Number(req.body?.units);
  if (!oid(licenseTypeId)) throw new ApiError(400, "Choose a plan");
  if (!Number.isInteger(units) || units < 1 || units > 100000) throw new ApiError(400, "Units must be a whole number from 1 to 100,000");
  if (!PERIODS.includes(billingPeriod)) throw new ApiError(400, `Billing period must be one of: ${PERIODS.join(", ")}`);

  const plan = await LicenseType.findById(licenseTypeId).select("name productId").lean();
  if (!plan) throw new ApiError(404, "Plan not found");
  const me = await User.findById(req.user.userid).select("name role parentDistributor").lean();
  const open = await StockRequest.countDocuments({ requestedBy: me._id, licenseTypeId: plan._id, status: "pending" });
  if (open) throw new ApiError(409, "You already have an open request for this plan. Change or cancel it first.");

  const approver = await approverFor(me);
  const request = await StockRequest.create({
    requestedBy: me._id,
    requesterRole: me.role,
    approverId: approver.approverId,
    approverRole: approver.approverRole,
    productId: plan.productId,
    licenseTypeId: plan._id,
    units,
    billingPeriod,
    note: note ? String(note).trim().slice(0, 500) : null,
  });

  await recordAudit({
    action: "stock_request.create",
    entityType: "stock_request",
    entityId: request._id,
    entityLabel: `${units} × ${plan.name}`,
    after: { units, licenseTypeId: plan._id, approverRole: approver.approverRole },
    subjectUserIds: approver.approverId ? [approver.approverId] : [],
  });
  const saved = await populate(StockRequest.findById(request._id)).lean();
  sendResponse(res, 201, `Request sent to ${approver.approverName}`, { request: present(saved) });
});

// Pools the approver can fill a request from: same plan, units left
const poolsFor = async (requests, user) => {
  const planIds = [...new Set(requests.map((r) => String(r.licenseTypeId?._id || r.licenseTypeId)))].map(oid);
  if (!planIds.length) return new Map();
  const pools = await License.find({
    ownerUserId: oid(user.userid),
    licenseTypeId: { $in: planIds },
    remainingUnits: { $gt: 0 },
    status: { $nin: ["revoked", "expired", "suspended", "upgraded"] },
  })
    .select("licenseTypeId remainingUnits endDate licenseKey billingPeriod")
    .sort({ remainingUnits: -1 })
    .lean();
  const map = new Map();
  for (const p of pools) {
    const key = String(p.licenseTypeId);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push({ id: p._id, remainingUnits: p.remainingUnits, endDate: p.endDate, licenseKey: p.licenseKey, billingPeriod: p.billingPeriod });
  }
  return map;
};

const incomingFilter = (user) =>
  user.role === "company" ? { approverRole: "company" } : user.role === "distributor" ? { approverRole: "distributor", approverId: oid(user.userid) } : null;

// GET /api/stock-requests?box=incoming|mine&status=pending
export const listStockRequests = catchAsync(async (req, res) => {
  const user = req.user;
  const box = req.query.box || (user.role === "company" ? "incoming" : "mine");
  let filter;
  if (box === "incoming") {
    filter = incomingFilter(user);
    if (!filter) throw new ApiError(403, "Channel partners don't receive stock requests");
  } else if (box === "mine") {
    if (!PARTNERS.includes(user.role)) throw new ApiError(400, "Only partners send stock requests");
    filter = { requestedBy: oid(user.userid) };
  } else throw new ApiError(400, "box must be incoming or mine");
  if (["pending", "fulfilled", "rejected", "cancelled"].includes(req.query.status)) filter.status = req.query.status;

  const rows = await populate(StockRequest.find(filter).sort({ status: 1, createdAt: -1 }).limit(200)).lean();
  const pools = box === "incoming" ? await poolsFor(rows.filter((r) => r.status === "pending"), user) : null;
  sendResponse(res, 200, "Stock requests", {
    box,
    requests: rows.map((r) => present(r, pools && r.status === "pending" ? pools.get(String(r.licenseTypeId?._id)) || [] : undefined)),
  });
});

// GET /api/stock-requests/count — pending requests waiting for this person (sidebar badge)
export const pendingStockCount = catchAsync(async (req, res) => {
  const filter = incomingFilter(req.user);
  const count = filter ? await StockRequest.countDocuments({ ...filter, status: "pending" }) : 0;
  sendResponse(res, 200, "Pending stock requests", { count });
});

const loadPending = async (id) => {
  if (!oid(id)) throw new ApiError(404, "Request not found");
  const request = await StockRequest.findById(id).populate("licenseTypeId", "name");
  if (!request) throw new ApiError(404, "Request not found");
  if (request.status !== "pending") throw new ApiError(409, `This request was already ${request.status}`);
  return request;
};

// POST /api/stock-requests/:id/cancel — the partner withdraws it
export const cancelStockRequest = catchAsync(async (req, res) => {
  const request = await loadPending(req.params.id);
  if (String(request.requestedBy) !== String(req.user.userid)) throw new ApiError(403, "Only the partner who asked can cancel this request");
  request.status = "cancelled";
  request.decidedAt = new Date();
  request.decidedBy = req.user.userid;
  await request.save();
  await recordAudit({ action: "stock_request.cancel", entityType: "stock_request", entityId: request._id, entityLabel: `${request.units} × ${request.licenseTypeId?.name}`, subjectUserIds: request.approverId ? [request.approverId] : [] });
  sendResponse(res, 200, "Request cancelled", { id: request._id, status: request.status });
});

// POST /api/stock-requests/:id/reject — { reason }
export const rejectStockRequest = catchAsync(async (req, res) => {
  const request = await loadPending(req.params.id);
  if (!isApprover(request, req.user)) throw new ApiError(403, "This request isn't yours to answer");
  const reason = String(req.body?.reason || "").trim();
  if (reason.length < 3) throw new ApiError(400, "Tell the partner why (at least 3 characters)");
  request.status = "rejected";
  request.rejectionReason = reason.slice(0, 500);
  request.decidedAt = new Date();
  request.decidedBy = req.user.staff?.id || req.user.userid;
  await request.save();
  await recordAudit({ action: "stock_request.reject", entityType: "stock_request", entityId: request._id, entityLabel: `${request.units} × ${request.licenseTypeId?.name}`, meta: { reason: request.rejectionReason }, subjectUserIds: [request.requestedBy] });
  sendResponse(res, 200, "Request declined", { id: request._id, status: request.status });
});

/**
 * Called by the allocation that fills a request, inside its DB transaction: the allocation must
 * come from the right approver, go to the partner who asked, and be of the plan they asked for.
 * Any mismatch throws, which rolls the allocation back.
 */
export const fulfilStockRequest = async ({ requestId, user, parent, newOwnerId, units, childLicenseId, session }) => {
  if (!oid(requestId)) throw new ApiError(400, "Invalid stock request");
  const request = await StockRequest.findById(requestId).session(session);
  if (!request) throw new ApiError(404, "Stock request not found");
  if (request.status !== "pending") throw new ApiError(409, `This request was already ${request.status}`);
  if (!isApprover(request, user)) throw new ApiError(403, "This request isn't yours to fill");
  if (String(request.requestedBy) !== String(newOwnerId)) throw new ApiError(400, "Allocate to the partner who asked");
  if (String(parent.licenseTypeId?._id || parent.licenseTypeId) !== String(request.licenseTypeId)) {
    throw new ApiError(400, "Allocate from a pool of the plan they asked for");
  }
  request.status = "fulfilled";
  request.unitsGiven = Number(units);
  request.allocationLicenseId = childLicenseId;
  request.decidedAt = new Date();
  request.decidedBy = user.staff?.id || user.userid;
  await request.save({ session });
  return request;
};
