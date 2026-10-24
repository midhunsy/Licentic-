import mongoose from "mongoose";
import { tenantPlugin } from "../utils/tenantPlugin.js";

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      minlength: 3,
      maxlength: 100,
    },

    productId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },

    description: {
      type: String,
      default: null,
      maxlength: 500,
    },

    category: [
      {
        type: String,
        required: true,
      },
    ],

    dashboardWebhooks: [
      {
        type: String,
        default: null,
      },
    ],

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);



productSchema.plugin(tenantPlugin);

const Product = mongoose.model("product", productSchema);
export default Product;