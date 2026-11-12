import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

/**
 * A partner's (or the organization's) own sales team. Activations and transfers record who sold
 * them, so the partner sees each person's numbers. They don't sign in to Licentic.
 */
const salesPersonSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "user", required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, trim: true, lowercase: true, maxlength: 200, default: null },
    phone: { type: String, trim: true, maxlength: 20, default: null },
    code: { type: String, trim: true, uppercase: true, maxlength: 30, default: null },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);
salesPersonSchema.plugin(tenantPlugin);
salesPersonSchema.index({ tenantId: 1, ownerId: 1, name: 1 });

export default mongoose.model("SalesPerson", salesPersonSchema);
