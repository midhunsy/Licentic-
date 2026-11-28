import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

/**
 * A support ticket (help desk). Raised from a product's website (form or widget), from inside a
 * product (API v1 with the organization's key), by a signed-in customer in their portal, by the
 * organization on a customer's behalf, or from licentic.org's contact form. The conversation is in
 * SupportMessage; images in SupportAttachment. See services/support.service.js.
 *
 * Stages: OPEN -> IN_PROGRESS -> WAITING_ON_CUSTOMER -> RESOLVED -> CLOSED (a customer reply
 * reopens a ticket that is waiting or resolved).
 */
export const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_ON_CUSTOMER", "RESOLVED", "CLOSED"];
export const TICKET_PRIORITIES = ["low", "normal", "high", "urgent"];
export const TICKET_CATEGORIES = [
  "TECHNICAL_SUPPORT",
  "BUG_REPORT",
  "BILLING_QUESTION",
  "FEATURE_REQUEST",
  "SALES_INQUIRY",
  "DEMO_REQUEST",
  "ENTERPRISE_CUSTOM_PLAN",
  "OTHER",
];
export const TICKET_CHANNELS = ["website", "widget", "app", "portal", "dashboard", "email"];

const CustomerSupportSchema = new Schema(
  {
    // Per organization, from 1001: what customers quote ("#1042")
    number: { type: Number, default: null },

    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 200 },
    phoneNumber: { type: String, trim: true, maxlength: 30 },
    companyName: { type: String, trim: true, maxlength: 150 },

    inquiryType: { type: String, enum: TICKET_CATEGORIES, default: "TECHNICAL_SUPPORT" },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    // The first message, as sent (the conversation is in SupportMessage)
    message: { type: String, required: true, maxlength: 10000 },

    // Older tickets name the product by this label; new ones also carry productId
    source: {
      type: String,
      enum: ["CALLIFO", "WORKEYE", "TALLY", "MEETHUB", "GEOTRACK", "INTRO_INDIAMART", "HRMS", "LICENTIC", "OTHER"],
      default: "OTHER",
    },
    productId: { type: Schema.Types.ObjectId, ref: "product", default: null },
    licenseId: { type: Schema.Types.ObjectId, ref: "License", default: null },
    customerId: { type: Schema.Types.ObjectId, ref: "user", default: null, index: true },
    channel: { type: String, enum: TICKET_CHANNELS, default: "website" },
    // The sender's own id (an app's ticket id): sending it again returns this ticket
    externalId: { type: String, trim: true, maxlength: 100, default: null },

    status: { type: String, enum: TICKET_STATUSES, default: "OPEN" },
    priority: { type: String, enum: TICKET_PRIORITIES, default: "normal" },
    assignedTo: { type: Schema.Types.ObjectId, ref: "user", default: null },

    // The private link the customer follows the ticket with (no account needed)
    accessToken: { type: String, default: null, select: false },

    messageCount: { type: Number, default: 0 },
    lastMessageAt: { type: Date, default: null },
    lastCustomerMessageAt: { type: Date, default: null },
    lastAgentMessageAt: { type: Date, default: null },
    firstResponseAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },

    // What the customer thought of the help they got (after it's resolved)
    rating: {
      score: { type: Number, min: 1, max: 5, default: null },
      comment: { type: String, trim: true, maxlength: 2000, default: null },
      at: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

CustomerSupportSchema.plugin(tenantPlugin);
CustomerSupportSchema.index({ tenantId: 1, number: 1 }, { unique: true, partialFilterExpression: { number: { $type: "number" } } });
CustomerSupportSchema.index({ tenantId: 1, status: 1, lastMessageAt: -1 });
CustomerSupportSchema.index({ tenantId: 1, email: 1, createdAt: -1 });
CustomerSupportSchema.index({ accessToken: 1 }, { unique: true, partialFilterExpression: { accessToken: { $type: "string" } } });
CustomerSupportSchema.index(
  { tenantId: 1, productId: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: "string" } } }
);

export default mongoose.model("CustomerSupport", CustomerSupportSchema);
