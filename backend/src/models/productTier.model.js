import mongoose from "mongoose";

const productTierSchema = new mongoose.Schema(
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
    tiers: {
      type: Map,
      of: Number,
      default: {},
    },
  },
  { timestamps: true }
);

const ProductTier = mongoose.model("producttier", productTierSchema);
export default ProductTier;