/**
 * Bulk import from a spreadsheet: customers, partners, and license allocations.
 *
 * Every row goes through the same rules as doing it by hand in the dashboard: who may create or
 * allocate to whom, partner privacy, pool stock, one customer account per email, invitations.
 * A preview (dryRun) checks every row and writes nothing; the import then does each row on its
 * own, so one bad row never stops the others.
 */
import { alreadyActiveMessage, findActiveLicense } from "./allocationGuard.service.js";
import mongoose from "mongoose";
import User from "../models/user.model.js";
import License from "../models/license.model.js";
import Product from "../models/product.model.js";
import LicenseType from "../models/licenseType.model.js";
import ApiError from "../utils/ApiError.js";
import { createUserService } from "./user.service.js";
import { issueInvite, unusablePassword } from "./invite.service.js";
import { assertCustomerReachable } from "./partnerScope.service.js";
import { findCustomerByEmail, normalizeEmail } from "../utils/projectScope.js";
import { toStateCode } from "../utils/zones.js";
import { allocationHandler, customDuration } from "../controllers/license/allocation.controller.js";

export const MAX_ROWS = 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
const PERIODS = { monthly: "monthly", month: "monthly", "1 month": "monthly", "1m": "monthly",
  quarterly: "quarterly", quarter: "quarterly", "3 months": "quarterly", "3m": "quarterly",
  "half-yearly": "half-yearly", "half yearly": "half-yearly", halfyearly: "half-yearly", "6 months": "half-yearly", "6m": "half-yearly",
  yearly: "yearly", annual: "yearly", annually: "yearly", year: "yearly", "12 months": "yearly", "1 year": "yearly", "12m": "yearly" };

// Column names as people type them -> one key
const ALIASES = {
  name: ["name", "full_name", "customer_name", "partner_name", "contact_name"],
  email: ["email", "email_address", "customer_email", "partner_email", "recipient_email", "e_mail"],
  organization: ["organization", "organisation", "company", "company_name", "org", "org_name", "business"],
  gstin: ["gstin", "gst", "gst_number", "gst_no", "gstin_number"],
  state: ["state", "state_code", "gst_state"],
  role: ["role", "type", "partner_type"],
  distributor_email: ["distributor_email", "distributor", "parent_distributor", "under_distributor"],
  product: ["product", "product_code", "product_name", "software"],
  plan: ["plan", "plan_name", "license_type", "licence_type", "edition"],
  billing: ["billing", "billing_period", "period", "billing_cycle", "cycle", "duration"],
  // A length of the organization's choosing instead of the plan's period
  days: ["days", "duration_days", "validity_days", "trial_days", "number_of_days"],
  end_date: ["end_date", "until", "valid_until", "expiry", "expiry_date", "ends_on"],
  units: ["units", "quantity", "qty", "licenses", "licences", "count"],
};
const keyOf = (k) => String(k || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
export const normalizeRow = (raw = {}) => {
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [keyOf(k), v == null ? "" : String(v).trim()]));
  const out = {};
  for (const [key, names] of Object.entries(ALIASES)) {
    const hit = names.find((n) => flat[n] !== undefined && flat[n] !== "");
    out[key] = hit ? flat[hit] : "";
  }
  return out;
};

const callerId = (req) => req.user.userid;
const callerRole = (req) => req.user.role; // staff run as the organization (company)
const rowResult = (row, status, message, extra = {}) => ({ row, status, message, ...extra });

// Shared field checks for people
const checkPerson = (r, { needName = true } = {}) => {
  const problems = [];
  const email = normalizeEmail(r.email);
  if (!email) problems.push("email is missing");
  else if (!EMAIL.test(email)) problems.push(`"${r.email}" isn't an email address`);
  if (needName && (!r.name || r.name.length < 3)) problems.push("name needs at least 3 characters");
  if (r.name && r.name.length > 100) problems.push("name is longer than 100 characters");
  if (r.organization && (r.organization.length < 3 || r.organization.length > 100)) problems.push("organization must be 3 to 100 characters");
  const gstin = r.gstin ? r.gstin.toUpperCase().replace(/\s+/g, "") : "";
  if (gstin && !GSTIN.test(gstin)) problems.push(`GSTIN "${r.gstin}" isn't valid`);
  let stateCode = gstin ? gstin.slice(0, 2) : null;
  if (!stateCode && r.state) {
    stateCode = toStateCode(r.state);
    if (!stateCode) problems.push(`state "${r.state}" isn't a known state or GST state code`);
  }
  return { problems, email, gstin: gstin || null, stateCode };
};

const profileFields = (r, checked) => ({
  ...(r.organization ? { orgName: r.organization } : {}),
  ...(checked.gstin ? { gstin: checked.gstin } : {}),
  ...(checked.stateCode ? { stateCode: checked.stateCode } : {}),
});

const createPerson = async (req, { name, email, role, extra = {}, sendInvites }) => {
  const user = await createUserService({
    name,
    email,
    password: unusablePassword(),
    role,
    tenantId: req.user.tenantId,
    addedBy: req.user.staff?.id || callerId(req),
    ...extra,
  });
  const invite = sendInvites ? await issueInvite(user._id, { invitedBy: req.user.staff?.id || callerId(req), reason: "account", req }) : null;
  return { user, invite };
};

const duplicateCheck = () => {
  const seen = new Map();
  return (email, row) => {
    if (!email) return null;
    if (seen.has(email)) return `the same email is on row ${seen.get(email)}`;
    seen.set(email, row);
    return null;
  };
};

// ---------------------------------------------------------------- customers

export const importCustomers = async (req, rows, { dryRun, sendInvites }) => {
  const results = [];
  const dup = duplicateCheck();
  const role = callerRole(req);
  for (let i = 0; i < rows.length; i++) {
    const n = i + 2; // spreadsheet row number (row 1 holds the headings)
    const r = normalizeRow(rows[i]);
    const checked = checkPerson(r);
    const d = dup(checked.email, n);
    if (d) checked.problems.push(d);
    if (checked.problems.length) {
      results.push(rowResult(n, "error", checked.problems.join("; "), { email: checked.email }));
      continue;
    }
    try {
      const existing = await findCustomerByEmail(User, { email: checked.email });
      if (existing?.isDeleted) {
        results.push(rowResult(n, "error", "this customer is deactivated; reactivate them in User Management", { email: checked.email }));
        continue;
      }
      if (existing) {
        if (["distributor", "channel_partner"].includes(role)) await assertCustomerReachable({ _id: callerId(req), role }, existing._id);
        results.push(rowResult(n, "exists", "already a customer: nothing to change", { email: checked.email, userId: existing._id }));
        continue;
      }
      if (dryRun) {
        results.push(rowResult(n, "ready", sendInvites ? "will be added and sent an invitation" : "will be added", { email: checked.email }));
        continue;
      }
      const { user, invite } = await createPerson(req, { name: r.name, email: checked.email, role: "customer", extra: profileFields(r, checked), sendInvites });
      results.push(rowResult(n, "done", invite ? (invite.emailed ? "added, invitation emailed" : "added; the invitation email couldn't be sent (send it again from User Management)") : "added", { email: checked.email, userId: user._id }));
    } catch (err) {
      results.push(rowResult(n, "error", err.message, { email: checked.email }));
    }
  }
  return results;
};

// ---------------------------------------------------------------- partners

const ROLE_WORDS = { distributor: "distributor", channel_partner: "channel_partner", "channel partner": "channel_partner", cp: "channel_partner", partner: "channel_partner", reseller: "channel_partner" };

export const importPartners = async (req, rows, { dryRun, sendInvites }) => {
  if (callerRole(req) !== "company") throw new ApiError(403, "Only the organization can import partners");
  const results = [];
  const dup = duplicateCheck();
  const plannedDistributors = new Set(); // distributors added earlier in this same file
  for (let i = 0; i < rows.length; i++) {
    const n = i + 2;
    const r = normalizeRow(rows[i]);
    const checked = checkPerson(r);
    const d = dup(checked.email, n);
    if (d) checked.problems.push(d);
    const role = ROLE_WORDS[String(r.role || "").trim().toLowerCase().replace(/_/g, " ")] || ROLE_WORDS[String(r.role || "").trim().toLowerCase()];
    if (!role) checked.problems.push(`role must be "distributor" or "channel partner"${r.role ? ` (not "${r.role}")` : ""}`);
    const distEmail = normalizeEmail(r.distributor_email);
    if (distEmail && role === "distributor") checked.problems.push("a distributor doesn't sit under another distributor");
    if (distEmail && !EMAIL.test(distEmail)) checked.problems.push(`distributor "${r.distributor_email}" isn't an email address`);
    if (checked.problems.length) {
      results.push(rowResult(n, "error", checked.problems.join("; "), { email: checked.email }));
      continue;
    }
    try {
      const existing = await User.findOne({ email: checked.email, projectKey: "platform" }).select("role isDeleted").lean();
      if (existing) {
        const same = existing.role === role && !existing.isDeleted;
        results.push(rowResult(n, same ? "exists" : "error", same ? `already a ${role.replace("_", " ")}: nothing to change` : `this email already has a ${existing.role.replace("_", " ")} account${existing.isDeleted ? " (deactivated)" : ""}`, { email: checked.email }));
        if (same && role === "distributor") plannedDistributors.add(checked.email);
        continue;
      }
      let parentDistributor;
      if (role === "channel_partner" && distEmail) {
        const dist = await User.findOne({ email: distEmail, role: "distributor", isDeleted: { $ne: true } }).select("_id").lean();
        if (!dist && !(dryRun && plannedDistributors.has(distEmail))) {
          results.push(rowResult(n, "error", `no active distributor with the email ${distEmail} (add them first, or on an earlier row)`, { email: checked.email }));
          continue;
        }
        parentDistributor = dist?._id;
      }
      if (dryRun) {
        if (role === "distributor") plannedDistributors.add(checked.email);
        results.push(rowResult(n, "ready", `will be added as a ${role.replace("_", " ")}${distEmail ? ` under ${distEmail}` : ""}${sendInvites ? ", with an invitation" : ""}`, { email: checked.email }));
        continue;
      }
      const { user, invite } = await createPerson(req, {
        name: r.name,
        email: checked.email,
        role,
        extra: { ...profileFields(r, checked), ...(parentDistributor ? { parentDistributor } : {}) },
        sendInvites,
      });
      if (role === "distributor") plannedDistributors.add(checked.email);
      results.push(rowResult(n, "done", invite ? (invite.emailed ? "added, invitation emailed" : "added; the invitation email couldn't be sent") : "added", { email: checked.email, userId: user._id }));
    } catch (err) {
      results.push(rowResult(n, "error", err.message, { email: checked.email }));
    }
  }
  return results;
};

// ---------------------------------------------------------------- allocations

const ALLOWED_TARGETS = { company: ["distributor", "channel_partner", "customer"], distributor: ["channel_partner", "customer"], channel_partner: ["customer"] };

// Runs the dashboard's own allocation for one row, in its own transaction
const allocateOne = async (req, body) => {
  const session = await mongoose.startSession();
  const afterCommitTasks = [];
  let payload = null;
  let status = 200;
  let forwarded = null;
  const res = {
    locals: { afterCommit: afterCommitTasks },
    headersSent: false,
    status(code) { status = code; return this; },
    json(b) { payload = b; return this; },
    send(b) { payload = b; return this; },
    setHeader() {},
  };
  const subReq = Object.create(req);
  subReq.body = body;
  try {
    await session.withTransaction(async () => {
      payload = null;
      forwarded = null;
      afterCommitTasks.length = 0;
      await allocationHandler(subReq, res, (err) => { forwarded = err || null; }, session);
      if (forwarded) throw forwarded;
    });
  } finally {
    await session.endSession();
  }
  for (const task of afterCommitTasks) setImmediate(task);
  return { status, payload };
};

export const importAllocations = async (req, rows, { dryRun, sendInvites }) => {
  const role = callerRole(req);
  const targets = ALLOWED_TARGETS[role];
  if (!targets) throw new ApiError(403, "You can't allocate licenses");
  const results = [];
  const productCache = new Map();
  const poolLeft = new Map(); // pool id -> units left, as this file uses them up
  const givenInFile = new Set(); // customer email + product already given a license by an earlier row

  const findProduct = async (text) => {
    const key = text.trim().toLowerCase();
    if (!productCache.has(key)) {
      const esc = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      productCache.set(key, await Product.findOne({ $or: [{ productId: text.trim().toUpperCase() }, { name: new RegExp(`^${esc}$`, "i") }] }).select("name productId").lean());
    }
    return productCache.get(key);
  };

  for (let i = 0; i < rows.length; i++) {
    const n = i + 2;
    const r = normalizeRow(rows[i]);
    const problems = [];
    const email = normalizeEmail(r.email);
    if (!email) problems.push("email is missing");
    else if (!EMAIL.test(email)) problems.push(`"${r.email}" isn't an email address`);
    if (!r.product) problems.push("product is missing");
    if (!r.plan) problems.push("plan is missing");
    const billingPeriod = r.billing ? PERIODS[r.billing.trim().toLowerCase()] : "yearly";
    if (!billingPeriod) problems.push(`billing period "${r.billing}" must be monthly, quarterly, half-yearly or yearly`);
    const units = r.units ? Number(r.units) : 1;
    if (!Number.isInteger(units) || units < 1 || units > 100000) problems.push(`units "${r.units}" must be a whole number of 1 or more`);
    let custom = null;
    if (r.days || r.end_date) {
      if (!["company", "admin"].includes(role)) problems.push("only the organization can set days or an end date; partners give the plan's periods");
      else {
        try {
          custom = customDuration({ durationDays: r.days || undefined, endDate: r.days ? undefined : r.end_date });
        } catch (err) {
          problems.push(err.message);
        }
      }
    }
    if (problems.length) {
      results.push(rowResult(n, "error", problems.join("; "), { email }));
      continue;
    }
    try {
      const product = await findProduct(r.product);
      if (!product) {
        results.push(rowResult(n, "error", `no product "${r.product}" (use its name or its code from the Products page)`, { email }));
        continue;
      }
      const esc = r.plan.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const plan = await LicenseType.findOne({ productId: product._id, name: new RegExp(`^${esc}$`, "i") }).select("name").lean();
      if (!plan) {
        results.push(rowResult(n, "error", `${product.name} has no plan "${r.plan}"`, { email }));
        continue;
      }

      // The recipient: a partner account the caller may allocate to, else the customer
      let recipient = null;
      const partnerRoles = targets.filter((t) => t !== "customer");
      if (partnerRoles.length) {
        recipient = await User.findOne({ email, projectKey: "platform", role: { $in: partnerRoles }, isDeleted: { $ne: true } }).select("name email role").lean();
      }
      if (!recipient) {
        const customer = await findCustomerByEmail(User, { email });
        if (customer?.isDeleted) {
          results.push(rowResult(n, "error", "this customer is deactivated", { email }));
          continue;
        }
        recipient = customer ? { _id: customer._id, name: customer.name, email: customer.email, role: "customer" } : null;
      }
      let createCustomer = false;
      if (!recipient) {
        if (!r.name || r.name.length < 3) {
          results.push(rowResult(n, "error", "nobody with this email yet: add a name column to create them as a customer", { email }));
          continue;
        }
        createCustomer = true;
      } else if (recipient.role === "customer" && ["distributor", "channel_partner"].includes(role)) {
        await assertCustomerReachable({ _id: callerId(req), role }, recipient._id);
      }
      const recipientRole = recipient?.role || "customer";
      if (recipientRole === "customer" && units !== 1) {
        results.push(rowResult(n, "error", "a customer gets exactly 1 unit", { email }));
        continue;
      }
      // One active license per customer per product: refused while one is active (any plan)
      if (recipientRole === "customer") {
        const fileKey = `${email}|${product._id}`;
        if (givenInFile.has(fileKey)) {
          results.push(rowResult(n, "error", `an earlier row already gives this customer a ${product.name} license`, { email }));
          continue;
        }
        const active = recipient ? await findActiveLicense({ customerId: recipient._id, productId: product._id }).lean() : null;
        if (active) {
          results.push(rowResult(n, "error", alreadyActiveMessage(active.licenseTypeId?.name), { email }));
          continue;
        }
        givenInFile.add(fileKey);
      }

      // The caller's own pool for this plan with the most units left (after this file's earlier rows)
      const pools = await License.find({
        ownerUserId: callerId(req),
        licenseTypeId: plan._id,
        status: { $nin: ["revoked", "suspended", "expired", "upgraded", "renewed"] },
      })
        .select("remainingUnits")
        .lean();
      const ranked = pools
        .map((p) => ({ id: String(p._id), left: poolLeft.has(String(p._id)) ? poolLeft.get(String(p._id)) : p.remainingUnits }))
        .filter((p) => p.left >= units)
        .sort((a, b) => b.left - a.left);
      if (!ranked.length) {
        const total = pools.reduce((s, p) => s + (poolLeft.has(String(p._id)) ? poolLeft.get(String(p._id)) : p.remainingUnits), 0);
        results.push(rowResult(n, "error", pools.length ? `not enough ${product.name} ${plan.name} stock left (${total} unit${total === 1 ? "" : "s"})` : `you have no ${product.name} ${plan.name} pool`, { email }));
        continue;
      }
      const pool = ranked[0];
      poolLeft.set(pool.id, pool.left - units);
      const length = custom ? (custom.endDate ? `until ${r.end_date}` : `${custom.days} days`) : billingPeriod;
      const what = `${units > 1 ? `${units} × ` : ""}${product.name} ${plan.name} (${length})`;

      if (dryRun) {
        results.push(rowResult(n, "ready", `${createCustomer ? "new customer, " : ""}will get ${what}`, { email }));
        continue;
      }

      let recipientId = recipient?._id;
      if (createCustomer) {
        const { user } = await createPerson(req, { name: r.name, email, role: "customer", sendInvites });
        recipientId = user._id;
      }
      const { status, payload } = await allocateOne(req, {
        licenseId: pool.id,
        newOwnerId: String(recipientId),
        units,
        billingPeriod,
        ...(custom ? (custom.endDate ? { endDate: r.end_date } : { durationDays: custom.days }) : {}),
      });
      if (status >= 400) throw new ApiError(status, payload?.message || "Allocation failed");
      results.push(rowResult(n, "done", `${createCustomer ? "customer added, " : ""}${what} allocated`, { email }));
    } catch (err) {
      results.push(rowResult(n, "error", err.message, { email }));
    }
  }
  return results;
};

export const summarize = (results) => ({
  total: results.length,
  ready: results.filter((r) => r.status === "ready").length,
  done: results.filter((r) => r.status === "done").length,
  exists: results.filter((r) => r.status === "exists").length,
  errors: results.filter((r) => r.status === "error").length,
});
