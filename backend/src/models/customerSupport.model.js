import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

const CustomerSupportSchema = new Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    phoneNumber: {
      type: String,
      trim: true,
    },

    companyName: {
      type: String,
      trim: true,
    },

    inquiryType: {
      type: String,
      enum: [
        "TECHNICAL_SUPPORT",
        "SALES_INQUIRY",
        "BILLING_QUESTION",
        "DEMO_REQUEST",
        "FEATURE_REQUEST",
        "BUG_REPORT",
        "ENTERPRISE_CUSTOM_PLAN",
        "OTHER",
      ],
      required: true,
    },

    subject: {
    type: String,
    required: true,
    trim: true,
    },

    message: {
      type: String,
      required: true,
    },

    source: {
    type: String,
    // LICENTIC: the licentic.org contact form (goes to the default organization)
    enum: ["CALLIFO", "WORKEYE", "TALLY", "MEETHUB", "GEOTRACK","INTRO_INDIAMART","HRMS", "LICENTIC", "OTHER"],
    required: true,
  },

    status: {
      type: String,
      enum: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"],
      default: "OPEN",
    },
  },
  { timestamps: true }
);

CustomerSupportSchema.plugin(tenantPlugin);

export default mongoose.model("CustomerSupport", CustomerSupportSchema);