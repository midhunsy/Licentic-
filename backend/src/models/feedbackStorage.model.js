import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

/**
 * Where an organization's products keep the images attached to feedback (MinIO or any
 * S3-compatible storage). Licentic only reads from it, to show the images next to the feedback.
 * One per organization; the secret key is never sent back to the dashboard.
 */
const feedbackStorageSchema = new Schema(
  {
    endpoint: { type: String, trim: true, maxlength: 300, required: true }, // https://minio.example.com:9000
    region: { type: String, trim: true, maxlength: 40, default: "us-east-1" },
    bucket: { type: String, trim: true, maxlength: 63, required: true },
    // Other buckets feedback images may come from
    extraBuckets: { type: [String], default: [] },
    accessKey: { type: String, trim: true, maxlength: 200, required: true },
    secretKey: { type: String, maxlength: 300, required: true, select: false },
    updatedBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
  },
  { timestamps: true }
);

feedbackStorageSchema.plugin(tenantPlugin);
feedbackStorageSchema.index({ tenantId: 1 }, { unique: true });

export default mongoose.model("FeedbackStorage", feedbackStorageSchema);
