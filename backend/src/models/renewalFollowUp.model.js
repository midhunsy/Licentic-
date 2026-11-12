import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const { Schema } = mongoose;

/** A partner's note on a customer license that is due for renewal: when to call, what was said. */
const renewalFollowUpSchema = new Schema(
  {
    partnerId: { type: Schema.Types.ObjectId, ref: "user", required: true },
    licenseId: { type: Schema.Types.ObjectId, ref: "License", required: true },
    followUpAt: { type: Date, default: null },
    note: { type: String, trim: true, maxlength: 500, default: null },
    salesPersonId: { type: Schema.Types.ObjectId, ref: "SalesPerson", default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "user", default: null },
  },
  { timestamps: true }
);
renewalFollowUpSchema.plugin(tenantPlugin);
renewalFollowUpSchema.index({ tenantId: 1, partnerId: 1, licenseId: 1 }, { unique: true });

export default mongoose.model("RenewalFollowUp", renewalFollowUpSchema);
