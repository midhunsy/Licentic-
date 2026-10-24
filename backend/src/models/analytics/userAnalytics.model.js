import mongoose from "mongoose";

// One document per day (date = local midnight), shared by the nightly user
// snapshot and the heartbeat counters.
const userAnalyticsSchema = new mongoose.Schema({
  date: { type: Date, default: Date.now, unique: true },

  totalUsers: Number,
  activeUsers: Number,
  inactiveUsers: Number,

  // extra if needed later
  distributors: Number,
  channelPartners: Number,
  customers: Number,

  // Written by the heartbeat service
  heartbeat: {
    totalPings: { type: Number, default: 0 },
  },
  featureUsage: { type: Map, of: Number, default: {} },
});

export default mongoose.model("UserAnalytics", userAnalyticsSchema);
