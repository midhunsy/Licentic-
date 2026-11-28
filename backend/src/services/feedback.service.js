/**
 * Feedback from product websites and apps (see models/feedback.model.js).
 */
import mongoose from "mongoose";
import Feedback, { FEEDBACK_CATEGORIES, FeedbackAttachment } from "../models/feedback.model.js";
import { parseImages } from "./support.service.js";
import User from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { findCustomerByEmail, normalizeEmail } from "../utils/projectScope.js";
import { parseImageRefs } from "./feedbackImages.service.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value, max) => {
  if (value === undefined || value === null) return null;
  const s = String(value).replace(/\s+\n/g, "\n").trim();
  return s ? s.slice(0, max) : null;
};

// Apps and forms name the screenshot field in many ways: all of these are read
const IMAGE_FIELDS = ["images", "image", "screenshots", "screenshot", "attachments", "attachment", "photos", "photo", "files", "file", "imageKeys"];
const imagesIn = (body) => {
  for (const f of IMAGE_FIELDS) {
    const v = body[f];
    if (v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)) return Array.isArray(v) ? v : [v];
  }
  return [];
};
// The picture itself (a data URL or plain base64, alone or as { name, data | base64 | content })
// rather than the key of a file in a bucket
const uploadOf = (item, i) => {
  const raw = typeof item === "string" ? item : item?.data ?? item?.base64 ?? item?.content ?? item?.dataUrl;
  if (typeof raw !== "string") return null;
  const looksLikeData = /^data:image\//i.test(raw) || (raw.length > 300 && /^[A-Za-z0-9+/=\s]+$/.test(raw));
  if (!looksLikeData) return null;
  const name = typeof item === "object" ? item?.name || item?.filename || item?.fileName : null;
  return { name: name || `screenshot-${i + 1}`, data: raw };
};

/**
 * Checks what a sender typed; throws a 400 with a plain message when it can't be stored.
 * allowBucketKeys: false for the public website form (it may upload screenshots, but never point
 * at files in the organization's bucket).
 */
export const cleanFeedback = (body = {}, { allowBucketKeys = true } = {}) => {
  let rating = null;
  if (body.rating !== undefined && body.rating !== null && body.rating !== "") {
    rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ApiError(400, "rating must be a whole number from 1 to 5");
  }
  const message = text(body.message, 2000) || "";
  const items = imagesIn(body);
  if (items.length > 5) throw new ApiError(400, "Up to 5 screenshots per feedback");
  // Phone photos run large: up to 5 MB each here (the website form shrinks them before sending)
  const uploads = parseImages(items.map(uploadOf).filter(Boolean), { maxBytes: 5 * 1024 * 1024 });
  const refItems = items.filter((it, i) => !uploadOf(it, i));
  const images = allowBucketKeys ? parseImageRefs(refItems) : [];
  if (!rating && message.length < 2 && !images.length && !uploads.length) throw new ApiError(400, "Give a rating, write a message or attach a screenshot");
  const category = FEEDBACK_CATEGORIES.includes(body.category) ? body.category : "other";
  const email = text(body.email, 200);
  if (email && !EMAIL.test(email)) throw new ApiError(400, "That email address doesn't look right");
  const rawId = body.externalId ?? body.feedbackId ?? body.referenceId;
  const externalId = typeof rawId === "string" || typeof rawId === "number" ? text(rawId, 101) : null;
  if (externalId && externalId.length > 100) throw new ApiError(400, "externalId can be up to 100 characters");
  return {
    externalId,
    images,
    uploads,
    rating,
    message,
    category,
    name: text(body.name, 100),
    email: email ? normalizeEmail(email) : null,
    pageUrl: /^https?:\/\//i.test(String(body.pageUrl || "")) ? text(body.pageUrl, 500) : null,
  };
};

/**
 * Stores feedback for a product in the organization that owns it. Links it to the customer
 * account with the same email (or the license's owner when sent from the app).
 */
// Uploaded screenshots are kept in Licentic and listed on the feedback
const attachUploads = async (feedback, uploads) => {
  if (!uploads?.length) return [];
  const docs = await withoutTenantScope(() =>
    FeedbackAttachment.insertMany(
      uploads.map((u) => ({ tenantId: feedback.tenantId, feedbackId: feedback._id, name: u.name, contentType: u.contentType, size: u.buffer.length, data: u.buffer }))
    )
  );
  const entries = docs.map((d) => ({ attachmentId: d._id, name: d.name, contentType: d.contentType, size: d.size, bucket: null, key: null }));
  await withoutTenantScope(() => Feedback.updateOne({ _id: feedback._id }, { $push: { images: { $each: entries } } }));
  return entries;
};

export const recordFeedback = async ({ product, fields: allFields, source = "website", license = null, userAgent = null }) => {
  const { uploads = [], ...fields } = allFields;
  const tenantId = product.tenantId;
  // Already received under this id (a retry after a timeout): the stored one, nothing new
  const earlier = () =>
    fields.externalId
      ? withoutTenantScope(() => Feedback.findOne({ tenantId, productId: product._id, externalId: fields.externalId }).lean())
      : null;
  const seen = await earlier();
  if (seen) {
    // A retry that now carries images the first attempt didn't: they're added
    if ((fields.images?.length || uploads.length) && !seen.images?.length) {
      if (fields.images?.length) await withoutTenantScope(() => Feedback.updateOne({ _id: seen._id }, { $set: { images: fields.images } }));
      const added = await attachUploads(seen, uploads);
      return { ...seen, images: [...(fields.images || []), ...added], duplicate: true };
    }
    return { ...seen, duplicate: true };
  }

  let customerId = license?.ownerUserId || null;
  if (!customerId && fields.email) {
    const customer = await withoutTenantScope(() => findCustomerByEmail(User, { email: fields.email, tenantId }).select("_id").lean());
    customerId = customer?._id || null;
  }
  try {
    const created = await withoutTenantScope(() =>
      Feedback.create({
        ...fields,
        tenantId,
        productId: product._id,
        customerId,
        licenseId: license?._id || null,
        source,
        userAgent: text(userAgent, 300),
      })
    );
    const added = await attachUploads(created, uploads);
    if (added.length) created.images.push(...added);
    return created;
  } catch (err) {
    // Two copies of the same retry arriving together: the first one is kept
    if (err?.code === 11000 && fields.externalId) {
      const first = await earlier();
      if (first) return { ...first, duplicate: true };
    }
    throw err;
  }
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The dashboard's filters, as a query inside the caller's organization. */
export const feedbackFilter = ({ productId, status, rating, category, q, from, to } = {}) => {
  const filter = {};
  if (productId && mongoose.isValidObjectId(productId)) filter.productId = new mongoose.Types.ObjectId(String(productId));
  if (status && status !== "all") filter.status = String(status);
  else if (!status) filter.status = { $ne: "archived" };
  if (rating && /^[1-5]$/.test(String(rating))) filter.rating = Number(rating);
  if (rating === "none") filter.rating = null;
  if (category && FEEDBACK_CATEGORIES.includes(category)) filter.category = category;
  if (q && String(q).trim()) {
    const re = new RegExp(escapeRegex(String(q).trim().slice(0, 100)), "i");
    filter.$or = [{ message: re }, { name: re }, { email: re }];
  }
  if (from || to) {
    filter.createdAt = {};
    if (from && !Number.isNaN(Date.parse(from))) filter.createdAt.$gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) filter.createdAt.$lte = new Date(to);
  }
  return filter;
};
