import mongoose from "mongoose";

export const validateUserUpgradeRequest = (req, res, next) => {
  const { licenseId, newUserLimit, email } = req.body;
  
  const errors = [];
  
  // ✅ Validate licenseId
  if (!licenseId || !mongoose.isValidObjectId(licenseId)) {
    errors.push("Invalid licenseId format");
  }
  
  // ✅ Validate email
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push("Valid email is required");
  }
  
  // ✅ Validate newUserLimit
  if (!newUserLimit || parseInt(newUserLimit) < 2) {
    errors.push("New user limit must be at least 2");
  }
  
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors
    });
  }
  
  next();
};