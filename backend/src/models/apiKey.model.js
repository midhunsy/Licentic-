import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

// Server-to-server key for a product app. Only a SHA-256 hash is stored; the
// plaintext is shown once at creation.
const apiKeySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    prefix: { type: String, required: true }, // first characters, to recognise a key in lists and logs
    keyHash: { type: String, required: true, unique: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "product", default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "user" },
    lastUsedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.keyHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

apiKeySchema.plugin(tenantPlugin);

export default mongoose.model("ApiKey", apiKeySchema);
