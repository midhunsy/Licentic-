import mongoose from "mongoose";
import { tenantPlugin, tenantFrom } from "../utils/tenantPlugin.js";

const featureMetaSchema = new mongoose.Schema(
  {
    featureSlug: { type: String, required: true },
    displayName: { type: String, required: true },
    featureType: { type: String, enum: ["boolean", "limit"], required: true },
    unit: { type: String, default: null },
    description: { type: String, default: null },
    uiTemplate: { type: String, default: null },
  },
  { _id: false }
);

const featureRegistrySchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "product",
      required: true,
      unique: true,
    },
    productName: {
      type: String,
      required: true,
    },
    features: [featureMetaSchema],
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

featureRegistrySchema.plugin(tenantPlugin, { resolveTenant: tenantFrom("product", "productId") });

const FeatureRegistry = mongoose.model("featureregistry", featureRegistrySchema);
export default FeatureRegistry;