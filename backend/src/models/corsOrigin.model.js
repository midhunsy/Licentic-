import mongoose from "mongoose";

const corsOriginSchema = new mongoose.Schema(
  {
    origin: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    label: {
      type: String,
      default: null,
      maxlength: 100,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    source: {
      type: String,
      enum: ["manual", "env", "default"],
      default: "manual",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
  },
  { timestamps: true }
);

const CorsOrigin = mongoose.model("corsorigin", corsOriginSchema);
export default CorsOrigin;