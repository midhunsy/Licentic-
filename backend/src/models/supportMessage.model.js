import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

/** One message in a support ticket's conversation. Internal notes are never shown to the customer. */
const supportMessageSchema = new Schema(
  {
    ticketId: { type: Schema.Types.ObjectId, ref: "CustomerSupport", required: true, index: true },
    authorType: { type: String, enum: ["customer", "agent", "system"], required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "user", default: null },
    authorName: { type: String, trim: true, maxlength: 120, default: null },
    body: { type: String, trim: true, maxlength: 10000, default: "" },
    internal: { type: Boolean, default: false },
    attachments: [
      {
        _id: false,
        id: { type: Schema.Types.ObjectId, ref: "SupportAttachment" },
        name: String,
        contentType: String,
        size: Number,
      },
    ],
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
supportMessageSchema.plugin(tenantPlugin);
supportMessageSchema.index({ ticketId: 1, createdAt: 1 });

/** An image attached to a message (kept in the database; up to 3 MB each). */
const supportAttachmentSchema = new Schema(
  {
    ticketId: { type: Schema.Types.ObjectId, ref: "CustomerSupport", required: true, index: true },
    messageId: { type: Schema.Types.ObjectId, ref: "SupportMessage", default: null },
    name: { type: String, trim: true, maxlength: 150, default: "image" },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
supportAttachmentSchema.plugin(tenantPlugin);

export const SupportMessage = mongoose.model("SupportMessage", supportMessageSchema);
export const SupportAttachment = mongoose.model("SupportAttachment", supportAttachmentSchema);
