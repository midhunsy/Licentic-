/**
 * Help desk: tickets, their conversation, images, stages and the customer's rating.
 * See models/customerSupport.model.js and models/supportMessage.model.js.
 *
 * Who sees what:
 *   the organization (and staff with the Support module): every ticket, internal notes included
 *   a signed-in customer: their own tickets (by account, or by email in the organization)
 *   anyone with a ticket's private link (emailed to them): that ticket, without internal notes
 *   a product's backend (API v1 key): its organization's tickets (its product's, for a product key)
 */
import crypto from "crypto";
import mongoose from "mongoose";
import CustomerSupport, { TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES } from "../models/customerSupport.model.js";
import { SupportMessage, SupportAttachment } from "../models/supportMessage.model.js";
import Counter from "../models/counter.model.js";
import User from "../models/user.model.js";
import Product from "../models/product.model.js";
import ApiError from "../utils/ApiError.js";
import logger from "../config/logger.config.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { findCustomerByEmail, normalizeEmail } from "../utils/projectScope.js";
import { sniffImageType } from "./feedbackImages.service.js";
import { recordAudit } from "./audit.service.js";
import { sendSupportEmail } from "./email/support.emails.js";

export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OPEN_STAGES = ["OPEN", "IN_PROGRESS", "WAITING_ON_CUSTOMER"];

export const STATUS_LABEL = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  WAITING_ON_CUSTOMER: "Waiting for your reply",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

const dashboardBase = () => String(process.env.FRONTEND_URL || process.env.CLIENT_URL || "").replace(/\/+$/, "");
/** The customer's private link to follow and answer a ticket. */
export const ticketLink = (token) => (token ? `${dashboardBase()}/support/t/${token}` : null);
const newToken = () => crypto.randomBytes(24).toString("base64url");

const text = (v, max) => {
  if (v === undefined || v === null) return "";
  return String(v).replace(/\r\n/g, "\n").trim().slice(0, max);
};

// ---------------------------------------------------------------- images

/**
 * Images sent with a message: up to 5, each a data URL ("data:image/png;base64,...") or
 * { name, data }. Only PNG, JPEG, GIF, WebP, BMP and AVIF, recognized by their bytes, up to 3 MB.
 */
export const parseImages = (input, { maxBytes = MAX_IMAGE_BYTES } = {}) => {
  if (input === undefined || input === null || input === "") return [];
  const list = Array.isArray(input) ? input : [input];
  if (list.length > MAX_IMAGES) throw new ApiError(400, `Up to ${MAX_IMAGES} images per message`);
  return list.map((item, i) => {
    const raw = typeof item === "string" ? item : item?.data;
    const name = text(typeof item === "object" ? item?.name : "", 150) || `image-${i + 1}`;
    const m = String(raw || "").match(/^data:[\w/+.-]*;base64,(.+)$/s) || String(raw || "").match(/^([A-Za-z0-9+/=\s]+)$/);
    if (!m) throw new ApiError(400, "Images must be sent as base64 data (data:image/png;base64,...)");
    const buffer = Buffer.from(m[1].replace(/\s+/g, ""), "base64");
    if (!buffer.length) throw new ApiError(400, "An image is empty");
    if (buffer.length > maxBytes) throw new ApiError(413, `"${name}" is larger than ${Math.round(maxBytes / 1048576)} MB`);
    const contentType = sniffImageType(buffer);
    if (!contentType) throw new ApiError(415, `"${name}" isn't a PNG, JPEG, GIF, WebP, BMP or AVIF image`);
    return { name, contentType, buffer };
  });
};

// ---------------------------------------------------------------- presenting

const presentAttachment = (a) => ({ id: a.id, name: a.name, contentType: a.contentType, size: a.size });

export const presentMessage = (m, { forCustomer = false } = {}) => ({
  id: m._id,
  from: m.authorType,
  // Customers see the organization's replies as "Support", never an agent's account details
  name: m.authorType === "agent" && forCustomer ? m.authorName || "Support" : m.authorName,
  body: m.body,
  internal: forCustomer ? undefined : !!m.internal,
  attachments: (m.attachments || []).map(presentAttachment),
  at: m.createdAt,
});

export const presentTicket = (t, { forCustomer = false, product = null, assignee = null } = {}) => ({
  id: t._id,
  number: t.number,
  reference: t.number ? `#${t.number}` : String(t._id).slice(-6).toUpperCase(),
  subject: t.subject,
  category: t.inquiryType,
  status: t.status,
  statusLabel: STATUS_LABEL[t.status] || t.status,
  priority: t.priority || "normal",
  channel: t.channel || "website",
  product: product ? { id: product._id, name: product.name } : t.productId?.name ? { id: t.productId._id, name: t.productId.name } : t.source && t.source !== "OTHER" ? { id: null, name: t.source } : null,
  customer: { name: t.fullName, email: t.email, phone: forCustomer ? undefined : t.phoneNumber || null, company: t.companyName || null, id: forCustomer ? undefined : t.customerId || null },
  assignedTo: forCustomer ? undefined : assignee ? { id: assignee._id, name: assignee.name } : t.assignedTo?.name ? { id: t.assignedTo._id, name: t.assignedTo.name } : null,
  externalId: forCustomer ? undefined : t.externalId || null,
  messageCount: t.messageCount || 0,
  rating: t.rating?.score ? { score: t.rating.score, comment: t.rating.comment || null, at: t.rating.at } : null,
  canRate: ["RESOLVED", "CLOSED"].includes(t.status),
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
  lastMessageAt: t.lastMessageAt || t.createdAt,
  lastCustomerMessageAt: t.lastCustomerMessageAt || null,
  firstResponseAt: forCustomer ? undefined : t.firstResponseAt || null,
  resolvedAt: t.resolvedAt || null,
  closedAt: t.closedAt || null,
});

/** The conversation; tickets from before the help desk show their original message first. */
export const conversationOf = async (ticket, { forCustomer = false } = {}) => {
  const messages = await withoutTenantScope(() => SupportMessage.find({ ticketId: ticket._id, ...(forCustomer ? { internal: { $ne: true } } : {}) }).sort({ createdAt: 1 }).lean());
  if (!messages.length && ticket.message) {
    return [{ id: `${ticket._id}-first`, from: "customer", name: ticket.fullName, body: ticket.message, attachments: [], at: ticket.createdAt }];
  }
  return messages.map((m) => presentMessage(m, { forCustomer }));
};

// ---------------------------------------------------------------- creating

const nextNumber = async (tenantId) => {
  const c = await Counter.findOneAndUpdate({ _id: `support:${tenantId}` }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return 1000 + c.seq;
};

const saveAttachments = async ({ tenantId, ticketId, images }) => {
  if (!images.length) return [];
  const docs = await withoutTenantScope(() =>
    SupportAttachment.insertMany(images.map((img) => ({ tenantId, ticketId, name: img.name, contentType: img.contentType, size: img.buffer.length, data: img.buffer })))
  );
  return docs.map((d) => ({ id: d._id, name: d.name, contentType: d.contentType, size: d.size }));
};

const orgRecipients = async (ticket) => {
  if (ticket.assignedTo) {
    const a = await withoutTenantScope(() => User.findById(ticket.assignedTo).select("email isDeleted").lean());
    if (a?.email && !a.isDeleted) return [a.email];
  }
  const owners = await withoutTenantScope(() => User.find({ tenantId: ticket.tenantId, role: "company", isDeleted: { $ne: true } }).select("email").lean());
  return owners.map((o) => o.email).filter(Boolean);
};

// Emails never hold up or fail the request that triggered them
const notify = (kind, ticket, extra = {}) => {
  setImmediate(async () => {
    try {
      const full = await withoutTenantScope(() => CustomerSupport.findById(ticket._id).select("+accessToken").populate("productId", "name").lean());
      if (!full) return;
      const base = { kind, ticket: full, reference: full.number ? `#${full.number}` : "", link: ticketLink(full.accessToken), statusLabel: STATUS_LABEL[full.status], ...extra };
      if (["created", "agent_reply", "resolved"].includes(kind)) {
        await sendSupportEmail({ ...base, to: full.email, audience: "customer" });
      }
      if (["created", "customer_reply", "rated"].includes(kind)) {
        const to = await orgRecipients(full);
        if (to.length) await sendSupportEmail({ ...base, to: to.join(","), audience: "organization", deskLink: `${dashboardBase()}/customer-support?ticket=${full._id}` });
      }
    } catch (err) {
      logger.warn("Support email not sent", { ticketId: String(ticket._id), kind, error: err.message });
    }
  });
};

/**
 * Opens a ticket. `customer` (a signed-in customer's account) or the email links it to their
 * account in the organization. Returns { ticket, token, duplicate }.
 */
export const createTicket = async ({
  tenantId,
  product = null,
  name,
  email,
  phone,
  company,
  subject,
  message,
  category,
  priority,
  channel = "website",
  source,
  images,
  externalId,
  licenseId = null,
  customer = null,
  createdBy = null,
  req = null,
}) => {
  const cleanEmail = normalizeEmail(customer?.email || email || "");
  if (!EMAIL.test(cleanEmail)) throw new ApiError(400, "A valid email is required");
  const cleanName = text(customer?.name || name, 120);
  if (cleanName.length < 2) throw new ApiError(400, "Please give your name");
  const cleanSubject = text(subject, 200);
  if (cleanSubject.length < 3) throw new ApiError(400, "Please add a short subject (3 characters or more)");
  const body = text(message, 10000);
  const files = parseImages(images);
  if (body.length < 2 && !files.length) throw new ApiError(400, "Please describe the problem or attach a screenshot");
  const ext = externalId === undefined || externalId === null || externalId === "" ? null : text(externalId, 100);

  if (ext) {
    const seen = await withoutTenantScope(() => CustomerSupport.findOne({ tenantId, productId: product?._id || null, externalId: ext }).select("+accessToken").lean());
    if (seen) return { ticket: seen, token: seen.accessToken, duplicate: true };
  }

  const linked = customer?._id ? customer : await withoutTenantScope(() => findCustomerByEmail(User, { email: cleanEmail, tenantId }).select("_id name email").lean());
  const token = newToken();
  const now = new Date();
  let ticket;
  try {
    ticket = await withoutTenantScope(async () =>
      CustomerSupport.create({
        tenantId,
        number: await nextNumber(tenantId),
        fullName: cleanName,
        email: cleanEmail,
        phoneNumber: text(phone, 30) || undefined,
        companyName: text(company, 150) || undefined,
        inquiryType: TICKET_CATEGORIES.includes(category) ? category : "TECHNICAL_SUPPORT",
        subject: cleanSubject,
        message: body || "(screenshot attached)",
        source: source || "OTHER",
        productId: product?._id || null,
        licenseId: licenseId && mongoose.isValidObjectId(licenseId) ? licenseId : null,
        customerId: linked?._id || null,
        channel,
        externalId: ext,
        priority: TICKET_PRIORITIES.includes(priority) ? priority : "normal",
        accessToken: token,
        messageCount: 1,
        lastMessageAt: now,
        lastCustomerMessageAt: createdBy ? null : now,
      })
    );
  } catch (err) {
    if (err?.code === 11000 && ext) {
      const seen = await withoutTenantScope(() => CustomerSupport.findOne({ tenantId, productId: product?._id || null, externalId: ext }).select("+accessToken").lean());
      if (seen) return { ticket: seen, token: seen.accessToken, duplicate: true };
    }
    throw err;
  }

  const attachments = await saveAttachments({ tenantId, ticketId: ticket._id, images: files });
  const first = await withoutTenantScope(() =>
    SupportMessage.create({
      tenantId,
      ticketId: ticket._id,
      authorType: createdBy ? "agent" : "customer",
      authorId: createdBy?._id || linked?._id || null,
      authorName: createdBy ? createdBy.name : cleanName,
      body,
      attachments,
    })
  );
  if (attachments.length) await withoutTenantScope(() => SupportAttachment.updateMany({ _id: { $in: attachments.map((a) => a.id) } }, { $set: { messageId: first._id } }));

  await recordAudit({
    action: "support.ticket_create",
    entityType: "support_ticket",
    entityId: ticket._id,
    entityLabel: `#${ticket.number} ${cleanSubject}`.slice(0, 120),
    tenantId,
    meta: { channel, product: product?.name || null, images: attachments.length },
    subjectUserIds: linked?._id ? [linked._id] : [],
    req,
  }).catch(() => {});
  notify("created", ticket);
  return { ticket: ticket.toObject(), token, duplicate: false };
};

// ---------------------------------------------------------------- the conversation

/**
 * Adds a message. author: { type: "customer" | "agent", id?, name }. A customer's reply reopens a
 * ticket that was waiting for them or resolved; a closed one takes no more replies (they raise a
 * new one). An agent's reply moves the ticket to "Waiting for your reply" unless a stage is given.
 */
export const addMessage = async ({ ticket, author, body, internal = false, images, status, req = null }) => {
  const isAgent = author.type === "agent";
  const clean = text(body, 10000);
  const files = parseImages(images);
  if (clean.length < 1 && !files.length) throw new ApiError(400, "Write a message or attach an image");
  if (!isAgent && ticket.status === "CLOSED") throw new ApiError(409, "This request is closed. Please raise a new one if you still need help.");
  if (status !== undefined && status !== null && status !== "" && !TICKET_STATUSES.includes(status)) throw new ApiError(400, `status must be one of: ${TICKET_STATUSES.join(", ")}`);
  const asNote = isAgent && internal === true;

  const attachments = await saveAttachments({ tenantId: ticket.tenantId, ticketId: ticket._id, images: files });
  const msg = await withoutTenantScope(() =>
    SupportMessage.create({ tenantId: ticket.tenantId, ticketId: ticket._id, authorType: author.type, authorId: author.id || null, authorName: author.name || null, body: clean, internal: asNote, attachments })
  );
  if (attachments.length) await withoutTenantScope(() => SupportAttachment.updateMany({ _id: { $in: attachments.map((a) => a.id) } }, { $set: { messageId: msg._id } }));

  const now = new Date();
  const set = { lastMessageAt: now };
  if (isAgent && !asNote) {
    set.lastAgentMessageAt = now;
    if (!ticket.firstResponseAt) set.firstResponseAt = now;
  }
  if (!isAgent) set.lastCustomerMessageAt = now;

  let nextStatus = ticket.status;
  if (isAgent && status) nextStatus = status;
  else if (isAgent && !asNote && OPEN_STAGES.includes(ticket.status)) nextStatus = "WAITING_ON_CUSTOMER";
  else if (!isAgent && ["WAITING_ON_CUSTOMER", "RESOLVED"].includes(ticket.status)) nextStatus = "OPEN";
  Object.assign(set, stageStamps(ticket, nextStatus, now));

  const updated = await withoutTenantScope(() =>
    CustomerSupport.findOneAndUpdate({ _id: ticket._id }, { $set: set, $inc: { messageCount: 1 } }, { new: true }).lean()
  );
  if (!asNote) {
    if (isAgent) notify(nextStatus === "RESOLVED" ? "resolved" : "agent_reply", updated, { messageBody: clean, imageCount: attachments.length });
    else notify("customer_reply", updated, { messageBody: clean, imageCount: attachments.length, reopened: nextStatus !== ticket.status });
  }
  await recordAudit({
    action: asNote ? "support.note" : isAgent ? "support.reply" : "support.customer_reply",
    entityType: "support_ticket",
    entityId: ticket._id,
    entityLabel: `#${ticket.number || ""} ${ticket.subject}`.slice(0, 120),
    tenantId: ticket.tenantId,
    meta: { status: nextStatus, images: attachments.length },
    req,
  }).catch(() => {});
  return { ticket: updated, message: msg.toObject() };
};

// Times a stage was reached (cleared when the ticket moves back)
const stageStamps = (ticket, next, now = new Date()) => {
  if (next === ticket.status) return {};
  const set = { status: next };
  if (next === "RESOLVED") set.resolvedAt = now;
  if (next === "CLOSED") {
    set.closedAt = now;
    if (!ticket.resolvedAt) set.resolvedAt = now;
  }
  if (OPEN_STAGES.includes(next)) {
    set.resolvedAt = null;
    set.closedAt = null;
  }
  return set;
};

/** The organization changes stage, priority or who handles it. */
export const updateTicket = async ({ ticket, status, priority, assignedTo, req }) => {
  const set = {};
  if (status !== undefined) {
    if (!TICKET_STATUSES.includes(status)) throw new ApiError(400, `status must be one of: ${TICKET_STATUSES.join(", ")}`);
    Object.assign(set, stageStamps(ticket, status));
  }
  if (priority !== undefined) {
    if (!TICKET_PRIORITIES.includes(priority)) throw new ApiError(400, `priority must be one of: ${TICKET_PRIORITIES.join(", ")}`);
    set.priority = priority;
  }
  if (assignedTo !== undefined) {
    if (assignedTo === null || assignedTo === "") set.assignedTo = null;
    else {
      if (!mongoose.isValidObjectId(assignedTo)) throw new ApiError(400, "Choose someone from your organization");
      const agent = await withoutTenantScope(() =>
        User.findOne({ _id: assignedTo, tenantId: ticket.tenantId, role: { $in: ["company", "staff"] }, isDeleted: { $ne: true } }).select("_id role permissions").lean()
      );
      if (!agent || (agent.role === "staff" && !(agent.permissions || []).includes("support"))) throw new ApiError(400, "Choose someone in your organization who handles support");
      set.assignedTo = agent._id;
    }
  }
  if (!Object.keys(set).length) throw new ApiError(400, "Nothing to change");
  const updated = await withoutTenantScope(() => CustomerSupport.findOneAndUpdate({ _id: ticket._id }, { $set: set }, { new: true }).lean());
  if (set.status === "RESOLVED") notify("resolved", updated);
  await recordAudit({
    action: "support.ticket_update",
    entityType: "support_ticket",
    entityId: ticket._id,
    entityLabel: `#${ticket.number || ""} ${ticket.subject}`.slice(0, 120),
    tenantId: ticket.tenantId,
    before: { status: ticket.status, priority: ticket.priority, assignedTo: ticket.assignedTo || null },
    after: { status: updated.status, priority: updated.priority, assignedTo: updated.assignedTo || null },
    req,
  }).catch(() => {});
  return updated;
};

/** The customer rates the help they got (once it's resolved); they may change it later. */
export const rateTicket = async ({ ticket, score, comment, req }) => {
  const n = Number(score);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw new ApiError(400, "Rate it from 1 to 5 stars");
  if (!["RESOLVED", "CLOSED"].includes(ticket.status)) throw new ApiError(409, "You can rate the help once the request is resolved");
  const updated = await withoutTenantScope(() =>
    CustomerSupport.findOneAndUpdate({ _id: ticket._id }, { $set: { rating: { score: n, comment: text(comment, 2000) || null, at: new Date() } } }, { new: true }).lean()
  );
  notify("rated", updated);
  await recordAudit({ action: "support.rated", entityType: "support_ticket", entityId: ticket._id, tenantId: ticket.tenantId, meta: { score: n }, req }).catch(() => {});
  return updated;
};

// ---------------------------------------------------------------- finding tickets

/** A product by its code or id, with its organization (for public forms and the widget). */
export const productByCode = (code) => {
  const raw = String(code || "").trim();
  if (!raw || raw.length > 60) return null;
  const or = [{ productId: raw.toUpperCase() }];
  if (mongoose.isValidObjectId(raw)) or.push({ _id: raw });
  return withoutTenantScope(() => Product.findOne({ $or: or }).select("name productId tenantId").lean());
};

export const ticketByToken = async (token) => {
  const t = String(token || "");
  if (t.length < 20 || t.length > 64 || !/^[\w-]+$/.test(t)) return null;
  return withoutTenantScope(() => CustomerSupport.findOne({ accessToken: t }).populate("productId", "name").lean());
};

/** A ticket an authenticated caller may open; null when it's not theirs. */
export const ticketForUser = async (user, id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const ticket = await CustomerSupport.findById(id).populate("productId", "name").populate("assignedTo", "name").lean();
  if (!ticket) return null;
  if (isAgent(user)) return ticket;
  if (user.role === "customer") {
    const me = await User.findById(user.userid).select("email").lean();
    const mine = String(ticket.customerId || "") === String(user.userid) || (me?.email && ticket.email === me.email);
    return mine ? ticket : null;
  }
  return null;
};

/** The organization and its staff (staff reach here only with the Support module). */
export const isAgent = (user) => ["company", "admin"].includes(user?.role);

export const myTicketsFilter = async (user) => {
  const me = await User.findById(user.userid).select("email").lean();
  return { $or: [{ customerId: new mongoose.Types.ObjectId(String(user.userid)) }, ...(me?.email ? [{ email: me.email }] : [])] };
};
