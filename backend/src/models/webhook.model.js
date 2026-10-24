import mongoose from "mongoose";
import { tenantPlugin, tenantFrom } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

// An organization's HTTPS endpoint that receives signed license/payment events
const webhookEndpointSchema = new Schema(
  {
    url: { type: String, required: true, trim: true, maxlength: 500 },
    description: { type: String, default: "", maxlength: 200 },
    // Event types this endpoint receives; ["*"] = all
    events: { type: [String], default: ["*"] },
    // Optional: only events about these products (empty = all products)
    productIds: [{ type: Schema.Types.ObjectId, ref: "product" }],
    // Signing secret (whsec_...); needed in plain text to sign, so never selected by default
    secret: { type: String, required: true, select: false },
    enabled: { type: Boolean, default: true },
    // Consecutive failed deliveries; the endpoint is switched off after too many
    consecutiveFailures: { type: Number, default: 0 },
    disabledReason: { type: String, default: null },
    lastDeliveryAt: { type: Date, default: null },
    lastSuccessAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "user" },
  },
  { timestamps: true }
);
webhookEndpointSchema.plugin(tenantPlugin);

// One attempt series of one event to one endpoint
const webhookDeliverySchema = new Schema(
  {
    endpointId: { type: Schema.Types.ObjectId, ref: "WebhookEndpoint", required: true, index: true },
    eventId: { type: String, required: true },
    eventType: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ["pending", "sending", "succeeded", "failed"], default: "pending" },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    lastStatusCode: { type: Number, default: null },
    lastError: { type: String, default: null },
    lastResponse: { type: String, default: null }, // first 500 characters of the endpoint's reply
    durationMs: { type: Number, default: null },
    deliveredAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
webhookDeliverySchema.index({ status: 1, nextAttemptAt: 1 });
webhookDeliverySchema.index({ endpointId: 1, createdAt: -1 });
// Delivery history is kept for 30 days
webhookDeliverySchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });
webhookDeliverySchema.plugin(tenantPlugin, { resolveTenant: tenantFrom("WebhookEndpoint", "endpointId") });

export const WebhookEndpoint = mongoose.models.WebhookEndpoint || mongoose.model("WebhookEndpoint", webhookEndpointSchema);
export const WebhookDelivery = mongoose.models.WebhookDelivery || mongoose.model("WebhookDelivery", webhookDeliverySchema);
