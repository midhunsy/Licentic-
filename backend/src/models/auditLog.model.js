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
    // Who may read this entry besides the organization and platform admin: the people it is
    // about and the partners above them (a distributor sees their channel partners and
    // customers, a channel partner their customers, a customer their own account)
    visibleTo: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
    entityLabel: { type: String, default: null }, // license key, person, product… at the time
    outcome: { type: String, enum: ["success", "failed"], default: "success" },
    statusCode: { type: Number, default: null },
    route: { type: String, default: null }, // "PATCH /api/customer-support/:id"
    userAgent: { type: String, default: null },
    // "action": written by the feature itself; "request": captured automatically for a
    // change no feature described (so nothing goes untracked)
    source: { type: String, enum: ["action", "request"], default: "action" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ tenantId: 1, createdAt: -1 });
auditLogSchema.index({ tenantId: 1, visibleTo: 1, createdAt: -1 });
auditLogSchema.index({ tenantId: 1, actorId: 1, createdAt: -1 });

const refuse = () => {
  throw new Error("Audit log entries are immutable");
};
for (const op of ["updateOne", "updateMany", "findOneAndUpdate", "replaceOne", "deleteOne", "deleteMany", "findOneAndDelete"]) {
  auditLogSchema.pre(op, refuse);
}

auditLogSchema.plugin(tenantPlugin);

export default mongoose.model("AuditLog", auditLogSchema);
