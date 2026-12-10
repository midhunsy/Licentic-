import mongoose from "mongoose";
import { tenantPlugin, tenantFrom } from "../utils/tenantPlugin.js";

const transactionSchema = new mongoose.Schema(
  {
    transactionId: { type: String },   // Razorpay payment_id
    refundId: { type: String },

    amount: Number,
    currency: String,

    orderId: {
      type: String,
      unique: true,
      sparse: true, 
    },

    status: {
      type: String,
      enum: [
        "PENDING",
        "PROCESSING",
        "PAYMENT_VERIFIED",
        "SUCCESS",
        "FAILED",
        "REFUND_INITIATED",
        "REFUNDED",
        "CANCELLED"
      ],
      default: "PENDING",
    },

    failureReason: {
      type: String,
    },

    transactionType: {
      type: String,
      enum: ["PAYMENT", "REFUND", "PAYOUT", "TRIAL", "USER_LIMIT_UPGRADE", "WALLET_TOPUP"],
      default: "PAYMENT",
    },

    method: String,
    paymentMethod: String,

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    // SOURCE LICENSE (inventory)
    licenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "License",
      required: function () {
        return this.transactionType !== "WALLET_TOPUP"; // credit for a partner's wallet
      },
    },

    // Reference only
    licenseTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LicenseType",
    },

    billingCycle: {
      type: String,
      enum: ["monthly", "half-yearly", "quarterly", "yearly"],
    },

    // Users (seats) a plan purchase is for, chosen at checkout; unset = the plan's own user count
    userCount: { type: Number, min: 1 },

    createdLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "License",
    },

    licenseActivated: {
      type: Boolean,
      default: false,
    },

    emailSent: {
      type: Boolean,
      default: false,
    },

    // ==========================================
    // UPGRADE FIELDS
    // ==========================================

    isUpgrade: {
      type: Boolean,
      default: false,
    },

    upgradeFromLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "License",
    },

    proratedCredit: {
      type: Number,
      default: 0,
    },

    // ==========================================
    // RENEWAL FIELDS
    // ==========================================

    isRenewal: {
      type: Boolean,
      default: false,
    },

    isAutoRenewal: {
      type: Boolean,
      default: false,
    },

    renewalFromLicenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "License",
    },

    paymentMethodId: {
      type: String,
    },

    // End date of the license an upgrade replaced, so a refund can restore it
    previousLicenseEndDate: {
      type: Date,
    },

    // ==========================================
    // PRICING BREAKDOWN
    // ==========================================

    subtotal: {
      type: Number,
      default: 0,
    },

    gstAmount: {
      type: Number,
      default: 0,
    },

    // ==========================================
    // INVOICE
    // ==========================================

    // Consecutive per organization and financial year (see services/gst.service.js)
    invoiceNumber: {
      type: String,
    },

    invoiceDate: {
      type: Date,
    },

    // GST breakdown fixed at invoicing time
    tax: {
      sacCode: String,
      rate: Number,
      supplierName: String,
      supplierGstin: String,
      supplierStateCode: String,
      supplierAddress: String,
      buyerName: String,
      buyerGstin: String,
      buyerAddress: String,
      placeOfSupply: String,
      interState: Boolean,
      cgst: Number,
      sgst: Number,
      igst: Number,
    },

    // Credit note issued for a full refund
    creditNoteNumber: {
      type: String,
    },
    creditNoteDate: {
      type: Date,
    },

    // ==========================================
    // USER LIMIT UPGRADE METADATA
    // ==========================================

    upgradeMetadata: {
      currentUserLimit: {
        type: Number,
      },
      newUserLimit: {
        type: Number,
      },
      additionalUsers: {
        type: Number,
      },
      remainingDays: {
        type: Number,
      },
      proratedCostPerUser: {
        type: Number,
      },
      // which limit is raised: "user-limit" (the plan's own quantity) or a plan add-on's slug
      limitKey: { type: String },
      limitLabel: { type: String },
      included: { type: Number },
    },

    // ==========================================
    // PROCESSING
    // ==========================================

    processingStartedAt: {
      type: Date,
    },

    refundedAt: {
      type: Date,
    },

    cancelledAt: {
      type: Date,
    },

    notes: mongoose.Schema.Types.Mixed,
    // The referral link this purchase came through (or the customer's own referrer)
    referral: {
      linkId: { type: mongoose.Schema.Types.ObjectId, ref: "ReferralLink", default: undefined },
      partnerId: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: undefined },
      code: { type: String, default: undefined },
    },
    rawResponse: Object,
  },
  { timestamps: true }
);

transactionSchema.index({ userId: 1, createdAt: -1 });
transactionSchema.index({ status: 1, processingStartedAt: 1 });
transactionSchema.index({ userId: 1, status: 1 });
transactionSchema.index({ renewalFromLicenseId: 1, status: 1 });
// Document numbers are unique within an organization (each runs its own series)
transactionSchema.index(
  { tenantId: 1, invoiceNumber: 1 },
  { unique: true, partialFilterExpression: { invoiceNumber: { $type: "string" } } }
);
transactionSchema.index(
  { tenantId: 1, creditNoteNumber: 1 },
  { unique: true, partialFilterExpression: { creditNoteNumber: { $type: "string" } } }
);

transactionSchema.plugin(tenantPlugin, { resolveTenant: tenantFrom("License", "licenseId") });

export default mongoose.model("Transaction2", transactionSchema);
