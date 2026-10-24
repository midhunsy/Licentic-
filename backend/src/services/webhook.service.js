/**
 * Outbound webhooks: organizations subscribe HTTPS endpoints to license and payment
 * events. Each delivery is signed (Stripe-style) and retried with backoff:
 *
 *   POST <endpoint>
 *   Licentic-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, `${t}.${rawBody}`)>
 *   Licentic-Event: license.renewed
 *   Licentic-Delivery: <delivery id>
 *   { "id": "evt_...", "type": "license.renewed", "createdAt": "...", "organizationId": "...", "data": { ... } }
 *
 * Receivers verify the signature over the raw body and reject timestamps older than
 * 5 minutes (see sdk/licentic.js verifyWebhook). Any 2xx reply counts as delivered.
 */
import crypto from "crypto";
import dns from "dns/promises";
import net from "net";
import mongoose from "mongoose";
import { WebhookEndpoint, WebhookDelivery } from "../models/webhook.model.js";
import License from "../models/license.model.js";
import logger from "../config/logger.config.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";

export const EVENT_TYPES = {
  "license.created": "A license was issued to a customer (purchase or allocation)",
  "license.activated": "A queued license became active",
  "license.renewed": "A license was renewed; data.license is the new term",
  "license.upgraded": "A customer moved to a higher plan",
  "license.seats_changed": "The user limit of a license changed (seat top-up or refund)",
  "license.updated": "Limits of a license were customized",
  "license.suspended": "A license was suspended",
  "license.reactivated": "A suspended license was reactivated",
  "license.expired": "A license reached its end date",
  "license.revoked": "A license was revoked (e.g. after a full refund)",
  "pool.low_stock": "A license pool fell below 10% of its units",
  "device.activated": "A device was activated on a license",
  "device.deactivated": "A device was removed from a license",
  "payment.succeeded": "A payment was captured and fulfilled",
  "payment.refunded": "A payment was refunded",
  "webhook.test": "Test event sent from the dashboard",
};

const MAX_ATTEMPTS = 7;
const BACKOFF_MS = [60e3, 5 * 60e3, 30 * 60e3, 2 * 3600e3, 6 * 3600e3, 12 * 3600e3];
const AUTO_DISABLE_AFTER = 50; // consecutive failed deliveries
const TIMEOUT_MS = 10_000;

export const newSecret = () => `whsec_${crypto.randomBytes(24).toString("base64url")}`;

export const signPayload = (secret, body, timestamp = Math.floor(Date.now() / 1000)) =>
  `t=${timestamp},v1=${crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;

// ---------------------------------------------------------------- endpoint URL safety
const isPrivateAddress = (ip) => {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v6 = ip.toLowerCase();
  return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80") || v6.startsWith("::ffff:127.") || v6.startsWith("::ffff:10.") || v6.startsWith("::ffff:192.168.");
};

/**
 * In production an endpoint must be https and resolve to a public address, so a
 * webhook can't be pointed at internal services (SSRF). Throws a message for the user.
 */
export const assertSafeEndpointUrl = async (rawUrl) => {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Enter a full URL, e.g. https://api.example.com/licentic/webhook");
  }
  const production = process.env.NODE_ENV === "production";
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("The URL must start with https://");
  if (production && url.protocol !== "https:") throw new Error("Webhook URLs must use https");
  if (url.username || url.password) throw new Error("Don't put credentials in the URL; verify the signature instead");
  if (!production) return url;

  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addresses.length) throw new Error("That host name doesn't resolve");
  if (addresses.some(isPrivateAddress)) throw new Error("Webhook URLs must point to a public address");
  return url;
};

// ---------------------------------------------------------------- payloads
/**
 * Stable public shape of a license in events and API v1 responses.
 * Accepts a license document or id; product, plan and owner are looked up when needed.
 */
export const licensePayload = async (licenseOrId) => {
  // Always re-read: callers pass documents in various populated states
  const license = await withoutTenantScope(() =>
    License.findById(licenseOrId?._id || licenseOrId)
      .populate("productId", "name productId")
      .populate("licenseTypeId", "name")
      .populate("ownerUserId", "name email orgName role")
  );
  if (!license) return null;
  const toObj = (m) => (m instanceof Map ? Object.fromEntries(m) : m && typeof m === "object" ? { ...m } : {});
  const product = license.productId?.name !== undefined ? license.productId : null;
  const plan = license.licenseTypeId?.name !== undefined ? license.licenseTypeId : null;
  const owner = license.ownerUserId?.email !== undefined ? license.ownerUserId : null;
  return {
    id: String(license._id),
    licenseKey: license.licenseKey || null,
    status: license.status,
    product: product ? { id: String(product._id), code: product.productId || null, name: product.name } : { id: String(license.productId) },
    plan: plan ? { id: String(plan._id), name: plan.name } : { id: String(license.licenseTypeId) },
    customer: owner ? { id: String(owner._id), name: owner.name, email: owner.email, organization: owner.orgName || null, role: owner.role } : { id: String(license.ownerUserId) },
    billingPeriod: license.billingPeriod || null,
    startDate: license.startDate || null,
    endDate: license.endDate || null,
    limits: toObj(license.maxLimits),
    usage: toObj(license.usage),
    autoRenew: !!license.autoRenew?.enabled,
  };
};

// ---------------------------------------------------------------- emitting
const endpointMatches = (endpoint, type, productId) =>
  (endpoint.events.includes("*") || endpoint.events.includes(type)) &&
  (!endpoint.productIds?.length || !productId || endpoint.productIds.some((p) => String(p) === String(productId)));

/**
 * Queues an event for every matching endpoint of the organization and starts delivery.
 * Never throws: a webhook problem must not break the business action that caused it.
 * Call it after the DB transaction commits.
 *
 * `data` is the event body; pass `productId` so product-filtered endpoints match.
 */
export const emitEvent = async (type, data, { tenantId, productId = null, onlyEndpointId = null } = {}) => {
  try {
    if (!tenantId) return [];
    const endpoints = await withoutTenantScope(() =>
      WebhookEndpoint.find({ tenantId, enabled: true, ...(onlyEndpointId ? { _id: onlyEndpointId } : {}) }).lean()
    );
    // A dashboard test always reaches the endpoint it was sent to
    const targets = onlyEndpointId ? endpoints : endpoints.filter((e) => endpointMatches(e, type, productId));
    if (!targets.length) return [];

    const event = {
      id: `evt_${crypto.randomBytes(12).toString("hex")}`,
      type,
      createdAt: new Date().toISOString(),
      organizationId: String(tenantId),
      data,
    };
    const deliveries = await withoutTenantScope(() =>
      WebhookDelivery.insertMany(
        targets.map((e) => ({ tenantId, endpointId: e._id, eventId: event.id, eventType: type, payload: event }))
      )
    );
    // First attempt right away; the cron retries what fails. A dashboard test is sent by its caller.
    if (!onlyEndpointId) {
      setImmediate(() => {
        for (const d of deliveries) deliverNow(d._id).catch(() => {});
      });
    }
    return deliveries;
  } catch (err) {
    logger.error("Webhook emit failed", { type, error: err.message });
    return [];
  }
};

// Convenience: an event about a license (payload built from the license)
export const emitLicenseEvent = async (type, license, extra = {}) => {
  try {
    const payload = await licensePayload(license);
    if (!payload) return [];
    const doc = license?.tenantId ? license : await withoutTenantScope(() => License.findById(license?._id || license).select("tenantId productId").lean());
    return emitEvent(type, { license: payload, ...extra }, { tenantId: doc?.tenantId, productId: doc?.productId?._id || doc?.productId });
  } catch (err) {
    logger.error("Webhook license event failed", { type, error: err.message });
    return [];
  }
};

// The same event for several licenses (e.g. a suspension cascading down a partner's tree)
export const emitForLicenses = async (type, licenses, extra = {}) => {
  for (const l of (licenses || []).slice(0, 500)) await emitLicenseEvent(type, l?._id || l, extra);
};

// Public shape of a payment in payment.* events
export const paymentPayload = (t) => ({
  id: String(t._id),
  kind: t.transactionType === "USER_LIMIT_UPGRADE" ? "seat_upgrade" : t.isRenewal ? "renewal" : t.isUpgrade ? "upgrade" : "purchase",
  status: t.status,
  amount: t.amount,
  subtotal: t.subtotal,
  gst: t.gstAmount,
  currency: t.currency || "INR",
  billingCycle: t.billingCycle || null,
  razorpayOrderId: t.orderId || null,
  razorpayPaymentId: t.transactionId || null,
  invoiceNumber: t.invoiceNumber || null,
  creditNoteNumber: t.creditNoteNumber || null,
  licenseId: t.createdLicenseId ? String(t.createdLicenseId) : t.licenseId ? String(t.licenseId) : null,
  customerId: t.userId ? String(t.userId) : null,
});

export const emitPaymentEvent = async (type, transactionId, extra = {}) => {
  try {
    const Transaction = mongoose.model("Transaction2");
    const t = await withoutTenantScope(() => Transaction.findById(transactionId).lean());
    if (!t) return [];
    let productId = null;
    if (t.licenseId) productId = (await withoutTenantScope(() => License.findById(t.licenseId).select("productId").lean()))?.productId;
    return emitEvent(type, { payment: paymentPayload(t), ...extra }, { tenantId: t.tenantId, productId });
  } catch (err) {
    logger.error("Webhook payment event failed", { type, error: err.message });
    return [];
  }
};

// ---------------------------------------------------------------- delivering
let fetchImpl = (...args) => fetch(...args);
// Test seam: the harness captures deliveries instead of making HTTP calls
export const setWebhookFetch = (fn) => {
  fetchImpl = fn || ((...args) => fetch(...args));
};

const attempt = async (delivery, endpoint) => {
  const body = JSON.stringify(delivery.payload);
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    await assertSafeEndpointUrl(endpoint.url);
    const res = await fetchImpl(endpoint.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Licentic-Webhooks/1.0",
        "Licentic-Event": delivery.eventType,
        "Licentic-Delivery": String(delivery._id),
        "Licentic-Signature": signPayload(endpoint.secret, body),
      },
      body,
      signal: controller.signal,
      redirect: "manual",
    });
    const text = await res.text().catch(() => "");
    return { ok: res.status >= 200 && res.status < 300, status: res.status, response: text.slice(0, 500), durationMs: Date.now() - started };
  } catch (err) {
    // fetch reports network problems as "fetch failed"; the cause says what actually happened
    const NETWORK = { ECONNREFUSED: "Connection refused", ENOTFOUND: "Host not found", ECONNRESET: "Connection reset", ETIMEDOUT: "Connection timed out", CERT_HAS_EXPIRED: "TLS certificate expired", DEPTH_ZERO_SELF_SIGNED_CERT: "Self-signed TLS certificate", UNABLE_TO_VERIFY_LEAF_SIGNATURE: "TLS certificate can't be verified" };
    const code = err.cause?.code;
    const error =
      err.name === "AbortError" ? `Timed out after ${TIMEOUT_MS / 1000}s` : code ? `${NETWORK[code] || "Network error"} (${code})` : err.message;
    return { ok: false, status: null, error, durationMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Claims one delivery and sends it. Overlapping workers can't send the same delivery
 * twice: the claim is atomic.
 */
export const deliverNow = async (deliveryId, { force = false } = {}) => {
  const claimFilter = { _id: deliveryId, status: force ? { $in: ["pending", "failed"] } : "pending" };
  if (!force) claimFilter.nextAttemptAt = { $lte: new Date() };
  const delivery = await withoutTenantScope(() =>
    WebhookDelivery.findOneAndUpdate(claimFilter, { $set: { status: "sending" }, $inc: { attempts: 1 } }, { new: true })
  );
  if (!delivery) return null;

  const endpoint = await withoutTenantScope(() => WebhookEndpoint.findById(delivery.endpointId).select("+secret"));
  if (!endpoint || (!endpoint.enabled && !force)) {
    await withoutTenantScope(() =>
      WebhookDelivery.updateOne({ _id: delivery._id }, { $set: { status: "failed", finishedAt: new Date(), lastError: "Endpoint removed or disabled" } })
    );
    return { status: "failed" };
  }

  const result = await attempt(delivery, endpoint);
  const now = new Date();
  if (result.ok) {
    await withoutTenantScope(async () => {
      await WebhookDelivery.updateOne(
        { _id: delivery._id },
        { $set: { status: "succeeded", lastStatusCode: result.status, lastResponse: result.response, lastError: null, durationMs: result.durationMs, deliveredAt: now, finishedAt: now } }
      );
      await WebhookEndpoint.updateOne({ _id: endpoint._id }, { $set: { consecutiveFailures: 0, lastDeliveryAt: now, lastSuccessAt: now } });
    });
    return { status: "succeeded", statusCode: result.status };
  }

  const finalAttempt = delivery.attempts >= MAX_ATTEMPTS;
  const lastError = result.error || `HTTP ${result.status}`;
  await withoutTenantScope(async () => {
    await WebhookDelivery.updateOne(
      { _id: delivery._id },
      {
        $set: {
          status: finalAttempt ? "failed" : "pending",
          lastStatusCode: result.status,
          lastResponse: result.response || null,
          lastError,
          durationMs: result.durationMs,
          ...(finalAttempt ? { finishedAt: now } : { nextAttemptAt: new Date(Date.now() + BACKOFF_MS[Math.min(delivery.attempts - 1, BACKOFF_MS.length - 1)]) }),
        },
      }
    );
    const updated = await WebhookEndpoint.findOneAndUpdate(
      { _id: endpoint._id },
      { $inc: { consecutiveFailures: 1 }, $set: { lastDeliveryAt: now } },
      { new: true }
    );
    if (updated && updated.enabled && updated.consecutiveFailures >= AUTO_DISABLE_AFTER) {
      await WebhookEndpoint.updateOne(
        { _id: endpoint._id },
        { $set: { enabled: false, disabledReason: `Switched off after ${AUTO_DISABLE_AFTER} failed deliveries in a row` } }
      );
      logger.warn("Webhook endpoint auto-disabled", { endpointId: endpoint._id });
    }
  });
  return { status: finalAttempt ? "failed" : "retrying", statusCode: result.status, error: lastError };
};

// Cron: due retries, plus deliveries a crashed worker left in "sending"
export const processWebhookDeliveries = async ({ limit = 100 } = {}) => {
  const stats = { sent: 0, failed: 0, retrying: 0 };
  await withoutTenantScope(() =>
    WebhookDelivery.updateMany(
      { status: "sending", updatedAt: { $lte: new Date(Date.now() - 10 * 60e3) } },
      { $set: { status: "pending" } }
    )
  );
  const due = await withoutTenantScope(() =>
    WebhookDelivery.find({ status: "pending", nextAttemptAt: { $lte: new Date() } }).sort({ nextAttemptAt: 1 }).limit(limit).select("_id").lean()
  );
  for (const d of due) {
    const r = await deliverNow(d._id);
    if (r?.status === "succeeded") stats.sent++;
    else if (r?.status === "failed") stats.failed++;
    else if (r) stats.retrying++;
  }
  return stats;
};

export const isValidObjectId = (id) => mongoose.isValidObjectId(id);
