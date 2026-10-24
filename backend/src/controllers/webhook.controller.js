// Webhook endpoints of the caller's organization (Settings > Developers)
import mongoose from "mongoose";
import { WebhookEndpoint, WebhookDelivery } from "../models/webhook.model.js";
import Product from "../models/product.model.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import { recordAudit } from "../services/audit.service.js";
import { EVENT_TYPES, assertSafeEndpointUrl, newSecret, emitEvent, deliverNow } from "../services/webhook.service.js";

const MAX_ENDPOINTS = 10;

const cleanEvents = (events) => {
  if (events === undefined) return ["*"];
  if (!Array.isArray(events) || !events.length) throw new ApiError(400, "Pick at least one event (or * for all)");
  const unknown = events.filter((e) => e !== "*" && !(e in EVENT_TYPES));
  if (unknown.length) throw new ApiError(400, `Unknown event(s): ${unknown.join(", ")}`);
  return events.includes("*") ? ["*"] : [...new Set(events)];
};

const cleanProducts = async (productIds) => {
  if (productIds === undefined || productIds === null) return [];
  if (!Array.isArray(productIds)) throw new ApiError(400, "productIds must be a list");
  if (productIds.some((id) => !mongoose.isValidObjectId(id))) throw new ApiError(400, "Invalid product ID");
  // Tenant scope: only the organization's own products count
  const found = await Product.countDocuments({ _id: { $in: productIds } });
  if (found !== new Set(productIds.map(String)).size) throw new ApiError(400, "Unknown product");
  return productIds;
};

const checkUrl = async (url) => {
  try {
    return (await assertSafeEndpointUrl(String(url || "").trim())).toString();
  } catch (err) {
    throw new ApiError(400, err.message);
  }
};

const findEndpoint = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid webhook ID");
  const endpoint = await WebhookEndpoint.findById(id);
  if (!endpoint) throw new ApiError(404, "Webhook not found");
  return endpoint;
};

// GET /api/webhooks
export const listWebhooks = catchAsync(async (req, res) => {
  const endpoints = await WebhookEndpoint.find().populate("productIds", "name").sort({ createdAt: -1 }).lean();
  const since = new Date(Date.now() - 24 * 3600e3);
  const stats = await WebhookDelivery.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $group: { _id: { endpointId: "$endpointId", status: "$status" }, n: { $sum: 1 } } },
  ]);
  const last24h = {};
  for (const s of stats) (last24h[String(s._id.endpointId)] ||= {})[s._id.status] = s.n;
  sendResponse(res, 200, "Webhooks fetched", {
    endpoints: endpoints.map((e) => ({ ...e, last24h: last24h[String(e._id)] || {} })),
    events: Object.entries(EVENT_TYPES).map(([type, description]) => ({ type, description })),
  });
});

// POST /api/webhooks { url, description?, events?, productIds? } -> the signing secret, shown once
export const createWebhook = catchAsync(async (req, res) => {
  if ((await WebhookEndpoint.countDocuments()) >= MAX_ENDPOINTS) throw new ApiError(400, `Up to ${MAX_ENDPOINTS} webhook endpoints per organization`);
  const url = await checkUrl(req.body.url);
  const secret = newSecret();
  const endpoint = await WebhookEndpoint.create({
    url,
    description: String(req.body.description || "").slice(0, 200),
    events: cleanEvents(req.body.events),
    productIds: await cleanProducts(req.body.productIds),
    secret,
    createdBy: req.user.userid,
  });
  await recordAudit({ action: "webhook.create", entityType: "webhook", entityId: endpoint._id, after: { url, events: endpoint.events }, req });
  const { secret: _hidden, ...safe } = endpoint.toObject();
  sendResponse(res, 201, "Webhook created", { endpoint: safe, secret });
});

// PATCH /api/webhooks/:id { url?, description?, events?, productIds?, enabled? }
export const updateWebhook = catchAsync(async (req, res) => {
  const endpoint = await findEndpoint(req.params.id);
  const updates = {};
  if (req.body.url !== undefined) updates.url = await checkUrl(req.body.url);
  if (req.body.description !== undefined) updates.description = String(req.body.description).slice(0, 200);
  if (req.body.events !== undefined) updates.events = cleanEvents(req.body.events);
  if (req.body.productIds !== undefined) updates.productIds = await cleanProducts(req.body.productIds);
  if (req.body.enabled !== undefined) {
    updates.enabled = !!req.body.enabled;
    // Re-enabling starts the failure count afresh
    if (updates.enabled) Object.assign(updates, { consecutiveFailures: 0, disabledReason: null });
  }
  await WebhookEndpoint.updateOne({ _id: endpoint._id }, { $set: updates });
  await recordAudit({ action: "webhook.update", entityType: "webhook", entityId: endpoint._id, after: updates, req });
  sendResponse(res, 200, "Webhook updated", { endpoint: await WebhookEndpoint.findById(endpoint._id).lean() });
});

// POST /api/webhooks/:id/rotate-secret -> new secret, shown once; the old one stops working at once
export const rotateWebhookSecret = catchAsync(async (req, res) => {
  const endpoint = await findEndpoint(req.params.id);
  const secret = newSecret();
  await WebhookEndpoint.updateOne({ _id: endpoint._id }, { $set: { secret } });
  await recordAudit({ action: "webhook.rotate_secret", entityType: "webhook", entityId: endpoint._id, req });
  sendResponse(res, 200, "Signing secret rotated", { secret });
});

// DELETE /api/webhooks/:id
export const deleteWebhook = catchAsync(async (req, res) => {
  const endpoint = await findEndpoint(req.params.id);
  await WebhookEndpoint.deleteOne({ _id: endpoint._id });
  await WebhookDelivery.updateMany({ endpointId: endpoint._id, status: "pending" }, { $set: { status: "failed", lastError: "Endpoint deleted", finishedAt: new Date() } });
  await recordAudit({ action: "webhook.delete", entityType: "webhook", entityId: endpoint._id, before: { url: endpoint.url }, req });
  sendResponse(res, 200, "Webhook deleted", {});
});

// POST /api/webhooks/:id/test -> sends a webhook.test event to this endpoint now and reports the reply
export const testWebhook = catchAsync(async (req, res) => {
  const endpoint = await findEndpoint(req.params.id);
  const [delivery] = await emitEvent(
    "webhook.test",
    { message: "Test event from Licentic", endpointId: String(endpoint._id) },
    { tenantId: endpoint.tenantId, onlyEndpointId: endpoint._id }
  );
  if (!delivery) throw new ApiError(400, "This endpoint is switched off or not subscribed to webhook.test; enable it or subscribe to all events");
  const result = await deliverNow(delivery._id, { force: true });
  const fresh = await WebhookDelivery.findById(delivery._id).lean();
  sendResponse(res, 200, result?.status === "succeeded" ? "Test event delivered" : "Test event failed", {
    delivered: result?.status === "succeeded",
    statusCode: fresh?.lastStatusCode ?? null,
    error: fresh?.lastError ?? null,
    response: fresh?.lastResponse ?? null,
    durationMs: fresh?.durationMs ?? null,
  });
});

// GET /api/webhooks/:id/deliveries?status=&limit=
export const listDeliveries = catchAsync(async (req, res) => {
  const endpoint = await findEndpoint(req.params.id);
  const filter = { endpointId: endpoint._id };
  if (req.query.status) {
    if (!["pending", "sending", "succeeded", "failed"].includes(req.query.status)) throw new ApiError(400, "Invalid status");
    filter.status = req.query.status;
  }
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const deliveries = await WebhookDelivery.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  sendResponse(res, 200, "Deliveries fetched", { deliveries });
});

// POST /api/webhooks/deliveries/:deliveryId/retry
export const retryDelivery = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.deliveryId)) throw new ApiError(400, "Invalid delivery ID");
  const delivery = await WebhookDelivery.findById(req.params.deliveryId);
  if (!delivery) throw new ApiError(404, "Delivery not found");
  if (delivery.status === "succeeded") throw new ApiError(400, "Already delivered");
  const result = await deliverNow(delivery._id, { force: true });
  sendResponse(res, 200, result?.status === "succeeded" ? "Delivered" : "Delivery failed again", { result });
});
