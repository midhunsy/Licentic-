import mongoose from "mongoose";
import { tenantPlugin, tenantFrom, firstTenant } from "../utils/tenantPlugin.js";
const { Schema } = mongoose;

const LicenseSchema = new Schema(
  {
    licenseTypeId: {
      type: Schema.Types.ObjectId,
      ref: "LicenseType",
      required: true,
      immutable: true,
    },

    productId: {
      type: Schema.Types.ObjectId,
      ref: "product",
      required: true,
      immutable: true,
    },

    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
      immutable: true,
    },

    parentLicenseId: {
      type: Schema.Types.ObjectId,
      ref: "License",
      default: null,
    },

    licenseKey: {
      type: String,
      unique: true,
      sparse: true,
    },

    // Changed only through controlled flows: pool top-ups and deactivation reclaims
    totalUnits: {
      type: Number,
      required: true,
      min: 0,
    },

    allocatedUnits: { type: Number, default: 0 },
    remainingUnits: { type: Number, required: true },

    startDate: { type: Date, default: Date.now },
    endDate: { type: Date, required: true },

    scheduledStartDate: {
      type: Date,
    },

    activatedAt: {
      type: Date,
    },

    expiredAt: {
      type: Date,
    },

    status: {
      type: String,
      enum: ["queued", "active", "expired", "revoked", "upgraded", "inactive", "renewed", "suspended"],
      default: "queued",
    },

    isDirectPurchase: {
      type: Boolean,
      default: false,
    },

    // A partner's pool that wallet activations draw from, and the wallet line that paid for a license
    walletPool: { type: Boolean, default: false },
    walletEntryId: { type: Schema.Types.ObjectId, ref: "WalletEntry", default: null },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "user",
    },

    revokedAt: {
      type: Date,
    },

    revocationReason: {
      type: String,
      default: null,
    },

    // // USAGE TRACKING
    // usage: {
    //   totalApiCalls: { type: Number, default: 0 },
    //   totalStorageGB: { type: Number, default: 0 },
    //   totalUsers: { type: Number, default: 0 },
    // },

    // // LIMITS COPIED FROM PLAN
    // maxLimits: {
    //   apiCalls: { type: Number, required: true, immutable: true },
    //   storageGB: { type: Number, required: true, immutable: true },
    //   users: { type: Number, required: true, immutable: true },
    // },


    // dynamic limits and usage tracking
    maxLimits: {
      type: Map,
      of: Number,
      default: {},
    },
    
    baseAtPurchase: {
      type: Map,
      of: Number,
      default: {},
    },

    purchasedExtras: {
      type: Map,
      of: Number,
      default: {},
    },

    hasPurchasedExtras: {
      type: Boolean,
      default: false,
    },
      
    // UPGRADE METADATA
    isUpgrade: {
      type: Boolean,
      default: false,
    },

    upgradeFromLicenseId: {
      type: Schema.Types.ObjectId,
      ref: "License",
    },

    priceSnapshot: {
      subtotal: Number,
      gst: Number,
      finalAmount: Number,
    },

    usageSnapshot: {
      usedStorageGB: Number,
      remainingStorageGB: Number,
      capturedAt: Date,
      oldMaxLimits: { 
        type: Map, 
        of: Number, 
        default: null 
      },
      oldUsage: { 
        type: Map, 
        of: Number, 
        default: null 
      },
    },

    // Suspension fields
    suspendedAt: {
      type: Date,
      default: null,
    },
    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    suspensionReason: {
      type: String,
      default: null,
    },
    previousStatus: {
      type: String,
      enum: ["active", "inactive", "expired", "queued", "suspended", "revoked", "upgraded", "renewed"],
      default: null,
    },
    reactivatedAt: {
      type: Date,
      default: null,
    },
    reactivatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },

    suspendedDays: {
      type: Number,
      default: 0,
    },
    // Suspended because the owning customer was deactivated; reactivating the customer
    // restores exactly these (licenses suspended for other reasons stay suspended)
    suspendedWithOwner: {
      type: Boolean,
      default: false,
    },

    // TRANSFER METADATA (for license pool transfers)
    transferredAt: {
      type: Date,
      default: null,
    },

    transferredFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },

    transferReason: {
      type: String,
      default: null,
    },

    // RENEWAL METADATA
    isRenewal: {
      type: Boolean,
      default: false,
    },

    renewalFromLicenseId: {
      type: Schema.Types.ObjectId,
      ref: "License",
    },

    renewedAt: {
      type: Date,
    },

    renewedToLicenseId: {
      type: Schema.Types.ObjectId,
      ref: "License",
    },

    // AUTO-RENEW CONFIG
    autoRenew: {
      type: {
        enabled: {
          type: Boolean,
          default: false,
        },
        paymentMethodId: {
          type: String,
          default: null,
        },
        reminderDays: {
          type: Number,
          default: 30,
        },
        lastProcessedAt: {
          type: Date,
        },
        reminderSent: {
          type: Boolean,
          default: false,
        },
        reminderSentAt: Date,
        updatedAt: Date,
        updatedBy: {
          type: Schema.Types.ObjectId,
          ref: "user",
        },
        // Saved card for automatic charging (AUTO_RENEW_MODE=charge, Razorpay recurring)
        mandateStatus: {
          type: String,
          enum: ["none", "pending", "active", "failed"],
          default: "none",
        },
        mandateOrderId: { type: String, default: null },
        razorpayCustomerId: { type: String, default: null },
        razorpayTokenId: { type: String, default: null },
        mandateEmail: { type: String, default: null },
        mandateContact: { type: String, default: null },
      },
      default: () => ({
        enabled: false,
        paymentMethodId: null,
        reminderDays: 30,
        lastProcessedAt: null,
        updatedAt: new Date(),
        updatedBy: null,
      }),
    },

    renewalNotification: {
      sent: {
        type: Boolean,
        default: false,
      },
      sentAt: Date,
    },

    // USAGE TRACKING

    usage: {
      type: Map,
      of: Number,
      default: {},
    },


    // Last heartbeat received from the product app
    lastSeenAt: {
      type: Date,
      default: null,
    },

    remindersSent: {
      type: Map,
      of: Date,  // Stores when each reminder (7, 3, 1 day) was sent
      default: {},
    },

    // BILLING CYCLE
    usageCycle: {
      period: {
        type: String,
        enum: ["monthly", "quarterly", "half-yearly", "yearly"],
        default: "monthly",
        immutable: true,
      },
      cycleStart: { type: Date },
      cycleEnd: { type: Date },
    },

    // BILLING PERIOD (what was selected during allocation)
    billingPeriod: {
      type: String,
      enum: ["monthly", "quarterly", "half-yearly", "yearly"],
      default: "monthly",
    },

    // VALIDITY DAYS (actual days this license is valid for)
    validityDays: {
      type: Number,
      required: true,
      min: 1,
    },

    // ENTERPRISE CUSTOMIZATION
    enterpriseCustomization: {
      isEnterprise: { type: Boolean, default: false },
      customizedBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
      customizedAt: { type: Date, default: null },
      overrides: { type: Map, of: Number, default: {} },
      customValidityDays: { type: Number, default: null },
      customBillingPeriod: { type: String, default: null },
      notes: { type: String, default: null },
      history: [
        {
          changedAt: { type: Date },
          changedBy: { type: Schema.Types.ObjectId, ref: "user" },
          previousOverrides: { type: Map, of: Number },
          newOverrides: { type: Map, of: Number },
          notes: { type: String },
        }
      ],
    },
  },

  { timestamps: true }
);

// Hot query paths: a user's licenses per product, tree walks, expiry/activation crons
LicenseSchema.index({ ownerUserId: 1, productId: 1, status: 1 });
LicenseSchema.index({ parentLicenseId: 1, status: 1 });
LicenseSchema.index({ status: 1, endDate: 1 });
LicenseSchema.index({ status: 1, scheduledStartDate: 1 });
LicenseSchema.index({ licenseTypeId: 1 });

LicenseSchema.plugin(tenantPlugin, {
  resolveTenant: firstTenant(tenantFrom("License", "parentLicenseId"), tenantFrom("product", "productId")),
});

export default mongoose.model("License", LicenseSchema);
