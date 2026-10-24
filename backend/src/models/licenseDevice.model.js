import mongoose from "mongoose";
import { tenantPlugin, tenantFrom } from "../utils/tenantPlugin.js";

// A device (machine, browser install, phone) activated on a license through API v1.
// deviceId is the application's stable fingerprint for the device.
const licenseDeviceSchema = new mongoose.Schema(
  {
    licenseId: { type: mongoose.Schema.Types.ObjectId, ref: "License", required: true },
    deviceId: { type: String, required: true, trim: true, maxlength: 200 },
    name: { type: String, default: null, maxlength: 120 },
    platform: { type: String, default: null, maxlength: 60 },
    appVersion: { type: String, default: null, maxlength: 40 },
    ip: { type: String, default: null },
    activatedAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
licenseDeviceSchema.index({ licenseId: 1, deviceId: 1 }, { unique: true });
licenseDeviceSchema.plugin(tenantPlugin, { resolveTenant: tenantFrom("License", "licenseId") });

export default mongoose.models.LicenseDevice || mongoose.model("LicenseDevice", licenseDeviceSchema);
