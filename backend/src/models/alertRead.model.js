import mongoose from "mongoose";

const alertReadSchema = new mongoose.Schema(
  {
    licenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "License",
      required: true,
    },
    readBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    readAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Compound index to prevent duplicate reads
alertReadSchema.index({ licenseId: true, readBy: true }, { unique: true });

const AlertRead = mongoose.model("AlertRead", alertReadSchema);
export default AlertRead;