/**
 * Help desk endpoints (see services/support.service.js).
 *
 * Signed in (/api/support) — the organization and staff with Support see every ticket; a customer
 * sees their own:
 *   GET   /tickets                  ?status&priority&productId&assigned=me|none&q&page
 *   GET   /summary                  counts per stage, average rating
 *   GET   /count                    open tickets (sidebar badge)
 *   POST  /tickets                  a customer raises one; the organization raises one for a customer
 *   GET   /tickets/:id              the ticket and its conversation
 *   POST  /tickets/:id/messages     { message, images?, internal? (organization), status? (organization) }
 *   PATCH /tickets/:id              organization: { status?, priority?, assignedTo? }
 *   POST  /tickets/:id/feedback     customer: { rating 1-5, comment? }
 *   GET   /attachments/:id          an attached image
 *   GET   /agents                   who tickets can be assigned to
 *
 * Private link (no account; emailed to the customer):  /api/public/support/t/:token
 *   GET  /            POST /messages            POST /feedback            GET /attachments/:id
 * Website form / widget:   POST /api/public/support/:code   (the product's code)
 * Products' backends (API key):   /api/v1/support/tickets ... (v1 routes)
 */
import mongoose from "mongoose";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import CustomerSupport, { TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES } from "../models/customerSupport.model.js";
import { SupportAttachment } from "../models/supportMessage.model.js";
import User from "../models/user.model.js";
import Product from "../models/product.model.js";
import License from "../models/license.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import {
  STATUS_LABEL,
  addMessage,
  conversationOf,
  createTicket,
  isAgent,
  myTicketsFilter,
  presentTicket,
  productByCode,
  rateTicket,
  ticketByToken,
  ticketForUser,
  ticketLink,
  updateTicket,
} from "../services/support.service.js";

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);

const sendImage = (res, doc) => {
  // Read with .lean(), stored bytes come back as a BSON Binary: send the bytes themselves
  const bytes = Buffer.isBuffer(doc.data) ? doc.data : Buffer.from(doc.data?.buffer ?? doc.data ?? []);
  res.setHeader("Content-Type", doc.contentType);
  res.setHeader("Content-Length", bytes.length);
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'");
  res.setHeader("Content-Disposition", `inline; filename="${String(doc.name || "image").replace(/[^\w.-]+/g, "_")}"`);
  res.status(200).end(bytes);
};

const fullTicket = async (ticket, { forCustomer }) => ({
  ticket: presentTicket(ticket, { forCustomer }),
  messages: await conversationOf(ticket, { forCustomer }),
});

// ---------------------------------------------------------------- signed in

const listFilter = async (req) => {
  const q = req.query;
  const filter = isAgent(req.user) ? {} : await myTicketsFilter(req.user);
  if (q.status === "open") filter.status = { $in: ["OPEN", "IN_PROGRESS", "WAITING_ON_CUSTOMER"] };
  else if (TICKET_STATUSES.includes(q.status)) filter.status = q.status;
  if (TICKET_PRIORITIES.includes(q.priority)) filter.priority = q.priority;
  if (oid(q.productId)) filter.productId = oid(q.productId);
  if (isAgent(req.user)) {
    if (q.assigned === "me") filter.assignedTo = oid(req.user.staff?.id || req.user.userid);
    else if (q.assigned === "none") filter.assignedTo = null;
  }
  const text = String(q.q || "").trim().slice(0, 100);
  if (text) {
    const re = new RegExp(escapeRegex(text.replace(/^#/, "")), "i");
    const or = [{ subject: re }, { fullName: re }, { email: re }, { companyName: re }];
    if (/^#?\d{3,9}$/.test(text)) or.push({ number: Number(text.replace("#", "")) });
    filter.$and = [...(filter.$and || []), { $or: or }];
  }
  return filter;
};

export const listTickets = catchAsync(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const filter = await listFilter(req);
  const [total, rows] = await Promise.all([
    CustomerSupport.countDocuments(filter),
    CustomerSupport.find(filter)
      .sort({ lastMessageAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("productId", "name")
      .populate("assignedTo", "name")
      .lean(),
  ]);
  const forCustomer = !isAgent(req.user);
  sendResponse(res, 200, "Support tickets", {
    tickets: rows.map((t) => presentTicket(t, { forCustomer })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

export const supportSummary = catchAsync(async (req, res) => {
  const base = isAgent(req.user) ? {} : await myTicketsFilter(req.user);
  const [byStatus, rated, unassigned] = await Promise.all([
    CustomerSupport.aggregate([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    CustomerSupport.aggregate([{ $match: { ...base, "rating.score": { $gte: 1 } } }, { $group: { _id: null, avg: { $avg: "$rating.score" }, n: { $sum: 1 } } }]),
    isAgent(req.user) ? CustomerSupport.countDocuments({ status: { $in: ["OPEN", "IN_PROGRESS", "WAITING_ON_CUSTOMER"] }, assignedTo: null }) : 0,
  ]);
  const counts = Object.fromEntries(TICKET_STATUSES.map((s) => [s, byStatus.find((b) => b._id === s)?.n || 0]));
  sendResponse(res, 200, "Support summary", {
    counts,
    open: counts.OPEN + counts.IN_PROGRESS + counts.WAITING_ON_CUSTOMER,
    total: Object.values(counts).reduce((a, b) => a + b, 0),
    unassigned,
    rating: rated[0] ? { average: Math.round(rated[0].avg * 10) / 10, count: rated[0].n } : null,
  });
});

export const openTicketCount = catchAsync(async (req, res) => {
  // Waiting on the organization: new and in progress (not those waiting for the customer)
  const count = await CustomerSupport.countDocuments({ status: { $in: ["OPEN", "IN_PROGRESS"] } });
  sendResponse(res, 200, "Open tickets", { count });
});

export const newTicket = catchAsync(async (req, res) => {
  const b = req.body || {};
  let product = null;
  if (b.productId) {
    product = oid(b.productId) && (await Product.findById(b.productId).select("name productId tenantId").lean());
    if (!product) throw new ApiError(400, "Unknown product");
  }
  const tenantId = req.user.tenantId;
  let customer = null;
  let createdBy = null;
  if (req.user.role === "customer") {
    customer = await User.findById(req.user.userid).select("name email").lean();
  } else if (isAgent(req.user)) {
    // Raised by the organization for a customer (a phone call, an email)
    createdBy = { _id: req.user.staff?.id || req.user.userid, name: (await User.findById(req.user.staff?.id || req.user.userid).select("name").lean())?.name || "Support" };
  } else {
    throw new ApiError(403, "Partners raise support requests with the organization directly");
  }
  const { ticket } = await createTicket({
    tenantId,
    product,
    customer,
    createdBy,
    name: b.name,
    email: b.email,
    phone: b.phone,
    company: b.company,
    subject: b.subject,
    message: b.message,
    category: b.category,
    priority: isAgent(req.user) ? b.priority : undefined,
    images: b.images,
    licenseId: b.licenseId,
    channel: createdBy ? "dashboard" : "portal",
    req,
  });
  const fresh = await CustomerSupport.findById(ticket._id).populate("productId", "name").populate("assignedTo", "name").lean();
  sendResponse(res, 201, `Request ${fresh.number ? `#${fresh.number}` : ""} created`.trim(), await fullTicket(fresh, { forCustomer: !isAgent(req.user) }));
});

const loadMine = async (req) => {
  const ticket = await ticketForUser(req.user, req.params.id);
  if (!ticket) throw new ApiError(404, "Support ticket not found");
  return ticket;
};

export const getTicket = catchAsync(async (req, res) => {
  const ticket = await loadMine(req);
  const forCustomer = !isAgent(req.user);
  const out = await fullTicket(ticket, { forCustomer });
  if (!forCustomer) {
    // What the organization knows about this customer: their account and licenses
    const customerId = ticket.customerId;
    out.customerLicenses = customerId
      ? (await License.find({ ownerUserId: customerId }).select("productId licenseTypeId status endDate licenseKey").populate("productId", "name").populate("licenseTypeId", "name").sort({ endDate: -1 }).limit(10).lean()).map((l) => ({
          id: l._id,
          product: l.productId?.name,
          plan: l.licenseTypeId?.name,
          status: l.status,
          endDate: l.endDate,
          licenseKey: l.licenseKey,
        }))
      : [];
    out.otherTickets = await CustomerSupport.countDocuments({ email: ticket.email, _id: { $ne: ticket._id } });
  }
  sendResponse(res, 200, "Support ticket", out);
});

const authorFor = async (req) => {
  const id = req.user.staff?.id || req.user.userid;
  const me = await User.findById(id).select("name").lean();
  return { type: isAgent(req.user) ? "agent" : "customer", id, name: me?.name || (isAgent(req.user) ? "Support" : "Customer") };
};

export const postMessage = catchAsync(async (req, res) => {
  const ticket = await loadMine(req);
  const agent = isAgent(req.user);
  const { ticket: updated } = await addMessage({
    ticket,
    author: await authorFor(req),
    body: req.body?.message ?? req.body?.body,
    images: req.body?.images,
    internal: agent && req.body?.internal === true,
    status: agent ? req.body?.status : undefined,
    req,
  });
  const fresh = await CustomerSupport.findById(updated._id).populate("productId", "name").populate("assignedTo", "name").lean();
  sendResponse(res, 201, agent && req.body?.internal ? "Note added" : "Message sent", await fullTicket(fresh, { forCustomer: !agent }));
});

export const patchTicket = catchAsync(async (req, res) => {
  if (!isAgent(req.user)) throw new ApiError(403, "Only the support team changes a request's stage");
  const ticket = await loadMine(req);
  await updateTicket({ ticket, status: req.body?.status, priority: req.body?.priority, assignedTo: req.body?.assignedTo, req });
  const fresh = await CustomerSupport.findById(ticket._id).populate("productId", "name").populate("assignedTo", "name").lean();
  sendResponse(res, 200, "Ticket updated", await fullTicket(fresh, { forCustomer: false }));
});

export const rateMine = catchAsync(async (req, res) => {
  if (isAgent(req.user)) throw new ApiError(403, "The customer rates the help they got");
  const ticket = await loadMine(req);
  const updated = await rateTicket({ ticket, score: req.body?.rating ?? req.body?.score, comment: req.body?.comment, req });
  sendResponse(res, 200, "Thanks for your feedback", { ticket: presentTicket(updated, { forCustomer: true }) });
});

export const getAttachment = catchAsync(async (req, res) => {
  if (!oid(req.params.id)) throw new ApiError(404, "Image not found");
  const doc = await SupportAttachment.findById(req.params.id).select("+data").lean();
  if (!doc) throw new ApiError(404, "Image not found");
  const ticket = await ticketForUser(req.user, doc.ticketId);
  if (!ticket) throw new ApiError(404, "Image not found");
  sendImage(res, doc);
});

export const listAgents = catchAsync(async (req, res) => {
  if (!isAgent(req.user)) throw new ApiError(403, "Not available");
  const people = await User.find({ role: { $in: ["company", "staff"] }, isDeleted: { $ne: true } }).select("name email role permissions").lean();
  sendResponse(res, 200, "Support agents", {
    agents: people.filter((p) => p.role === "company" || (p.permissions || []).includes("support")).map((p) => ({ id: p._id, name: p.name, email: p.email, role: p.role })),
  });
});

// ---------------------------------------------------------------- private link (no account)

const byToken = async (req) => {
  const ticket = await ticketByToken(req.params.token);
  if (!ticket) throw new ApiError(404, "This link isn't valid. Use the link in your latest email about the request.");
  return ticket;
};

export const publicTicket = catchAsync(async (req, res) => {
  const ticket = await byToken(req);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, 200, "Support ticket", await fullTicket(ticket, { forCustomer: true }));
});

export const publicReply = catchAsync(async (req, res) => {
  const ticket = await byToken(req);
  await addMessage({ ticket, author: { type: "customer", id: ticket.customerId || null, name: ticket.fullName }, body: req.body?.message ?? req.body?.body, images: req.body?.images, req });
  const fresh = await ticketByToken(req.params.token);
  sendResponse(res, 201, "Message sent", await fullTicket(fresh, { forCustomer: true }));
});

export const publicRate = catchAsync(async (req, res) => {
  const ticket = await byToken(req);
  const updated = await rateTicket({ ticket, score: req.body?.rating ?? req.body?.score, comment: req.body?.comment, req });
  sendResponse(res, 200, "Thanks for your feedback", { ticket: presentTicket(updated, { forCustomer: true }) });
});

export const publicAttachment = catchAsync(async (req, res) => {
  const ticket = await byToken(req);
  if (!oid(req.params.id)) throw new ApiError(404, "Image not found");
  const doc = await withoutTenantScope(() => SupportAttachment.findOne({ _id: req.params.id, ticketId: ticket._id }).select("+data").lean());
  if (!doc) throw new ApiError(404, "Image not found");
  sendImage(res, doc);
});

// ---------------------------------------------------------------- website form / widget

export const publicCreate = catchAsync(async (req, res) => {
  const product = await productByCode(req.params.code);
  if (!product) throw new ApiError(404, "No product with this code");
  const b = req.body || {};
  // A hidden field only bots fill in: answer as if it worked, store nothing
  if (b.website) return res.status(201).json({ success: true, message: "Thank you, we've received your request" });
  const { ticket, token } = await createTicket({
    tenantId: product.tenantId,
    product,
    name: b.name,
    email: b.email,
    phone: b.phone,
    company: b.company,
    subject: b.subject,
    message: b.message,
    category: b.category,
    images: b.images,
    channel: b.channel === "widget" ? "widget" : "website",
    req,
  });
  res.status(201).json({
    success: true,
    message: `Thank you! Your request #${ticket.number} has been received. We've emailed you a link to follow it.`,
    reference: `#${ticket.number}`,
    // Shown right away so the visitor can add screenshots now; it's also in the email
    url: ticketLink(token),
  });
});

const WIDGET = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "support-widget.js"), "utf8");
export const supportWidget = (req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).send(WIDGET);
};

// ---------------------------------------------------------------- licentic.org contact form (older)

/** POST /api/customer-support: the older contact form, now a help desk ticket like the rest. */
export const legacyCreate = catchAsync(async (req, res) => {
  const b = req.body || {};
  if (!b.fullName || !b.email || !b.subject || !b.message) throw new ApiError(400, "Required fields are missing");
  const { resolveTenantForPublicRequest } = await import("../services/tenant.service.js");
  const tenantId = await resolveTenantForPublicRequest({ tenant: req.query.tenant, source: b.source });
  const { ticket } = await createTicket({
    tenantId,
    name: b.fullName,
    email: b.email,
    phone: b.phoneNumber,
    company: b.companyName,
    subject: b.subject,
    message: b.message,
    category: b.inquiryType,
    source: b.source,
    channel: "website",
    req,
  });
  res.status(201).json({
    success: true,
    message: "Customer support request created successfully",
    data: { ticketId: ticket._id, reference: `#${ticket.number}`, fullName: ticket.fullName, email: ticket.email, inquiryType: ticket.inquiryType, subject: ticket.subject, source: ticket.source, status: ticket.status, createdAt: ticket.createdAt },
  });
});

export const SUPPORT_META = { statuses: TICKET_STATUSES, statusLabels: STATUS_LABEL, priorities: TICKET_PRIORITIES, categories: TICKET_CATEGORIES };
export const supportMeta = (req, res) => sendResponse(res, 200, "Support options", SUPPORT_META);
