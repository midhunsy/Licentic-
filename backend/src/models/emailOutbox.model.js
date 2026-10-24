import mongoose from "mongoose";

// Emails whose first delivery attempt failed, retried with backoff by the outbox cron.
// Bodies can hold one-time passwords, so `html` is cleared once a message is sent or given up on.
const emailOutboxSchema = new mongoose.Schema(
  {
    to: { type: String, required: true },
    subject: { type: String, required: true },
    html: { type: String, default: null },
    status: { type: String, enum: ["pending", "sending", "sent", "failed"], default: "pending" },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    lastError: { type: String, default: null },
    sentAt: { type: Date, default: null },
    // Set when the message is finished (sent or failed); a TTL index removes it a week later
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

emailOutboxSchema.index({ status: 1, nextAttemptAt: 1 });
emailOutboxSchema.index({ finishedAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

export default mongoose.models.EmailOutbox || mongoose.model("EmailOutbox", emailOutboxSchema);
