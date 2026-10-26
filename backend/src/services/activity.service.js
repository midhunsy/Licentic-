/**
 * Activity tracking: every change in the system ends up in the append-only audit log.
 *
 * - Features describe their own actions with recordAudit() ("license.suspend", ...).
 * - Any request that changes something (POST/PUT/PATCH/DELETE, plus exports) and that no
 *   feature described is still recorded automatically, so nothing goes untracked.
 * - Each entry carries `visibleTo`: the people it is about and the partners above them, so
 *   every layer reads its own part (organization and platform admin read everything).
 *
 * Entries made during a request are written just before the response is sent, after a
 * transaction has committed (so new records can be described) and only when the request
 * succeeded, unless flagged `always` (e.g. a failed sign-in).
 */
import { AsyncLocalStorage } from "node:async_hooks";
import AuditLog from "../models/auditLog.model.js";
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import Transaction from "../models/transaction.model.js";
import Product from "../models/product.model.js";
import LicenseType from "../models/licenseType.model.js";
import logger from "../config/logger.config.js";
import { getContext } from "../utils/requestContext.js";
import { getDefaultTenantId } from "../utils/tenantPlugin.js";

const storage = new AsyncLocalStorage();
export const getActivity = () => storage.getStore() || null;

// ---------------------------------------------------------------- who an entry is about
const MAX_CHAIN = 6;

// The owners of a license and of every pool above it (customer -> channel partner -> distributor -> organization)
const licenseChain = async (licenseId, ids) => {
  let id = licenseId;
  let first = null;
  for (let hop = 0; id && hop < MAX_CHAIN; hop++) {
    const lic = await License.findById(id).select("ownerUserId parentLicenseId licenseKey").lean();
    if (!lic) break;
    if (!first) first = lic;
    if (lic.ownerUserId) ids.add(String(lic.ownerUserId));
    id = lic.parentLicenseId;
  }
  return first;
};

// A person plus the partners above them
const userChain = async (userId, ids) => {
  const user = await User.findById(userId).select("name email role parentDistributor").lean();
  if (!user) return null;
  ids.add(String(user._id));
  if (user.parentDistributor) ids.add(String(user.parentDistributor));
  if (user.role === "customer") {
    // A customer belongs to whoever allocated their licenses
    const licenses = await License.find({ ownerUserId: user._id }).select("parentLicenseId").limit(20).lean();
    for (const l of licenses) if (l.parentLicenseId) await licenseChain(l.parentLicenseId, ids);
  }
  return user;
};

const describe = async ({ entityType, entityId, actorId, extraUserIds = [], entityKey }) => {
  const ids = new Set();
  let label = null;
  try {
    if (actorId) {
      // A channel partner's own actions are visible to their distributor
      const actor = await User.findById(actorId).select("role parentDistributor").lean();
      ids.add(String(actorId));
      if (actor?.role === "channel_partner" && actor.parentDistributor) ids.add(String(actor.parentDistributor));
    }
    for (const id of extraUserIds) if (id) await userChain(id, ids);

    let licenseId = entityType === "license" ? entityId : null;
    if (!licenseId && entityKey) licenseId = (await License.findOne({ licenseKey: entityKey }).select("_id").lean())?._id;

    if (licenseId) {
      const lic = await licenseChain(licenseId, ids);
      label = lic?.licenseKey || entityKey || null;
    } else if (entityType === "user" && entityId) {
      const u = await userChain(entityId, ids);
      if (u) label = `${u.name} (${u.email})`;
    } else if (entityType === "transaction" && entityId) {
      const t = await Transaction.findById(entityId).select("userId licenseId createdLicenseId invoiceNumber amount").lean();
      if (t) {
        if (t.userId) await userChain(t.userId, ids);
        if (t.createdLicenseId || t.licenseId) await licenseChain(t.createdLicenseId || t.licenseId, ids);
        label = t.invoiceNumber || `Payment of ₹${t.amount ?? "?"}`;
      }
    } else if (entityType === "product" && entityId) {
      label = (await Product.findById(entityId).select("name").lean())?.name || null;
    } else if (["plan", "licenseType"].includes(entityType) && entityId) {
      label = (await LicenseType.findById(entityId).select("name").lean())?.name || null;
    }
  } catch (err) {
    logger.warn("Activity scope lookup failed", { entityType, error: err.message });
  }
  return { visibleTo: [...ids], entityLabel: label };
};

export const writeEntry = async (entry) => {
  try {
    const { extraUserIds, entityKey, ...fields } = entry;
    const scope = await describe({ entityType: fields.entityType, entityId: fields.entityId, actorId: fields.actorId, extraUserIds, entityKey });
    await AuditLog.create({ ...fields, visibleTo: scope.visibleTo, entityLabel: fields.entityLabel || scope.entityLabel });
  } catch (err) {
    logger.error("Audit write failed", { action: entry.action, error: err.message });
  }
};

/**
 * Queues an entry on the current request, or returns false when there is none (cron jobs,
 * work after the response) so the caller writes it straight away.
 */
export const queueEntry = (entry, { always = false } = {}) => {
  const marker = getActivity();
  if (!marker || marker.flushed) return false;
  marker.described = true;
  marker.pending.push({ entry, always });
  return true;
};

// ---------------------------------------------------------------- automatic capture
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Machine traffic and personal UI settings: tracked by their own counters, not as activity
const SKIP = [
  /^\/api\/heartbeat\//,
  /^\/api\/usage\//,
  /^\/api\/(user|auth)\/(refresh|login|login\/mfa|logout)$/, // sign-in and sign-out are described by their own code
  /^\/api\/(user|auth)\/me\/(preferences|background)$/,
  /^\/api\/alerts\/.*(read|dismiss)$/,
  /^\/api\/v1\/licenses\/(validate|[^/]+\/(usage|heartbeat))$/,
  /^\/api\/payment\/webhook$/, // payments describe themselves; ignored provider events are noise
];
const EXPORT = /(\/export|\.csv|format=csv|\/invoice\/|\/data-export)/i;

// Readable names for changes no feature describes yet: [METHOD and route pattern, action, entity type]
const NAMES = [
  [/^POST \/api\/customer-support\/?$/, "support.ticket_create", "ticket"],
  [/^PATCH \/api\/customer-support\/:id$/, "support.ticket_update", "ticket"],
  [/^(PATCH|PUT) \/api\/(user|auth)\/update\/me$/, "user.profile_update", "user"],
  [/^(PATCH|PUT) \/api\/(user|auth)\/(me|:id)\/location$/, "user.location", "user"],
  [/^POST \/api\/partner-program\/create$/, "partner_application.submit", "partner_application"],
  [/^PATCH \/api\/partner-program\/update-status\//, "partner_application.decide", "partner_application"],
  [/^PATCH \/api\/partner-program\/assign-distributor\//, "partner_application.assign_distributor", "partner_application"],
  [/^POST \/api\/partner-program\/resend-credentials\//, "partner_application.resend_credentials", "partner_application"],
  [/^POST \/api\/license\/request-suspension\//, "license_request.suspension", "license"],
  [/^POST \/api\/license\/request-reactivation\//, "license_request.reactivation", "license"],
  [/^(PATCH|POST) \/api\/license\/requests?\//, "license_request.decide", "license"],
  [/^POST \/api\/renewal\/renew-now$/, "renewal.start", "license"],
  [/^POST \/api\/renewal\/auto-renew\//, "renewal.auto_renew_change", "license"],
  [/^POST \/api\/renewal\//, "renewal.update", "license"],
  [/^POST \/api\/lms\/purchase-license$/, "purchase.start", "license"],
  [/^POST \/api\/payment\/create-order$/, "payment.order_create", "transaction"],
  [/^POST \/api\/payment\/verify/, "payment.verify", "transaction"],
  [/\/api\/feature-registry/, "feature_registry.change", "product"],
  [/\/api\/cors-config/, "settings.cors_change", "setting"],
  [/^POST \/api\/(user|auth)\/logout$/, "auth.logout", "user"],
  [/^POST \/api\/(user|auth)\/forgot-password$/, "auth.password_reset_request", "user"],
  [/^POST \/api\/(user|auth)\/register$/, "user.signup", "user"],
  [/^POST \/api\/v1\/licenses\/:licenseKey\/activate$/, "device.activate", "license"],
  [/^POST \/api\/v1\/licenses\/:licenseKey\/deactivate$/, "device.deactivate", "license"],
  [/^GET .*\/invoice\//, "payment.invoice_download", "transaction"],
  [/^GET .*(export|csv|data-export)/i, "report.export", "report"],
];

// The route as a pattern, taken from the URL itself: Express has already left the router by
// the time an error response ends, so req.route/baseUrl can't be relied on here
const ID = /\/([0-9a-f]{24})(?=\/|$)/gi;
const KEY = /\/(LIC-[A-Z0-9-]+)(?=\/|$)/i;
export const patternOf = (url) => url.split("?")[0].replace(ID, "/:id").replace(KEY, "/:licenseKey");

const VERB = { POST: "create", PUT: "update", PATCH: "update", DELETE: "delete", GET: "view" };
const AREA_TYPE = { license: "license", user: "user", auth: "user", payment: "transaction", product: "product", licenseType: "plan", "customer-support": "ticket", "partner-program": "partner_application", renewal: "license" };

export const nameFor = (method, pattern, isExport) => {
  const key = `${method} ${pattern}`;
  const hit = NAMES.find(([re]) => re.test(key));
  if (hit) return { action: hit[1], entityType: hit[2] };
  if (isExport) return { action: "report.export", entityType: "report" };
  // Fallback: area plus the last meaningful path word ("PATCH /api/user/:id/location" -> user.location)
  const parts = pattern.split("/").filter(Boolean); // ["api", "user", ":id", "location"]
  const area = parts[1] || "api";
  const tail = [...parts.slice(2)].reverse().find((p) => !p.startsWith(":") && p !== "me");
  const slug = (s) => s.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
  return { action: `${slug(area)}.${tail ? slug(tail) : VERB[method] || method.toLowerCase()}`, entityType: AREA_TYPE[area] || slug(area) };
};

const entityFromUrl = (url, entityType, actorId) => {
  const path = url.split("?")[0];
  const id = [...path.matchAll(ID)][0]?.[1] || null;
  const licenseKey = path.match(KEY)?.[1] || null;
  // "/me" routes are about the caller
  const self = !id && entityType === "user" && /\/me(\/|$)/.test(path) ? actorId : null;
  return { entityType, entityId: id || self || null, entityKey: licenseKey };
};

const flush = async (marker, res, ctx) => {
  const ok = res.statusCode < 400;
  for (const { entry, always } of marker.pending) {
    if (ok || always) await writeEntry({ statusCode: res.statusCode, ...entry });
  }
  if (marker.described) return;

  const req = marker.req;
  const path = req.originalUrl.split("?")[0];
  if (!path.startsWith("/api/") || SKIP.some((re) => re.test(path))) return;
  const isExport = req.method === "GET" && EXPORT.test(req.originalUrl);
  if (!MUTATING.has(req.method) && !isExport) return;
  if ([404, 405, 429].includes(res.statusCode)) return; // not a real attempt at anything

  const pattern = patternOf(req.originalUrl);
  const { action, entityType } = nameFor(req.method, pattern, isExport);
  const user = req.user;
  const entity = entityFromUrl(req.originalUrl, entityType, ctx?.userId || user?.userid);
  await writeEntry({
    action,
    ...entity,
    meta: ok ? null : { error: res.locals?.errorMessage || null },
    // Anonymous public calls (contact form, sign-up) belong to the default organization
    tenantId: ctx?.tenantId || user?.tenantId || res.locals?.activityTenantId || getDefaultTenantId() || undefined,
    actorId: ctx?.userId || user?.userid || null,
    actorRole: ctx?.role || user?.role || (req.integration ? "integration" : "anonymous"),
    ip: req.ip || null,
    requestId: req.id || null,
    userAgent: req.get("user-agent")?.slice(0, 200) || null,
    route: `${req.method} ${pattern}`,
    statusCode: res.statusCode,
    outcome: ok ? "success" : "failed",
    source: "request",
  });
};

const FLUSH_WAIT_MS = 3000;

/** Mount early (after the request id): tracks one request and writes its entries before it ends. */
export const activityTracker = (req, res, next) => {
  const marker = { req, pending: [], described: false, flushed: false };
  const end = res.end;
  res.end = function (...args) {
    if (marker.flushed) return end.apply(this, args);
    marker.flushed = true;
    const ctx = getContext(); // the request's user and organization, still in scope here
    const writing = flush(marker, res, ctx).catch((err) => logger.error("Activity flush failed", { error: err.message }));
    // The log never holds a response up for long: after FLUSH_WAIT_MS the response goes
    // out and the entries finish writing in the background
    let timer;
    const waited = new Promise((resolve) => { timer = setTimeout(resolve, FLUSH_WAIT_MS); });
    Promise.race([writing, waited]).finally(() => {
      clearTimeout(timer);
      end.apply(this, args);
    });
    return this;
  };
  storage.run(marker, next);
};
