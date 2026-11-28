/**
 * Product feedback.
 *
 * Public (any website, no key; the product's public code names the product):
 *   POST /api/public/feedback/:code         { rating?, category?, message?, name?, email?, pageUrl? }
 *   GET  /api/public/feedback-widget.js     drop-in form for a product's website
 *
 * Dashboard (organization owner, staff with Support):
 *   GET   /api/feedback                     list, filtered (?productId&status&rating&category&q&page&limit)
 *   GET   /api/feedback/summary             totals, average rating, by product and category
 *   GET   /api/feedback/export              the filtered list as CSV
 *   PATCH /api/feedback/:id                 { status?, note? }
 *   POST  /api/feedback/mark-reviewed       { productId? } every "new" one becomes "reviewed"
 *   GET   /api/feedback/:id/images/:n       an attached image, read from the organization's bucket
 *   GET|PUT|DELETE /api/feedback/storage    where the images are (MinIO/S3); POST /storage/test
 *
 * From inside the software: POST /api/v1/feedback (v1.controller.js).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import Feedback, { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES, FeedbackAttachment } from "../models/feedback.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";
import { findProduct } from "./publicPricing.controller.js";
import { cleanFeedback, feedbackFilter, recordFeedback } from "../services/feedback.service.js";
import FeedbackStorage from "../models/feedbackStorage.model.js";
import { readImage, storageFor, testStorage, validateStorageInput } from "../services/feedbackImages.service.js";
import { recordAudit } from "../services/audit.service.js";

// ---------------------------------------------------------------- public

export const submitPublicFeedback = catchAsync(async (req, res) => {
  const product = await findProduct(req.params.code);
  if (!product) throw new ApiError(404, "No product with this code");

  // A hidden field only bots fill in: answer as if it worked, store nothing
  if (req.body?.website) return res.status(201).json({ success: true, message: "Thank you for your feedback" });

  // Screenshots uploaded from the form are kept; keys of files in the organization's bucket aren't accepted here
  const fields = cleanFeedback(req.body, { allowBucketKeys: false });
  const saved = await recordFeedback({ product, fields, source: "website", userAgent: req.get("user-agent") });
  res.status(saved.duplicate ? 200 : 201).json({ success: true, message: "Thank you for your feedback", id: saved._id, duplicate: !!saved.duplicate });
});

const WIDGET = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "feedback-widget.js"), "utf8");

export const getFeedbackWidget = (req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).send(WIDGET);
};

// ---------------------------------------------------------------- dashboard

const present = (f) => ({
  id: f._id,
  product: f.productId ? { id: f.productId._id, name: f.productId.name, code: f.productId.productId } : null,
  rating: f.rating,
  category: f.category,
  message: f.message,
  name: f.name,
  email: f.email,
  customer: f.customerId ? { id: f.customerId._id, name: f.customerId.name } : null,
  licenseId: f.licenseId,
  source: f.source,
  pageUrl: f.pageUrl,
  externalId: f.externalId || null,
  images: (f.images || []).map((img, index) => ({
    index,
    name: img.name || (img.key ? img.key.split("/").pop() : "screenshot"),
    key: img.key || null,
    bucket: img.bucket || null,
    uploaded: !!img.attachmentId,
  })),
  status: f.status,
  note: f.note,
  handledBy: f.handledBy ? { id: f.handledBy._id, name: f.handledBy.name } : null,
  handledAt: f.handledAt,
  createdAt: f.createdAt,
});

const populated = (query) =>
  query.populate("productId", "name productId").populate("customerId", "name").populate("handledBy", "name").lean();

export const listFeedback = catchAsync(async (req, res) => {
  const filter = feedbackFilter(req.query);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const [rows, total] = await Promise.all([
    populated(Feedback.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)),
    Feedback.countDocuments(filter),
  ]);
  sendResponse(res, 200, "Feedback", { feedback: rows.map(present), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

export const feedbackSummary = catchAsync(async (req, res) => {
  const match = {};
  if (req.query.productId && mongoose.isValidObjectId(req.query.productId)) match.productId = new mongoose.Types.ObjectId(String(req.query.productId));
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [overall] = await Feedback.aggregate([
    { $match: match },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              rated: { $sum: { $cond: [{ $ne: ["$rating", null] }, 1, 0] } },
              average: { $avg: "$rating" },
              fresh: { $sum: { $cond: [{ $eq: ["$status", "new"] }, 1, 0] } },
              last30: { $sum: { $cond: [{ $gte: ["$createdAt", since] }, 1, 0] } },
            },
          },
        ],
        ratings: [{ $match: { rating: { $ne: null } } }, { $group: { _id: "$rating", count: { $sum: 1 } } }],
        categories: [{ $group: { _id: "$category", count: { $sum: 1 } } }],
        products: [
          { $group: { _id: "$productId", count: { $sum: 1 }, average: { $avg: "$rating" }, fresh: { $sum: { $cond: [{ $eq: ["$status", "new"] }, 1, 0] } } } },
          { $lookup: { from: "products", localField: "_id", foreignField: "_id", as: "p", pipeline: [{ $project: { name: 1, productId: 1 } }] } },
          { $sort: { count: -1 } },
        ],
      },
    },
  ]);
  const t = overall?.totals?.[0] || {};
  const round1 = (n) => (n == null ? null : Math.round(n * 10) / 10);
  sendResponse(res, 200, "Feedback summary", {
    total: t.total || 0,
    rated: t.rated || 0,
    averageRating: round1(t.average),
    new: t.fresh || 0,
    last30Days: t.last30 || 0,
    ratings: [5, 4, 3, 2, 1].map((r) => ({ rating: r, count: overall?.ratings?.find((x) => x._id === r)?.count || 0 })),
    categories: FEEDBACK_CATEGORIES.map((c) => ({ category: c, count: overall?.categories?.find((x) => x._id === c)?.count || 0 })),
    products: (overall?.products || []).map((p) => ({
      id: p._id,
      name: p.p?.[0]?.name || "Removed product",
      code: p.p?.[0]?.productId || null,
      count: p.count,
      averageRating: round1(p.average),
      new: p.fresh,
    })),
  });
});

export const newFeedbackCount = catchAsync(async (req, res) => {
  sendResponse(res, 200, "New feedback", { count: await Feedback.countDocuments({ status: "new" }) });
});

export const updateFeedback = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return next(new ApiError(404, "Feedback not found"));
  const set = {};
  if (req.body?.status !== undefined) {
    if (!FEEDBACK_STATUSES.includes(req.body.status)) return next(new ApiError(400, `status must be one of: ${FEEDBACK_STATUSES.join(", ")}`));
    set.status = req.body.status;
  }
  if (req.body?.note !== undefined) set.note = req.body.note ? String(req.body.note).trim().slice(0, 1000) : null;
  if (!Object.keys(set).length) return next(new ApiError(400, "Nothing to change"));
  set.handledBy = req.user.staff?.id || req.user.userid;
  set.handledAt = new Date();

  const doc = await populated(Feedback.findOneAndUpdate({ _id: req.params.id }, { $set: set }, { new: true }));
  if (!doc) return next(new ApiError(404, "Feedback not found"));
  sendResponse(res, 200, "Feedback updated", { feedback: present(doc) });
});

export const markAllReviewed = catchAsync(async (req, res, next) => {
  const filter = { status: "new" };
  const productId = req.body?.productId;
  if (productId) {
    if (!mongoose.isValidObjectId(productId)) return next(new ApiError(400, "Invalid product"));
    filter.productId = new mongoose.Types.ObjectId(String(productId));
  }
  const result = await Feedback.updateMany(filter, {
    $set: { status: "reviewed", handledBy: req.user.staff?.id || req.user.userid, handledAt: new Date() },
  });
  sendResponse(res, 200, "Marked as reviewed", { updated: result.modifiedCount || 0 });
});

// GET /api/feedback/:id/images/:index — the image bytes, read from the organization's bucket
export const feedbackImage = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return next(new ApiError(404, "Feedback not found"));
  const doc = await Feedback.findOne({ _id: req.params.id }).select("images tenantId").lean();
  if (!doc) return next(new ApiError(404, "Feedback not found"));
  const ref = doc.images?.[Number(req.params.index)];
  if (!ref || !/^\d+$/.test(req.params.index)) return next(new ApiError(404, "No such image on this feedback"));
  let buffer;
  let contentType;
  if (ref.attachmentId) {
    // Uploaded with the feedback: kept in Licentic
    const att = await FeedbackAttachment.findOne({ _id: ref.attachmentId, feedbackId: doc._id }).select("+data contentType").lean();
    if (!att) return next(new ApiError(404, "The screenshot is missing"));
    buffer = Buffer.isBuffer(att.data) ? att.data : Buffer.from(att.data?.buffer ?? att.data ?? []);
    contentType = att.contentType;
  } else {
    ({ buffer, contentType } = await readImage(await storageFor(doc.tenantId), ref));
  }
  res.setHeader("Content-Type", contentType);
  res.setHeader("Cache-Control", "private, max-age=300");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'");
  res.status(200).send(buffer);
});

const presentStorage = (s) =>
  s
    ? {
        source: s.source,
        endpoint: s.endpoint,
        region: s.region || "us-east-1",
        bucket: s.bucket,
        extraBuckets: s.extraBuckets || [],
        accessKey: s.source === "server" ? null : s.accessKey,
        hasSecret: true,
      }
    : null;

// GET /api/feedback/storage — the settings in use (never the secret)
export const getFeedbackStorage = catchAsync(async (req, res) => {
  const storage = await storageFor(req.user.tenantId);
  sendResponse(res, 200, "Image storage", { configured: !!storage, storage: presentStorage(storage) });
});

// PUT /api/feedback/storage { endpoint, bucket, accessKey, secretKey?, region?, extraBuckets? }
export const saveFeedbackStorage = catchAsync(async (req, res) => {
  const existing = await FeedbackStorage.findOne({}).select("+secretKey");
  const input = validateStorageInput(req.body || {}, existing);
  if (existing) {
    Object.assign(existing, input, { updatedBy: req.user.staff?.id || req.user.userid });
    await existing.save();
  } else {
    await FeedbackStorage.create({ ...input, tenantId: req.user.tenantId, updatedBy: req.user.staff?.id || req.user.userid });
  }
  await recordAudit({ action: "feedback.storage_update", entityType: "organization", entityId: req.user.tenantId, after: { endpoint: input.endpoint, bucket: input.bucket, secretChanged: !!input.secretKey }, req });
  const storage = await storageFor(req.user.tenantId);
  sendResponse(res, 200, "Image storage saved", { configured: true, storage: presentStorage(storage) });
});

// DELETE /api/feedback/storage — back to the server's settings (main organization) or none
export const removeFeedbackStorage = catchAsync(async (req, res) => {
  await FeedbackStorage.deleteOne({});
  await recordAudit({ action: "feedback.storage_remove", entityType: "organization", entityId: req.user.tenantId, req });
  const storage = await storageFor(req.user.tenantId);
  sendResponse(res, 200, "Image storage removed", { configured: !!storage, storage: presentStorage(storage) });
});

// POST /api/feedback/storage/test { key? } — can Licentic read the bucket (and that image)?
export const testFeedbackStorage = catchAsync(async (req, res) => {
  const storage = await storageFor(req.user.tenantId);
  if (!storage) return sendResponse(res, 200, "Not set up", { ok: false, message: "Save the storage settings first" });
  try {
    const result = await testStorage(storage, req.body?.key ? String(req.body.key) : null);
    sendResponse(res, 200, result.message, result);
  } catch (err) {
    sendResponse(res, 200, err.message, { ok: false, message: err.message });
  }
});

const csvCell = (v) => {
  const s = v == null ? "" : String(v);
  // Neutralise spreadsheet formulas, quote everything
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const exportFeedback = catchAsync(async (req, res) => {
  const rows = await populated(Feedback.find(feedbackFilter(req.query)).sort({ createdAt: -1 }).limit(10_000));
  const head = ["Date", "Product", "Rating", "Type", "Message", "Name", "Email", "Customer", "From", "Page", "Status", "Note", "Images"];
  const lines = rows.map((f) =>
    [
      new Date(f.createdAt).toISOString(),
      f.productId?.name,
      f.rating ?? "",
      f.category,
      f.message,
      f.name,
      f.email,
      f.customerId?.name,
      f.source === "app" ? "App" : "Website",
      f.pageUrl,
      f.status,
      f.note,
      (f.images || []).map((img) => (img.attachmentId ? `(uploaded) ${img.name || "screenshot"}` : img.bucket ? `${img.bucket}/${img.key}` : img.key)).join(" "),
    ].map(csvCell).join(",")
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="feedback-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.status(200).send("﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n"));
});
