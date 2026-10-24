import mongoose from "mongoose";
import { tenantPlugin, tenantFrom } from "../utils/tenantPlugin.js";

const suspensionRequestSchema = new mongoose.Schema(
  {
    licenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "License",
      required: true,
    },
    requestType: {
      type: String,
      enum: ["suspension", "reactivation"],
      required: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    reason: {
      type: String,
      required: function () {
        return this.requestType === "suspension";
      },
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "cancelled"],
      default: "pending",
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
    },
    processedAt: Date,
    rejectionReason: String,
  },
  {
    timestamps: true,
  }
);

suspensionRequestSchema.plugin(tenantPlugin, { resolveTenant: tenantFrom("License", "licenseId") });

export default mongoose.model("SuspensionRequest", suspensionRequestSchema);