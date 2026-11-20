import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

/**
 * Referral program: a partner shares a link for a product; clicks, sign-ups and purchases that
 * come through it are credited to that partner, and (when the organization turns rewards on) each
 * paid purchase earns the partner a reward.
 *
 *   ReferralLink      one shareable link: /r/<code> -> the product's checkout or website (+ ?ref=<code>)
 *   ReferralEvent     what happened: click, signup (account created), purchase, refund
 *   ReferralSettings  the organization's program: on/off, reward rule, hold period, terms
 *   ReferralReward    what one referred payment earned (or a refund took back)
 *   ReferralPayout    money paid to a partner for a set of rewards
 *
 * The customer a link brings in keeps `referredBy` (first touch), so their later purchases and
 * renewals count for the same partner.
 */
const referralLinkSchema = new Schema(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: "product", required: true },
    label: { type: String, trim: true, maxlength: 80, default: null }, // "WhatsApp group", "Expo 2026"
    landing: {
      type: { type: String, enum: ["checkout", "website"], required: true },
      licenseId: { type: Schema.Types.ObjectId, ref: "License", default: null }, // checkout: the plan's pool
      url: { type: String, trim: true, maxlength: 500, default: null }, // website: on the allowed-websites list
    },
    active: { type: Boolean, default: true },
    clicks: { type: Number, default: 0 },
    lastClickAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
  },
  { timestamps: true }
);
referralLinkSchema.plugin(tenantPlugin);
// Codes are looked up from public links before any organization is known: unique everywhere
referralLinkSchema.index({ code: 1 }, { unique: true });
referralLinkSchema.index({ tenantId: 1, partnerId: 1, createdAt: -1 });

export const REFERRAL_EVENTS = ["click", "signup", "purchase", "refund"];

const referralEventSchema = new Schema(
  {
    type: { type: String, enum: REFERRAL_EVENTS, required: true },
    linkId: { type: Schema.Types.ObjectId, ref: "ReferralLink", default: null },
    code: { type: String, default: null },
    partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "product", default: null },
    customerId: { type: Schema.Types.ObjectId, ref: "user", default: null },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction2", default: null },
    licenseId: { type: Schema.Types.ObjectId, ref: "License", default: null },
    amount: { type: Number, default: 0 }, // rupees incl. GST; negative for refunds
    firstPurchase: { type: Boolean, default: false }, // the client's first paid purchase (a conversion)
    refundId: { type: String, default: null }, // the Razorpay refund behind a "refund" event
    visitorId: { type: String, default: null, maxlength: 64 }, // random id per browser, for unique clicks
    referrerUrl: { type: String, default: null, maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
referralEventSchema.plugin(tenantPlugin);
referralEventSchema.index({ tenantId: 1, partnerId: 1, createdAt: -1 });
referralEventSchema.index({ tenantId: 1, linkId: 1, type: 1 });
referralEventSchema.index({ customerId: 1, createdAt: -1 });
// A payment is counted once, however often its webhook is retried
referralEventSchema.index({ transactionId: 1, type: 1 }, { unique: true, partialFilterExpression: { transactionId: { $type: "objectId" } } });
// ...and a refund once, however often its webhook is retried
referralEventSchema.index({ refundId: 1 }, { unique: true, partialFilterExpression: { refundId: { $type: "string" } } });

const rule = {
  type: { type: String, enum: ["percent", "fixed"], default: "percent" },
  value: { type: Number, min: 0, default: 0 }, // percent of the pre-GST amount, or rupees per payment
};

/** One per organization. The most specific reward wins: partner, then product, then the default. */
const referralSettingsSchema = new Schema(
  {
    enabled: { type: Boolean, default: false }, // rewards on; links and tracking work either way
    reward: rule,
    // "first": only the client's first payment; "recurring": every payment for `recurringMonths`
    // after their first purchase (0 = for as long as they stay)
    appliesTo: { type: String, enum: ["first", "recurring"], default: "first" },
    recurringMonths: { type: Number, min: 0, max: 120, default: 12 },
    holdDays: { type: Number, min: 0, max: 365, default: 14 }, // refund window before a reward can be paid
    tdsRate: { type: Number, min: 0, max: 30, default: 0 }, // deducted at payout (check with your CA)
    productRules: [{ _id: false, productId: { type: Schema.Types.ObjectId, ref: "product", required: true }, ...rule }],
    partnerRules: [{ _id: false, partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true }, ...rule }],
    terms: { type: String, trim: true, maxlength: 3000, default: "" }, // shown to partners
    updatedBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
  },
  { timestamps: true }
);
referralSettingsSchema.plugin(tenantPlugin);
referralSettingsSchema.index({ tenantId: 1 }, { unique: true });

const referralRewardSchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    kind: { type: String, enum: ["purchase", "refund"], required: true },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction2", required: true },
    linkId: { type: Schema.Types.ObjectId, ref: "ReferralLink", default: null },
    customerId: { type: Schema.Types.ObjectId, ref: "user", default: null },
    productId: { type: Schema.Types.ObjectId, ref: "product", default: null },
    baseAmount: { type: Number, required: true }, // pre-GST amount the reward is worked out on (negative for refunds)
    rule: { type: { type: String }, value: Number, source: String }, // "partner" | "product" | "default"
    amount: { type: Number, required: true }, // rupees (negative for refunds)
    firstPurchase: { type: Boolean, default: false },
    status: { type: String, enum: ["accrued", "paid", "reversed"], default: "accrued", index: true },
    earnedAt: { type: Date, required: true },
    availableAt: { type: Date, required: true }, // payable from here (after the hold period)
    payoutId: { type: Schema.Types.ObjectId, ref: "ReferralPayout", default: null },
    refundId: { type: String, default: null },
    reversedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
referralRewardSchema.plugin(tenantPlugin);
// A payment earns once, a refund takes back once, however often the webhook is retried
referralRewardSchema.index({ transactionId: 1, kind: 1, refundId: 1 }, { unique: true });
referralRewardSchema.index({ tenantId: 1, partnerId: 1, earnedAt: -1 });

const referralPayoutSchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    rewardIds: [{ type: Schema.Types.ObjectId, ref: "ReferralReward" }],
    gross: { type: Number, required: true },
    tdsRate: { type: Number, default: 0 },
    tds: { type: Number, default: 0 },
    net: { type: Number, required: true },
    method: { type: String, enum: ["bank_transfer", "upi", "cheque", "cash", "other", "wallet"], default: "bank_transfer" },
    reference: { type: String, required: true, maxlength: 100 },
    note: { type: String, default: null, maxlength: 500 },
    paidAt: { type: Date, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
  },
  { timestamps: true }
);
referralPayoutSchema.plugin(tenantPlugin);
referralPayoutSchema.index({ tenantId: 1, paidAt: -1 });

export const ReferralLink = mongoose.model("ReferralLink", referralLinkSchema);
export const ReferralSettings = mongoose.model("ReferralSettings", referralSettingsSchema);
export const ReferralReward = mongoose.model("ReferralReward", referralRewardSchema);
export const ReferralPayout = mongoose.model("ReferralPayout", referralPayoutSchema);
export const ReferralEvent = mongoose.model("ReferralEvent", referralEventSchema);
