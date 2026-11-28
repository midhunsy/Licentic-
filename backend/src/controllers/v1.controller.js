/**
 * Public integration API v1: what an application or website calls to check and
 * meter licenses. Authenticated with an organization API key (x-api-key header or
 * "Authorization: Bearer lk_..."). Errors always have the shape
 *   { "error": { "code": "DEVICE_LIMIT_REACHED", "message": "..." } }
 * Licenses are addressed by their license key, the value customers see.
 */
import License from "../models/license.model.js";
import LicenseDevice from "../models/licenseDevice.model.js";
import User from "../models/user.model.js";
import Product from "../models/product.model.js";
import { licensePayload, emitLicenseEvent } from "../services/webhook.service.js";
import { normalizeEmail } from "../utils/projectScope.js";
import logger from "../config/logger.config.js";
import { cleanFeedback, recordFeedback } from "../services/feedback.service.js";
import { extendLicense as extendLicenseService, ExtensionError } from "../services/licenseExtension.service.js";
import CustomerSupport from "../models/customerSupport.model.js";
import ApiError from "../utils/ApiError.js";
import { addMessage, conversationOf, createTicket, presentTicket, rateTicket, ticketLink } from "../services/support.service.js";

export class V1Error extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const v1 = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

const DEVICE_LIMIT_SLUGS = ["max-devices", "devices", "user-limit", "users"];
const USAGE_SLUG = /^[A-Za-z0-9_-]{1,64}$/;
const KEY_RE = /^[A-Za-z0-9-]{8,80}$/;

// Device ceiling of a license: its max-devices limit, else its user limit, else unlimited
export const deviceLimit = (license) => {
  const limits = license.maxLimits instanceof Map ? Object.fromEntries(license.maxLimits) : license.maxLimits || {};
  for (const slug of DEVICE_LIMIT_SLUGS) if (typeof limits[slug] === "number" && limits[slug] > 0) return limits[slug];
  return null;
};

/**
 * Finds a license by key inside the caller's organization (tenant scope does that),
 * and within the key's product when the API key is limited to one product.
 */
const findLicense = async (req, licenseKey) => {
  if (typeof licenseKey !== "string" || !KEY_RE.test(licenseKey)) throw new V1Error(400, "INVALID_LICENSE_KEY", "licenseKey is missing or malformed");
  const filter = { licenseKey };
  if (req.integration?.productId) filter.productId = req.integration.productId;
  const license = await License.findOne(filter);
  if (!license) throw new V1Error(404, "LICENSE_NOT_FOUND", "No license with this key");
  return license;
};

const checkProductCode = async (license, productCode) => {
  if (!productCode) return true;
  const product = await Product.findById(license.productId).select("productId name").lean();
  return !!product && (product.productId === productCode || product.name === productCode);
};

// Why a license is or isn't usable right now
const evaluate = (license) => {
  if (license.status === "suspended") return { valid: false, code: "SUSPENDED", message: "The license is suspended" };
  if (license.status === "revoked") return { valid: false, code: "REVOKED", message: "The license was revoked" };
  if (license.status === "expired" || (license.endDate && new Date(license.endDate) <= new Date())) {
    return { valid: false, code: "EXPIRED", message: "The license has expired" };
  }
  if (license.status !== "active") return { valid: false, code: "NOT_ACTIVE", message: `The license is ${license.status}` };
  return { valid: true, code: "VALID", message: "The license is valid" };
};

const touch = (license) => License.updateOne({ _id: license._id }, { $set: { lastSeenAt: new Date() } }).catch(() => {});

// POST /api/v1/licenses/validate { licenseKey, deviceId?, productCode? }
export const validateLicense = v1(async (req, res) => {
  const { licenseKey, deviceId, productCode } = req.body || {};
  let license;
  try {
    license = await findLicense(req, licenseKey);
  } catch (err) {
    // Validation answers with valid:false rather than an error, so apps can branch on one field
    if (err.code === "LICENSE_NOT_FOUND") return res.status(200).json({ valid: false, code: "LICENSE_NOT_FOUND", message: err.message, license: null });
    throw err;
  }
  if (!(await checkProductCode(license, productCode))) {
    return res.status(200).json({ valid: false, code: "PRODUCT_MISMATCH", message: "This license is for a different product", license: null });
  }

  let result = evaluate(license);
  let device = null;
  if (deviceId) {
    device = await LicenseDevice.findOne({ licenseId: license._id, deviceId: String(deviceId) }).lean();
    if (device) LicenseDevice.updateOne({ _id: device._id }, { $set: { lastSeenAt: new Date() } }).catch(() => {});
    else if (result.valid) result = { valid: false, code: "DEVICE_NOT_ACTIVATED", message: "Activate this device first" };
  }
  touch(license);
  res.status(200).json({
    ...result,
    license: await licensePayload(license),
    device: deviceId ? { activated: !!device, deviceId: String(deviceId) } : undefined,
  });
});

// GET /api/v1/licenses/:licenseKey
export const getLicense = v1(async (req, res) => {
  const license = await findLicense(req, req.params.licenseKey);
  const [payload, devices] = await Promise.all([licensePayload(license), LicenseDevice.countDocuments({ licenseId: license._id })]);
  res.status(200).json({ license: { ...payload, devices: { active: devices, limit: deviceLimit(license) } }, ...evaluate(license) });
});

// GET /api/v1/customers/:email/licenses?productCode=&status=
export const listCustomerLicenses = v1(async (req, res) => {
  const email = normalizeEmail(req.params.email);
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new V1Error(400, "INVALID_EMAIL", "A valid email is required");
  const owners = await User.find({ email, isDeleted: { $ne: true } }).select("_id").lean();
  if (!owners.length) return res.status(200).json({ licenses: [] });

  const filter = { ownerUserId: { $in: owners.map((o) => o._id) } };
  if (req.integration?.productId) filter.productId = req.integration.productId;
  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.productCode) {
    const product = await Product.findOne({ $or: [{ productId: String(req.query.productCode) }, { name: String(req.query.productCode) }] }).select("_id").lean();
    if (!product) return res.status(200).json({ licenses: [] });
    filter.productId = product._id;
  }
  const licenses = await License.find(filter).sort({ endDate: -1 }).limit(100).select("_id");
  res.status(200).json({ licenses: (await Promise.all(licenses.map((l) => licensePayload(l)))).filter(Boolean) });
});

// POST /api/v1/licenses/:licenseKey/activate { deviceId, name?, platform?, appVersion? }
export const activateDevice = v1(async (req, res) => {
  const license = await findLicense(req, req.params.licenseKey);
  const { deviceId, name, platform, appVersion } = req.body || {};
  if (typeof deviceId !== "string" || !deviceId.trim() || deviceId.length > 200) throw new V1Error(400, "INVALID_DEVICE_ID", "deviceId is required (up to 200 characters)");
  const state = evaluate(license);
  if (!state.valid) throw new V1Error(403, state.code, state.message);

  const existing = await LicenseDevice.findOne({ licenseId: license._id, deviceId: deviceId.trim() });
  if (existing) {
    existing.lastSeenAt = new Date();
    if (name) existing.name = String(name).slice(0, 120);
    if (appVersion) existing.appVersion = String(appVersion).slice(0, 40);
    await existing.save();
    return res.status(200).json({ activated: true, alreadyActive: true, device: existing.toObject() });
  }

  const limit = deviceLimit(license);
  if (limit !== null) {
    const active = await LicenseDevice.countDocuments({ licenseId: license._id });
    if (active >= limit) throw new V1Error(409, "DEVICE_LIMIT_REACHED", `This license allows ${limit} device(s); deactivate one first`);
  }
  let device;
  try {
    device = await LicenseDevice.create({
      licenseId: license._id,
      tenantId: license.tenantId,
      deviceId: deviceId.trim(),
      name: name ? String(name).slice(0, 120) : null,
      platform: platform ? String(platform).slice(0, 60) : null,
      appVersion: appVersion ? String(appVersion).slice(0, 40) : null,
      ip: req.ip,
    });
  } catch (err) {
    // Two simultaneous activations of the same device: the second one just reads it
    if (err.code === 11000) return res.status(200).json({ activated: true, alreadyActive: true, device: await LicenseDevice.findOne({ licenseId: license._id, deviceId: deviceId.trim() }).lean() });
    throw err;
  }
  // Re-check the limit after inserting, so racing activations can't exceed it
  if (limit !== null && (await LicenseDevice.countDocuments({ licenseId: license._id })) > limit) {
    await LicenseDevice.deleteOne({ _id: device._id });
    throw new V1Error(409, "DEVICE_LIMIT_REACHED", `This license allows ${limit} device(s); deactivate one first`);
  }
  touch(license);
  await emitLicenseEvent("device.activated", license, { device: { deviceId: device.deviceId, name: device.name, platform: device.platform } });
  res.status(201).json({ activated: true, alreadyActive: false, device: device.toObject(), devices: { limit } });
});

// POST /api/v1/licenses/:licenseKey/deactivate { deviceId }
export const deactivateDevice = v1(async (req, res) => {
  const license = await findLicense(req, req.params.licenseKey);
  const { deviceId } = req.body || {};
  if (typeof deviceId !== "string" || !deviceId.trim()) throw new V1Error(400, "INVALID_DEVICE_ID", "deviceId is required");
  const removed = await LicenseDevice.findOneAndDelete({ licenseId: license._id, deviceId: deviceId.trim() });
  if (!removed) throw new V1Error(404, "DEVICE_NOT_FOUND", "This device isn't activated on the license");
  await emitLicenseEvent("device.deactivated", license, { device: { deviceId: removed.deviceId, name: removed.name } });
  res.status(200).json({ deactivated: true });
});

// GET /api/v1/licenses/:licenseKey/devices
export const listDevices = v1(async (req, res) => {
  const license = await findLicense(req, req.params.licenseKey);
  const devices = await LicenseDevice.find({ licenseId: license._id }).sort({ activatedAt: 1 }).lean();
  res.status(200).json({ devices, limit: deviceLimit(license) });
});

// POST /api/v1/licenses/:licenseKey/usage { feature, quantity? }  (atomic; refuses to pass the limit)
export const recordUsage = v1(async (req, res) => {
  const license = await findLicense(req, req.params.licenseKey);
  const { feature } = req.body || {};
  const quantity = req.body?.quantity ?? 1;
  if (typeof feature !== "string" || !USAGE_SLUG.test(feature)) throw new V1Error(400, "INVALID_FEATURE", "feature must be a feature slug");
  if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0) throw new V1Error(400, "INVALID_QUANTITY", "quantity must be a positive number");
  const state = evaluate(license);
  if (!state.valid) throw new V1Error(403, state.code, state.message);

  const max = license.maxLimits?.get?.(feature);
  const filter = { _id: license._id };
  if (max !== undefined) filter.$or = [{ [`usage.${feature}`]: { $lte: max - quantity } }, { [`usage.${feature}`]: { $exists: false } }];
  const updated = await License.findOneAndUpdate(filter, { $inc: { [`usage.${feature}`]: quantity }, $set: { lastSeenAt: new Date() } }, { new: true });
  if (!updated) {
    throw new V1Error(409, "USAGE_LIMIT_REACHED", `The ${feature} limit (${max}) would be exceeded`);
  }
  const used = updated.usage?.get?.(feature) ?? quantity;
  res.status(200).json({ feature, used, limit: max ?? null, remaining: max !== undefined ? Math.max(0, max - used) : null });
});

// POST /api/v1/licenses/:licenseKey/heartbeat { deviceId? } -> current state, for periodic checks
export const heartbeat = v1(async (req, res) => {
  const license = await findLicense(req, req.params.licenseKey);
  const { deviceId } = req.body || {};
  if (deviceId) LicenseDevice.updateOne({ licenseId: license._id, deviceId: String(deviceId) }, { $set: { lastSeenAt: new Date() } }).catch(() => {});
  touch(license);
  const state = evaluate(license);
  res.status(200).json({ ...state, status: license.status, endDate: license.endDate, checkedAt: new Date().toISOString() });
});

/**
 * POST /api/v1/feedback { licenseKey? | productCode?, rating?, category?, message?, name?, email? }
 * Feedback sent from inside the software. With a license key it is tied to that license and its
 * customer; otherwise name the product by its code (a product-scoped key names it already).
 */
export const submitFeedback = v1(async (req, res) => {
  const body = req.body || {};
  let license = null;
  let product = null;
  if (body.licenseKey) {
    license = await findLicense(req, body.licenseKey);
    product = await Product.findById(license.productId).select("name productId tenantId").lean();
  } else {
    const code = String(body.productCode || "").trim().toUpperCase();
    const filter = req.integration?.productId ? { _id: req.integration.productId } : code ? { productId: code } : null;
    if (!filter) throw new V1Error(400, "PRODUCT_REQUIRED", "Send licenseKey, or productCode (the product's code from the Products page)");
    product = await Product.findOne(filter).select("name productId tenantId").lean();
  }
  if (!product) throw new V1Error(404, "PRODUCT_NOT_FOUND", "No product with this code");

  let fields;
  try {
    fields = cleanFeedback(body);
  } catch (err) {
    // Too large (413) and not an image (415) keep their status, so the app can tell the user why
    const status = [413, 415].includes(err.statusCode) ? err.statusCode : 400;
    throw new V1Error(status, status === 413 ? "IMAGE_TOO_LARGE" : status === 415 ? "UNSUPPORTED_IMAGE" : "INVALID_FEEDBACK", err.message);
  }
  const saved = await recordFeedback({ product, fields, source: "app", license, userAgent: req.get("user-agent") });
  // A retry of feedback already received (same externalId) answers 200 with the stored id
  res.status(saved.duplicate ? 200 : 201).json({ success: true, id: saved._id, received: true, duplicate: !!saved.duplicate, externalId: saved.externalId || null });
});

// POST /api/v1/license/extend { licenseId, email, days, referenceId, reason? }
// Adds days to the current expiry (Refer & Earn rewards); the same referenceId never adds twice
export const extendLicense = v1(async (req, res) => {
  const { licenseId, email, days, referenceId, reason } = req.body || {};
  try {
    const result = await extendLicenseService({ licenseId, email, days, referenceId, reason, integration: req.integration, req });
    res.status(200).json(result);
  } catch (err) {
    if (err instanceof ExtensionError) throw new V1Error(err.status, err.code, err.message);
    throw err;
  }
});

// ---------------------------------------------------------------- support tickets

const V1_CODES = { 400: "INVALID_REQUEST", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT", 413: "IMAGE_TOO_LARGE", 415: "UNSUPPORTED_IMAGE" };
// Support calls: the service's errors in the v1 shape
const v1Support = (handler) =>
  v1(async (req, res) => {
    // Ticket numbers belong to one organization: the old global key can't tell which
    if (req.integration?.legacy) throw new V1Error(403, "ORGANIZATION_KEY_REQUIRED", "Use your organization's API key (API keys page) for support tickets");
    try {
      await handler(req, res);
    } catch (err) {
      if (err instanceof ApiError) throw new V1Error(err.statusCode, V1_CODES[err.statusCode] || "INVALID_REQUEST", err.message);
      throw err;
    }
  });

const ticketByNumber = async (req) => {
  const n = Number(String(req.params.number || "").replace(/^#/, ""));
  if (!Number.isInteger(n) || n < 1) throw new V1Error(400, "INVALID_TICKET_NUMBER", "Use the ticket number, e.g. 1042");
  const filter = { number: n };
  if (req.integration?.productId) filter.productId = req.integration.productId;
  const ticket = await CustomerSupport.findOne(filter).select("+accessToken").populate("productId", "name").lean();
  if (!ticket) throw new V1Error(404, "TICKET_NOT_FOUND", "No support ticket with this number");
  return ticket;
};

const ticketOut = async (ticket, { withMessages = false } = {}) => ({
  ticket: presentTicket(ticket, { forCustomer: true }),
  // The customer's own page for this ticket (open it in a browser from the app)
  url: ticketLink(ticket.accessToken),
  ...(withMessages ? { messages: await conversationOf(ticket, { forCustomer: true }) } : {}),
});

// POST /api/v1/support/tickets { email, name, subject, message, category?, priority?, licenseKey? | productCode?, images?, externalId?, phone?, company? }
export const createSupportTicket = v1Support(async (req, res) => {
  const b = req.body || {};
  let product = null;
  let license = null;
  if (b.licenseKey) {
    license = await findLicense(req, b.licenseKey);
    product = await Product.findById(license.productId).select("name productId tenantId").lean();
  } else if (req.integration?.productId) {
    product = await Product.findById(req.integration.productId).select("name productId tenantId").lean();
  } else if (b.productCode) {
    product = await Product.findOne({ productId: String(b.productCode).trim().toUpperCase() }).select("name productId tenantId").lean();
    if (!product) throw new V1Error(404, "PRODUCT_NOT_FOUND", "No product with this code");
  }
  const { ticket, duplicate } = await createTicket({
    tenantId: product?.tenantId || req.integration.tenantId,
    product,
    licenseId: license?._id || null,
    name: b.name,
    email: b.email || (license ? (await User.findById(license.ownerUserId).select("email").lean())?.email : null),
    phone: b.phone,
    company: b.company,
    subject: b.subject,
    message: b.message,
    category: b.category,
    priority: b.priority,
    images: b.images,
    externalId: b.externalId,
    channel: "app",
    req,
  });
  const full = await CustomerSupport.findById(ticket._id).select("+accessToken").populate("productId", "name").lean();
  res.status(duplicate ? 200 : 201).json({ success: true, duplicate, ...(await ticketOut(full)) });
});

// GET /api/v1/support/tickets?email=&status=
export const listSupportTickets = v1Support(async (req, res) => {
  const email = normalizeEmail(req.query.email || "");
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new V1Error(400, "INVALID_EMAIL", "Pass the customer's email: ?email=");
  const filter = { email };
  if (req.integration?.productId) filter.productId = req.integration.productId;
  if (req.query.status) filter.status = String(req.query.status).toUpperCase();
  const rows = await CustomerSupport.find(filter).sort({ lastMessageAt: -1 }).limit(100).populate("productId", "name").lean();
  res.status(200).json({ success: true, tickets: rows.map((t) => presentTicket(t, { forCustomer: true })) });
});

// GET /api/v1/support/tickets/:number
export const getSupportTicket = v1Support(async (req, res) => {
  const ticket = await ticketByNumber(req);
  res.status(200).json({ success: true, ...(await ticketOut(ticket, { withMessages: true })) });
});

// POST /api/v1/support/tickets/:number/messages { message, images? } — the customer's reply
export const replySupportTicket = v1Support(async (req, res) => {
  const ticket = await ticketByNumber(req);
  await addMessage({ ticket, author: { type: "customer", id: ticket.customerId || null, name: ticket.fullName }, body: req.body?.message, images: req.body?.images, req });
  const fresh = await CustomerSupport.findById(ticket._id).select("+accessToken").populate("productId", "name").lean();
  res.status(201).json({ success: true, ...(await ticketOut(fresh, { withMessages: true })) });
});

// POST /api/v1/support/tickets/:number/feedback { rating 1-5, comment? }
export const rateSupportTicket = v1Support(async (req, res) => {
  const ticket = await ticketByNumber(req);
  const updated = await rateTicket({ ticket, score: req.body?.rating, comment: req.body?.comment, req });
  res.status(200).json({ success: true, ticket: presentTicket(updated, { forCustomer: true }) });
});

// Error shape for everything under /api/v1 (success/message mirror it for simple clients)
export const v1ErrorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof V1Error) return res.status(err.status).json({ success: false, message: err.message, error: { code: err.code, message: err.message }, requestId: req.id });
  if (err.type === "entity.parse.failed") return res.status(400).json({ success: false, message: "Request body is not valid JSON", error: { code: "INVALID_JSON", message: "Request body is not valid JSON" }, requestId: req.id });
  logger.error(`API v1 error: ${err.message}`, { requestId: req.id, url: req.originalUrl, stack: err.stack });
  res.status(500).json({ success: false, message: "Something went wrong", error: { code: "INTERNAL_ERROR", message: "Something went wrong" }, requestId: req.id });
};
