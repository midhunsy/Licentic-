import mongoose from "mongoose";

// A tenant: one company (software vendor) and everything it owns — products,
// plans, license pools, partners, customers and payments.
const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    status: { type: String, enum: ["active", "suspended"], default: "active" },

    // Existing single-tenant data is migrated into the default organization
    isDefault: { type: Boolean, default: false },

    // GST invoicing details (supplier side)
    legalName: { type: String, default: null },
    gstin: { type: String, default: null, uppercase: true, trim: true },
    stateCode: { type: String, default: null }, // 2-digit GST state code, e.g. "27" for Maharashtra
    address: { type: String, default: null },
    invoicePrefix: { type: String, default: "INV", uppercase: true, trim: true },
  },
  { timestamps: true }
);

export default mongoose.model("Organization", organizationSchema);
