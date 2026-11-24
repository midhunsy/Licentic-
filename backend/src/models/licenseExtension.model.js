import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

/**
 * Days added to a license by a product's backend (POST /api/v1/license/extend), e.g. a Refer & Earn
 * reward. referenceId is the caller's own id for the reward: unique per organization, so a retried
 * call never adds the days twice.
 */
const licenseExtensionSchema = new Schema(
  {
    referenceId: { type: String, required: true, trim: true, maxlength: 100 },
    // The license named in the call, and the one actually extended (its successor after a renewal)
    requestedLicenseId: { type: Schema.Types.ObjectId, ref: "License", required: true },
    licenseId: { type: Schema.Types.ObjectId, ref: "License", required: true, index: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: "user", default: null },
    days: { type: Number, required: true, min: 1 },
    previousEndDate: { type: Date, default: null },
    newEndDate: { type: Date, default: null },
    queuedShifted: { type: Number, default: 0 }, // queued renewals moved back by the same days
    reason: { type: String, trim: true, maxlength: 200, default: null },
    apiKeyId: { type: Schema.Types.ObjectId, ref: "ApiKey", default: null },
  },
  { timestamps: true }
);

licenseExtensionSchema.plugin(tenantPlugin);
licenseExtensionSchema.index({ tenantId: 1, referenceId: 1 }, { unique: true });

export default mongoose.model("LicenseExtension", licenseExtensionSchema);
