import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

// Append-only record of who changed what. There are no update or delete routes,
// and the model refuses updates and deletes in code.
const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
    actorRole: { type: String, default: null }, // or "integration" / "system"
    action: { type: String, required: true, index: true }, // e.g. "license.allocate"
    entityType: { type: String, required: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: null },
    ip: { type: String, default: null },
    requestId: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ tenantId: 1, createdAt: -1 });

const refuse = () => {
  throw new Error("Audit log entries are immutable");
};
for (const op of ["updateOne", "updateMany", "findOneAndUpdate", "replaceOne", "deleteOne", "deleteMany", "findOneAndDelete"]) {
  auditLogSchema.pre(op, refuse);
}

auditLogSchema.plugin(tenantPlugin);

export default mongoose.model("AuditLog", auditLogSchema);
