import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

/**
 * A partner asking for more licenses of a plan. A channel partner asks their distributor
 * (or the organization when they have none); a distributor asks the organization.
 * It is filled by an ordinary allocation that names the request (see allocation.controller).
 */
const stockRequestSchema = new Schema(
  {
    requestedBy: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    requesterRole: { type: String, enum: ["distributor", "channel_partner"], required: true },
    // Who fills it: a distributor, or (approverId null) the organization
    approverId: { type: Schema.Types.ObjectId, ref: "user", default: null, index: true },
    approverRole: { type: String, enum: ["company", "distributor"], required: true },
    productId: { type: Schema.Types.ObjectId, ref: "product", required: true },
    licenseTypeId: { type: Schema.Types.ObjectId, ref: "LicenseType", required: true },
    units: { type: Number, required: true, min: 1, max: 100000 },
    billingPeriod: { type: String, enum: ["monthly", "quarterly", "half-yearly", "yearly"], default: "yearly" },
    note: { type: String, maxlength: 500, default: null },
    status: { type: String, enum: ["pending", "fulfilled", "rejected", "cancelled"], default: "pending", index: true },
    decidedBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
    decidedAt: { type: Date, default: null },
    rejectionReason: { type: String, maxlength: 500, default: null },
    unitsGiven: { type: Number, default: null },
    allocationLicenseId: { type: Schema.Types.ObjectId, ref: "License", default: null },
  },
  { timestamps: true }
);
stockRequestSchema.plugin(tenantPlugin);
stockRequestSchema.index({ tenantId: 1, status: 1, createdAt: -1 });

export default mongoose.model("StockRequest", stockRequestSchema);
