import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;
const rate = { type: Number, min: 0, max: 100, default: 0 };

/**
 * One per organization: whether partners earn commission and at what rates.
 * The most specific rate wins: partner + product, partner, product, then the role default.
 */
const commissionSettingsSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    defaultRates: {
      distributor: rate,
      channel_partner: rate,
    },
    // Which payments earn commission (a new sale always does)
    earnOn: {
      renewal: { type: Boolean, default: true },
      upgrade: { type: Boolean, default: true },
      seats: { type: Boolean, default: true },
    },
    holdDays: { type: Number, min: 0, max: 365, default: 14 }, // refund window before it can be paid
    tdsRate: { type: Number, min: 0, max: 30, default: 0 }, // deducted at payout (check with your CA)
    productRates: [
      {
        _id: false,
        productId: { type: Schema.Types.ObjectId, ref: "product", required: true },
        distributor: { type: Number, min: 0, max: 100, default: null },
        channel_partner: { type: Number, min: 0, max: 100, default: null },
      },
    ],
    partnerRates: [
      {
        _id: false,
        partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true },
        productId: { type: Schema.Types.ObjectId, ref: "product", default: null }, // null = every product
        rate: { type: Number, min: 0, max: 100, required: true },
      },
    ],
    updatedBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
  },
  { timestamps: true }
);
commissionSettingsSchema.plugin(tenantPlugin);
commissionSettingsSchema.index({ tenantId: 1 }, { unique: true });

/**
 * One line of a partner's earnings: what they earned on one customer payment, or what a
 * refund took back. Payable once `availableAt` has passed (the hold period).
 */
const commissionEntrySchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    partnerRole: { type: String, enum: ["distributor", "channel_partner"], required: true },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction2", required: true },
    licenseId: { type: Schema.Types.ObjectId, ref: "License", default: null },
    customerId: { type: Schema.Types.ObjectId, ref: "user", default: null },
    productId: { type: Schema.Types.ObjectId, ref: "product", default: null },
    planName: { type: String, default: null },
    invoiceNumber: { type: String, default: null },
    kind: { type: String, enum: ["sale", "renewal", "upgrade", "seats", "refund"], required: true },
    baseAmount: { type: Number, required: true }, // pre-GST amount the rate applies to (negative for refunds)
    rate: { type: Number, required: true },
    rateSource: { type: String, default: null }, // "partner+product" | "partner" | "product" | "default"
    amount: { type: Number, required: true }, // commission in rupees (negative for refunds)
    status: { type: String, enum: ["accrued", "paid", "reversed"], default: "accrued", index: true },
    earnedAt: { type: Date, required: true }, // when the customer paid (or the refund happened)
    availableAt: { type: Date, required: true },
    payoutId: { type: Schema.Types.ObjectId, ref: "CommissionPayout", default: null },
    refundId: { type: String, default: null }, // Razorpay refund that produced a "refund" line
    reversedAt: { type: Date, default: null },
    note: { type: String, default: null },
  },
  { timestamps: true }
);
commissionEntrySchema.plugin(tenantPlugin);
// One line per partner per payment, kind and refund: a replayed webhook can't pay (or take back) twice
commissionEntrySchema.index({ transactionId: 1, partnerId: 1, kind: 1, refundId: 1 }, { unique: true });
commissionEntrySchema.index({ tenantId: 1, partnerId: 1, earnedAt: -1 });

/** Money paid to a partner, covering a set of earnings (and refunds that offset them). */
const commissionPayoutSchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    entryIds: [{ type: Schema.Types.ObjectId, ref: "CommissionEntry" }],
    gross: { type: Number, required: true },
    tdsRate: { type: Number, default: 0 },
    tds: { type: Number, default: 0 },
    net: { type: Number, required: true },
    method: { type: String, enum: ["bank_transfer", "upi", "cheque", "cash", "other", "wallet"], default: "bank_transfer" },
    reference: { type: String, required: true }, // UTR / cheque number
    note: { type: String, default: null },
    paidAt: { type: Date, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
  },
  { timestamps: true }
);
commissionPayoutSchema.plugin(tenantPlugin);
commissionPayoutSchema.index({ tenantId: 1, paidAt: -1 });

export const CommissionSettings = mongoose.model("CommissionSettings", commissionSettingsSchema);
export const CommissionEntry = mongoose.model("CommissionEntry", commissionEntrySchema);
export const CommissionPayout = mongoose.model("CommissionPayout", commissionPayoutSchema);
