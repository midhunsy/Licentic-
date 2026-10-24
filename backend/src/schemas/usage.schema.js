import mongoose from "mongoose";

// Define a separate schema for feature usage WITHOUT _id
const featureUsagePercentagesSchema = new mongoose.Schema(
  {
    count: { type: Number, default: 0 },
    totalUsage: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 }
  },
  { 
    _id: false,  //  This prevents _id creation
    versionKey: false 
  }
);

const userAnalyticsSchema = new mongoose.Schema({
  // 📅 One document per day
  date: {
    type: Date,
    required: true,
    unique: true,
    index: true
  },

  // 👥 User activity
  totalUsers: { type: Number, default: 0 },
  activeUsers: { type: Number, default: 0 },
  inactiveUsers: { type: Number, default: 0 },

  // 🏢 Role-based distribution
  distributors: { type: Number, default: 0 },
  channelPartners: { type: Number, default: 0 },
  customers: { type: Number, default: 0 },

  // 🧠 Heartbeat stats
  heartbeat: {
    totalPings: { type: Number, default: 0 },
    uniqueActiveLicenses: { type: Number, default: 0 }
  },

  // 📊 Feature usage percentages (FIXED - no _id)
  featureUsagePercentages: {
    type: Map,
    of: featureUsagePercentagesSchema,  // ✅ Use the separate schema
    default: {}
  },

  // ⏱️ Session insights (optional but powerful)
  avgSessionDuration: { type: Number, default: 0 }, // in minutes
  peakConcurrentUsers: { type: Number, default: 0 },

  // 🕒 Metadata
  createdAt: { type: Date, default: Date.now }
});

// Add a pre-save middleware to calculate percentages AND clean _id fields
userAnalyticsSchema.pre('save', function(next) {
  // Calculate percentages for feature usage if we have data
  if (this.featureUsagePercentages && this.featureUsagePercentages.size > 0) {
    let totalUsageAcrossAllFeatures = 0;
    
    // First pass: calculate total usage across all features
    for (const [feature, data] of this.featureUsagePercentages) {
      totalUsageAcrossAllFeatures += data.count || 0;
    }
    
    // Second pass: calculate percentages AND ensure no _id fields
    for (const [feature, data] of this.featureUsagePercentages) {
      const featureData = this.featureUsagePercentages.get(feature);
      const count = featureData.count || 0;
      
      // Calculate percentage (avoid division by zero)
      const percentage = totalUsageAcrossAllFeatures > 0 
        ? parseFloat(((count / totalUsageAcrossAllFeatures) * 100).toFixed(2))
        : 0;
      
      // Create clean object without any _id field
      const cleanData = {
        count,
        totalUsage: totalUsageAcrossAllFeatures,
        percentage
      };
      
      // Remove _id if it somehow exists
      if (featureData._id) {
        delete featureData._id;
      }
      
      // Update the map entry with clean data
      this.featureUsagePercentages.set(feature, cleanData);
    }
  }
  
  next();
});

// Add a method to update feature usage
userAnalyticsSchema.methods.updateFeatureUsage = function(featureSlug, increment = 1) {
  if (!this.featureUsagePercentages) {
    this.featureUsagePercentages = new Map();
  }
  
  const currentData = this.featureUsagePercentages.get(featureSlug) || {
    count: 0,
    totalUsage: 0,
    percentage: 0
  };
  
  // Update count
  currentData.count = (currentData.count || 0) + increment;
  
  // Remove _id if it exists
  if (currentData._id) {
    delete currentData._id;
  }
  
  // Store back
  this.featureUsagePercentages.set(featureSlug, currentData);
  
  // Mark as modified to ensure save triggers pre-save middleware
  this.markModified('featureUsagePercentages');
  
  return this;
};

// Add a method to get feature usage statistics (ensuring no _id in output)
userAnalyticsSchema.methods.getFeatureStats = function() {
  const stats = {
    features: [],
    totalUsage: 0,
    topFeatures: []
  };
  
  if (this.featureUsagePercentages) {
    let totalUsage = 0;
    
    // Collect all features and calculate total
    for (const [feature, data] of this.featureUsagePercentages) {
      // Create clean data object without _id
      const cleanData = {
        count: data.count || 0,
        percentage: data.percentage || 0
      };
      
      totalUsage += cleanData.count;
      stats.features.push({
        feature,
        ...cleanData
      });
    }
    
    stats.totalUsage = totalUsage;
    
    // Sort by count to get top features
    stats.topFeatures = [...stats.features]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }
  
  return stats;
};

// Add a static method to get analytics for a date range
userAnalyticsSchema.statics.getAnalyticsByDateRange = async function(startDate, endDate) {
  const analytics = await this.find({
    date: {
      $gte: startDate,
      $lte: endDate
    }
  }).sort({ date: 1 });
  
  return analytics;
};

// Add a static method to get feature usage trends
userAnalyticsSchema.statics.getFeatureTrends = async function(featureSlug, days = 7) {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  const analytics = await this.find({
    date: { $gte: startDate, $lte: endDate }
  }).sort({ date: 1 });
  
  const trends = [];
  
  for (const day of analytics) {
    const featureData = day.featureUsagePercentages?.get(featureSlug);
    trends.push({
      date: day.date,
      count: featureData?.count || 0,
      percentage: featureData?.percentage || 0
    });
  }
  
  return trends;
};

// Add a method to clean existing _id fields from this document
userAnalyticsSchema.methods.cleanFeatureUsageIds = function() {
  if (this.featureUsagePercentages && this.featureUsagePercentages.size > 0) {
    const cleanedMap = new Map();
    
    for (const [feature, data] of this.featureUsagePercentages) {
      // Create clean object without _id
      const { _id, ...cleanData } = data;
      cleanedMap.set(feature, cleanData);
    }
    
    this.featureUsagePercentages = cleanedMap;
    this.markModified('featureUsagePercentages');
  }
  
  return this;
};

// Add a static method to clean _id from all documents
userAnalyticsSchema.statics.cleanAllFeatureUsageIds = async function() {
  const docs = await this.find({
    $or: [
      { 'featureUsagePercentages.$*._id': { $exists: true } },
      { 'featureUsagePercentages.$*.0._id': { $exists: true } }
    ]
  });
  
  let cleanedCount = 0;
  
  for (const doc of docs) {
    let needsUpdate = false;
    
    if (doc.featureUsagePercentages && doc.featureUsagePercentages.size > 0) {
      for (const [feature, data] of doc.featureUsagePercentages) {
        if (data._id) {
          // Remove _id
          delete data._id;
          doc.featureUsagePercentages.set(feature, data);
          needsUpdate = true;
        }
      }
    }
    
    if (needsUpdate) {
      doc.markModified('featureUsagePercentages');
      await doc.save();
      cleanedCount++;
    }
  }
  
  return { cleanedCount, totalDocs: docs.length };
};

export default mongoose.model("UserAnalytics", userAnalyticsSchema);



