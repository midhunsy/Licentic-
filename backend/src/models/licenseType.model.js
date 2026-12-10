import mongoose from "mongoose";
import { tenantPlugin, tenantFrom } from "../utils/tenantPlugin.js";
const { Schema } = mongoose;

const LicenseTypeSchema = new Schema(
  {
    name: {
      type: String,
      required: true, // Free, Pro, Enterprise
    },

    productId: {
      type: Schema.Types.ObjectId,
      ref: "product",
      required: true,
      index: true,
    },

    price: {
      amount: { type: Number, required: true },
      currency: { type: String, default: "INR" },
      billingPeriod: {
        type: String,
        enum: ["monthly"],
        default: "monthly",
      },
      priceUnit: {
        type: String,
        enum: ["per_user_per_month", "per_user_per_day"],
        default: "per_user_per_month",
      },
    },

    /**
     * CORE PART
     * featureSlug -> value
     */
    features: {
      type: Map,
      of: Schema.Types.Mixed,
      required: true,
    },

    // ✅ SIMPLIFIED: Just validity days for each duration
    // Price calculation handled by payment controller
    validityConfig: {
      monthly: { type: Number, default: 30 },
      quarterly: { type: Number, default: 90 },
      "half-yearly": { type: Number, default: 180 },
      yearly: { type: Number, default: 365 },
    },

    discountConfig: {
      monthly:        { type: Number, default: 0 },
      quarterly:      { type: Number, default: 5 },
      "half-yearly":  { type: Number, default: 10 },
      yearly:         { type: Number, default: 20 },
    },

    // A plan with one fixed length (e.g. a 7-day trial): every period, checkout and allocation
    // give exactly this many days. Null: the plan uses validityConfig per billing period.
    fixedDays: { type: Number, min: 1, max: 3650, default: null },
    // Extras a customer can buy on top of the plan, each its own limit (e.g. dashboard users):
    // price per unit for the plan's term (fixed-length plans) or per month; "included" come with the plan
    addOns: [
      {
        _id: false,
        slug: { type: String, required: true, trim: true, maxlength: 60 },
        label: { type: String, trim: true, maxlength: 60 },
        price: { type: Number, required: true, min: 0 },
        included: { type: Number, min: 0, default: 0 },
      },
    ],

    // Keep this for backward compatibility (defaults to monthly)
    validityDays: {
      type: Number,
      default: 30,
    },
  },
  { timestamps: true }
);

// ✅ Simple method to get validity days based on period
LicenseTypeSchema.methods.getValidityDays = function(period = "monthly") {
  const validPeriods = ["monthly", "quarterly", "half-yearly", "yearly"];
  
  if (!validPeriods.includes(period)) {
    throw new Error(`Invalid period: ${period}. Must be one of: ${validPeriods.join(", ")}`);
  }

  if (this.fixedDays) return this.fixedDays;
  return this.validityConfig?.[period] || this.validityDays;
};

LicenseTypeSchema.methods.getDiscount = function(period = "monthly") {
  return this.discountConfig?.[period] ?? 0;
};

LicenseTypeSchema.plugin(tenantPlugin, { resolveTenant: tenantFrom("product", "productId") });

export default mongoose.model("LicenseType", LicenseTypeSchema);


// import mongoose from "mongoose";
// const { Schema } = mongoose;

// const LicenseTypeSchema = new Schema(
//   {
//     name: { type: String, required: true }, // e.g., Enterprise, Basic

//     productId: {
//       type: Schema.Types.ObjectId,
//       ref: "product",
//       required: true,
//     },

//     price: {
//       amount: { type: Number, required: true },
//       currency: { type: String, default: "INR" },
//       billingPeriod: { type: String, default: "monthly" },
//     },

//     metrics: {
//       users: { type: Number, default: 1 },
//       storageGB: { type: Number, default: 1 },
//       apiCalls: { type: Number, default: 1000 },
//     },

//     features: [
//       {
//         type: String,
//       },
//     ],

//     validityDays: { type: Number, required: true },
//   },
//   { timestamps: true }
// );

// export default mongoose.model("LicenseType", LicenseTypeSchema);
