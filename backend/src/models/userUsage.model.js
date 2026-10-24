import mongoose from "mongoose";
import { tenantPlugin, tenantFrom } from "../utils/tenantPlugin.js";

const userUsageSchema = new mongoose.Schema({
  // 👤 User identity
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },

  // 🔑 License being used
  licenseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "License",
    required: true,
    index: true
  },

  // 📅 One document per user per day
  date: {
    type: Date,
    required: true,
    index: true
  },

  // ⏱️ Activity tracking
  lastSeenAt: {
    type: Date
  },

  session: {
    totalDuration: { type: Number, default: 0 }, // minutes
    sessionCount: { type: Number, default: 0 }
  },

  // 📊 Feature usage per user
  featureUsage: {
    type: Map,
    of: Number,
    default: {}
  },
  featureUsagePercentages: {
    type: Map,
    of: {
      count: { type: Number, default: 0 },
      totalUsage: { type: Number, default: 0 },
      percentage: { type: Number, default: 0 }
    },
    default: {}
  },

  // 📈 Total usage across all features (for quick reference)
  totalFeatureUsage: {
    type: Number,
    default: 0
  },

  // 🧩 Role (for reporting)
  role: {
    type: String,
    enum: ["distributor", "channelPartner", "customer"],
    index: true
  },
  
  // ⏰ NEW: Hourly activity tracking (0-23 hours)
  hourlyActivity: {
    type: Map,
    of: Number, // count of heartbeats per hour
    default: {}
  }
}, {
  timestamps: true
});

userUsageSchema.index(
  { userId: 1, licenseId: 1, date: 1 },
  { unique: true }
);

userUsageSchema.index({ userId: 1, date: -1 });
userUsageSchema.plugin(tenantPlugin, { resolveTenant: tenantFrom("License", "licenseId") });

export default mongoose.model("UserUsage", userUsageSchema);


