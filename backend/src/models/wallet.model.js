import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;
const percent = { type: Number, min: 0, max: 100, default: 0 };

/**
 * One per organization: whether partners can hold prepaid credit, and on what terms.
 * Off until the organization turns it on, so nothing changes for existing partners.
 */
const walletSettingsSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    scope: { type: String, enum: ["all", "selected"], default: "all" }, // which partners may use a wallet
    partnerIds: [{ type: Schema.Types.ObjectId, ref: "user" }], // used when scope is "selected"
    // Discount on credit: 50 means ₹10,000 of credit costs ₹5,000 + GST
    defaultDiscount: { distributor: percent, channel_partner: percent },
    minTopUp: { type: Number, min: 1, default: 10000 }, // credit, in rupees
    topUpMultiple: { type: Number, min: 1, default: 10000 },
    reversalDays: { type: Number, min: 0, max: 90, default: 3 }, // a partner can undo an activation for this long
    lowBalance: { type: Number, min: 0, default: 5000 }, // warn the partner below this
    // Where a channel partner who works under a distributor gets credit: from that distributor
    // (transfers), or straight from the organization like everyone else
    cpFunding: { type: String, enum: ["distributor", "direct"], default: "distributor" },
    // Activating many users at once: the activation costs this much less from this many users up
    volumeTiers: [
      {
        _id: false,
        minUsers: { type: Number, min: 2, required: true },
        discount: { type: Number, min: 0, max: 90, required: true },
      },
    ],
    // Free extra months added to a license activated from a wallet, per billing cycle
    bonusMonths: {
      monthly: { type: Number, min: 0, max: 12, default: 0 },
      quarterly: { type: Number, min: 0, max: 12, default: 0 },
      "half-yearly": { type: Number, min: 0, max: 12, default: 0 },
      yearly: { type: Number, min: 0, max: 12, default: 0 },
    },
    // Per-partner exceptions: their own discount, or credit they may go below zero by
    partnerTerms: [
      {
        _id: false,
        partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true },
        discount: { type: Number, min: 0, max: 100, default: null },
        creditLimit: { type: Number, min: 0, default: 0 },
      },
    ],
    updatedBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
  },
  { timestamps: true }
);
walletSettingsSchema.plugin(tenantPlugin);
walletSettingsSchema.index({ tenantId: 1 }, { unique: true });

/** A partner's balance. Kept in paise so repeated additions can't drift. Only changed with the ledger below. */
const walletSchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true },
    partnerRole: { type: String, enum: ["distributor", "channel_partner"], required: true },
    balancePaise: { type: Number, default: 0 },
    lowBalanceNotifiedAt: { type: Date, default: null },
    // A channel partner's discount on credit from their distributor, set by that distributor
    // (null: the organization's channel-partner rate, never above the distributor's own)
    discountFromDistributor: { type: Number, min: 0, max: 100, default: null },
  },
  { timestamps: true }
);
walletSchema.plugin(tenantPlugin);
walletSchema.index({ tenantId: 1, partnerId: 1 }, { unique: true });

/** One line of a wallet's statement. Lines are never edited: a mistake is corrected by a new line. */
const walletEntrySchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true },
    type: {
      type: String,
      enum: ["topup", "activation", "renewal", "upgrade", "seats", "reversal", "margin", "referral", "adjustment", "refund", "transfer_out", "transfer_in", "transfer_back"],
      required: true,
    },
    amount: { type: Number, required: true }, // credit in rupees: + added, - spent
    balanceAfter: { type: Number, required: true },
    key: { type: String, required: true }, // what this line is for; the same thing can't post twice
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction2", default: null }, // top-ups
    payoutId: { type: Schema.Types.ObjectId, ref: "CommissionPayout", default: null }, // margin from commissions
    licenseId: { type: Schema.Types.ObjectId, ref: "License", default: null },
    customerId: { type: Schema.Types.ObjectId, ref: "user", default: null },
    productId: { type: Schema.Types.ObjectId, ref: "product", default: null },
    planName: { type: String, default: null },
    billingCycle: { type: String, default: null },
    reference: { type: String, default: null }, // bank reference, Razorpay payment id
    note: { type: String, default: null },
    reversedAt: { type: Date, default: null }, // this activation was undone
    reversalOf: { type: Schema.Types.ObjectId, ref: "WalletEntry", default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "user", default: null },

    // Who sold it (the partner's own sales team) and how many users it covers
    salesPersonId: { type: Schema.Types.ObjectId, ref: "SalesPerson", default: null },
    users: { type: Number, default: null },
    // A renewal made before the old license ended (true) or after (false)
    renewedBeforeExpiry: { type: Boolean, default: null },

    // Credit moved from a distributor to one of their channel partners (both sides carry it)
    counterpartyId: { type: Schema.Types.ObjectId, ref: "user", default: null },
    transferId: { type: String, default: null },
    transfer: {
      discount: { type: Number, default: null }, // the channel partner's discount from the distributor
      price: { type: Number, default: null }, // what the channel partner pays the distributor, before GST
      gst: { type: Number, default: null },
      margin: { type: Number, default: null }, // the distributor's margin on it
      paidAt: { type: Date, default: null }, // the channel partner has paid the distributor
      paidReference: { type: String, default: null },
      takenBackAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);
walletEntrySchema.plugin(tenantPlugin);
walletEntrySchema.index({ tenantId: 1, key: 1 }, { unique: true });
walletEntrySchema.index({ tenantId: 1, partnerId: 1, createdAt: -1 });
walletEntrySchema.index({ tenantId: 1, transferId: 1 });

export const WalletSettings = mongoose.model("WalletSettings", walletSettingsSchema);
export const Wallet = mongoose.model("Wallet", walletSchema);
export const WalletEntry = mongoose.model("WalletEntry", walletEntrySchema);
