import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

export const FEEDBACK_CATEGORIES = ["idea", "problem", "praise", "question", "other"];
export const FEEDBACK_STATUSES = ["new", "reviewed", "planned", "done", "archived"];

/**
 * What people say about a product: sent from the product's website (the feedback widget, by
 * product code) or from inside the software (API v1, with the organization's API key).
 * Belongs to the organization that owns the product.
 */
const feedbackSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "product", required: true, index: true },
    rating: { type: Number, min: 1, max: 5, default: null },
    category: { type: String, enum: FEEDBACK_CATEGORIES, default: "other" },
    message: { type: String, trim: true, maxlength: 2000, default: "" },
    name: { type: String, trim: true, maxlength: 100, default: null },
    email: { type: String, trim: true, lowercase: true, maxlength: 200, default: null },
    // The customer account with that email in this organization, when there is one
    customerId: { type: Schema.Types.ObjectId, ref: "user", default: null, index: true },
    // Sent from inside the software for this license
    licenseId: { type: Schema.Types.ObjectId, ref: "License", default: null },
    source: { type: String, enum: ["website", "app"], default: "website" },
    // The sender's own id for this feedback (e.g. the row id in the product's database): sending
    // the same id again returns the stored feedback instead of a second copy, so retries are safe
    externalId: { type: String, trim: true, maxlength: 100, default: null },
    // Images the sender uploaded to the organization's MinIO/S3 bucket (see feedbackImages.service.js)
    // Screenshots: uploaded with the feedback (kept in Licentic: attachmentId), or keys in the
    // organization's own MinIO/S3 bucket (bucket + key)
    images: {
      type: [
        {
          _id: false,
          bucket: { type: String, default: null },
          key: { type: String, default: null },
          attachmentId: { type: Schema.Types.ObjectId, ref: "FeedbackAttachment", default: null },
          contentType: { type: String, default: null },
          size: { type: Number, default: null },
          name: { type: String, default: null },
        },
      ],
      default: [],
    },
    pageUrl: { type: String, trim: true, maxlength: 500, default: null },
    userAgent: { type: String, trim: true, maxlength: 300, default: null },

    status: { type: String, enum: FEEDBACK_STATUSES, default: "new", index: true },
    note: { type: String, trim: true, maxlength: 1000, default: null }, // internal, never shown to the sender
    handledBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
    handledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

feedbackSchema.plugin(tenantPlugin);
feedbackSchema.index({ tenantId: 1, createdAt: -1 });
feedbackSchema.index({ tenantId: 1, productId: 1, createdAt: -1 });
feedbackSchema.index(
  { tenantId: 1, productId: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: "string" } } }
);

/** A screenshot uploaded with feedback (from a phone, a website form or an app), up to 3 MB. */
const feedbackAttachmentSchema = new Schema(
  {
    feedbackId: { type: Schema.Types.ObjectId, ref: "Feedback", required: true, index: true },
    name: { type: String, trim: true, maxlength: 150, default: "screenshot" },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
feedbackAttachmentSchema.plugin(tenantPlugin);
export const FeedbackAttachment = mongoose.model("FeedbackAttachment", feedbackAttachmentSchema);

export default mongoose.model("Feedback", feedbackSchema);
