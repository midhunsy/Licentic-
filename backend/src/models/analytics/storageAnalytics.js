import mongoose from "mongoose";

const storageSnapshotSchema = new mongoose.Schema({
  timestamp: { type: Date, default: Date.now },

  // aggregated system-wide storage usage
  totalUsedGB: Number,
  totalLimitGB: Number,

  // top consumers at that moment
  topConsumers: [
    {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "user" },
      usedGB: Number,
      limitGB: Number
    }
  ]
});

export default mongoose.model("StorageSnapshot", storageSnapshotSchema);
