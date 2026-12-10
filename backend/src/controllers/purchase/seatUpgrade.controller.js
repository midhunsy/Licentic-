// Buying extra user seats on an active license
import ApiError from "../../utils/ApiError.js";
import sendResponse from "../../utils/ApiResponse.js";
import userModel from "../../models/user.model.js";
import Transaction from "../../models/transaction.model.js";
import mongoose from "mongoose";
import licenseModel from "../../models/license.model.js";
import catchAsync from "../../utils/catchAsync.js";
import logger from "../../config/logger.config.js";
import { normalizeToMonthlyPrice } from "../../utils/pricingCalculator.js";

// ✅ Helper function to extract user limit from license features
const getUserLimitFromLicense = (license) => {
  if (!license) return 1;
  
  // ✅ PRIORITY 1: Check maxLimits first (user-specific upgrades)
  if (license.maxLimits) {
    const limits = license.maxLimits instanceof Map
      ? Object.fromEntries(license.maxLimits)
      : license.maxLimits;
    
    const userLimit = limits['user-limit'] || limits['users'] || limits['user'];
    if (userLimit != null) return Number(userLimit);
  }
  
  // ✅ PRIORITY 2: Fall back to license type features (original plan)
  if (!license?.licenseTypeId?.features) return 1;
  
  const features = license.licenseTypeId.features instanceof Map
    ? Object.fromEntries(license.licenseTypeId.features)
    : license.licenseTypeId.features;

  return features['user-limit'] || 
         features['users'] || 
         features['user'] || 
         1;
};

// CALCULATE USER LIMIT UPGRADE PRICING
export const calculateUserLimitUpgrade = catchAsync(async (req, res, next) => {
  const { licenseId, newUserLimit, email } = req.body;

  const parsedUserLimit = parseInt(newUserLimit);

  logger.info("Calculating user upgrade pricing", { email, licenseId, newUserLimit: parsedUserLimit });

  // ==========================================
  // FIND USER (via owning license to stay project-scoped)
  // ==========================================
  const license = await licenseModel
    .findOne({
      _id: licenseId,
      status: "active"
    })
    .populate("licenseTypeId")
    .populate("productId");

  if (!license) {
    throw new ApiError(
      404,
      "Active license not found for this user. Please check the license ID or ensure the license is active."
    );
  }

  const user = await userModel.findById(license.ownerUserId);
  if (!user) {
    throw new ApiError(404, `No user found for license: ${licenseId}`);
  }

  logger.info("License found", { licenseId: license._id, product: license.productId?.name, type: license.licenseTypeId?.name });

  // ==========================================
  // GET CURRENT USER LIMIT
  // ==========================================
  const currentUserLimit = getUserLimitFromLicense(license);

  console.log("📊 Current User Limit:", currentUserLimit);
  console.log("📊 New User Limit:", parsedUserLimit);

  // ==========================================
  // VALIDATION: Must be an upgrade (not downgrade)
  // ==========================================
  if (parsedUserLimit <= currentUserLimit) {
    throw new ApiError(
      400,
      `New user limit (${parsedUserLimit}) must be greater than current limit (${currentUserLimit}). Downgrades are not supported.`
    );
  }

  const additionalUsers = parsedUserLimit - currentUserLimit;

  // ✅ VALIDATION: Reasonable increment check
  const MAX_INCREMENT = 100; // Max users to add at once
  if (additionalUsers > MAX_INCREMENT) {
    throw new ApiError(
      400,
      `You can add a maximum of ${MAX_INCREMENT} users at once. You're trying to add ${additionalUsers} users. Please contact support@example.com for larger upgrades.`
    );
  }

  console.log("➕ Additional Users:", additionalUsers);

  // ==========================================
  // CALCULATE REMAINING DAYS & PRICING
  // ✅ USING EXACT SAME LOGIC AS initiateUserLimitUpgrade
  // ==========================================
  const pricePerUser = license.licenseTypeId.price.amount;
  const priceUnit = license.licenseTypeId.price.priceUnit || "per_user_per_month";
  // a fixed-length plan's price is for its whole term (e.g. 365 days), not per month
  const normalizedPricePerUser = license.licenseTypeId.fixedDays
    ? (pricePerUser / license.licenseTypeId.fixedDays) * 30
    : normalizeToMonthlyPrice(pricePerUser, priceUnit);

  // ✅ VALIDATION: Price must be valid
  if (!pricePerUser || pricePerUser <= 0) {
    throw new ApiError(
      500,
      "Invalid pricing configuration. Please contact support."
    );
  }

  const now = new Date();
  const endDate = new Date(license.endDate);
  const startDate = new Date(license.startDate);
  
  const totalDays = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
  const remainingDays = Math.ceil((endDate - now) / (1000 * 60 * 60 * 24));

  console.log("📅 License Period:", {
    startDate: startDate.toDateString(),
    endDate: endDate.toDateString(),
    totalDays,
    remainingDays
  });

  // ✅ VALIDATION: License must not be expired
  if (remainingDays <= 0) {
    throw new ApiError(
      400, 
      `License has expired on ${endDate.toDateString()}. Please renew your license before upgrading user limit.`
    );
  }

  // ✅ WARNING: Very short remaining period
  if (remainingDays < 7) {
    console.log("⚠️ WARNING: License expires in less than 7 days");
  }

  console.log("💵 Price per User (raw):", pricePerUser, "| Unit:", priceUnit);
  console.log("💵 Price per User (normalized/month):", normalizedPricePerUser);

  // ✅ EXACT SAME CALCULATION AS initiateUserLimitUpgrade (lines 913-920)
  const fullPeriodCostPerUser = normalizedPricePerUser * (totalDays / 30);
  const proratedCostPerUser = (fullPeriodCostPerUser / totalDays) * remainingDays;
  const rawSubtotal = Number((proratedCostPerUser * additionalUsers).toFixed(2));
  const subtotal = Math.max(rawSubtotal, 1);
  const gst = Number((subtotal * 0.18).toFixed(2));
  const rawTotal = Number((subtotal + gst).toFixed(2));
  const total = Math.max(rawTotal, 1);

  logger.info("Pricing breakdown", {
    fullPeriodCostPerUser: fullPeriodCostPerUser.toFixed(2),
    proratedCostPerUser: proratedCostPerUser.toFixed(2),
    subtotal,
    gst,
    total
  });

  // ✅ VALIDATION: Ensure amounts are valid
  if (isNaN(total) || total <= 0) {
    throw new ApiError(
      500,
      "Pricing calculation error. Please contact support."
    );
  }

  console.log("✅ ============ CALCULATION COMPLETE ============\n");

  // ==========================================
  // RETURN CALCULATION
  // ==========================================
  sendResponse(res, 200, "User limit upgrade pricing calculated successfully", {
    currentUserLimit,
    newUserLimit: parsedUserLimit,
    additionalUsers,
    pricePerUser: normalizedPricePerUser,
    remainingDays,
    totalDays,
    pricing: {
      subtotal,
      gst,
      total,
      breakdown: {
        fullPeriodCostPerUser: Number(fullPeriodCostPerUser.toFixed(2)),
        proratedCostPerUser: Number(proratedCostPerUser.toFixed(2)),
        calculationMethod: "Pro-rated based on remaining license period"
      }
    },
    licenseDetails: {
      licenseId: license._id,
      productName: license.productId?.name,
      planName: license.licenseTypeId?.name,
      billingPeriod: license.billingPeriod,
      startDate: license.startDate,
      expiryDate: license.endDate,
      status: license.status
    },
    warnings: remainingDays < 7 ? [
      `Your license expires in ${remainingDays} days. Consider renewing soon.`
    ] : []
  });
});

// INITIATE USER LIMIT UPGRADE TRANSACTION
export const initiateUserLimitUpgrade = catchAsync(async (req, res, next) => {
  const { licenseId, newUserLimit, email } = req.body;

  const parsedUserLimit = parseInt(newUserLimit);

  if (!parsedUserLimit || isNaN(parsedUserLimit) || parsedUserLimit < 1) {
    throw new ApiError(400, "Invalid newUserLimit. Must be a positive integer.");
  }

  logger.info("Initiating user upgrade transaction", { email, licenseId, newUserLimit: parsedUserLimit });

  // ==========================================
  // FIND OWNING LICENSE FIRST (project-scoped user resolution)
  // ==========================================
  const owningLicense = await licenseModel
    .findOne({ _id: licenseId, status: "active" })
    .select("ownerUserId status")
    .lean();

  const user = await userModel.findById(owningLicense?.ownerUserId);
  if (!user) {
    throw new ApiError(404, `No user found for license: ${licenseId}`);
  }

  logger.info("User found", { userId: user._id });

  // ==========================================
  // ✅ CHECK FOR EXISTING PENDING UPGRADES
  // ==========================================
  const existingPendingUpgrade = await Transaction.findOne({
    userId: user._id,
    licenseId: licenseId,
    transactionType: "USER_LIMIT_UPGRADE",
    status: { $in: ["PENDING", "PROCESSING", "PAYMENT_VERIFIED"] },
  });

  if (existingPendingUpgrade) {
    // ✅ CHECK TRANSACTION AGE (Auto-cancel if > 24 hours old)
    const transactionAge = Date.now() - new Date(existingPendingUpgrade.createdAt).getTime();
    const MAX_PENDING_AGE = 24 * 60 * 60 * 1000; // 24 hours
    
    if (transactionAge > MAX_PENDING_AGE) {
      logger.info("Existing pending upgrade is too old, auto-cancelling", {
        transactionId: existingPendingUpgrade._id,
        ageHours: Math.floor(transactionAge / (60 * 60 * 1000))
      });
      
      existingPendingUpgrade.status = "CANCELLED";
      existingPendingUpgrade.failureReason = "Transaction expired (>24 hours old)";
      await existingPendingUpgrade.save();
      
      console.log("✅ Old transaction cancelled due to age, creating new one");
      // Fall through to create new transaction
    } else {
      logger.info("Found existing pending upgrade", { 
        transactionId: existingPendingUpgrade._id,
        existingUserLimit: existingPendingUpgrade.upgradeMetadata.newUserLimit,
        requestedUserLimit: parsedUserLimit,
        ageMinutes: Math.floor(transactionAge / (60 * 1000))
      });

      // ✅ CHECK IF REQUESTED UPGRADE MATCHES EXISTING ONE
      if (existingPendingUpgrade.upgradeMetadata.newUserLimit === parsedUserLimit) {
        // ✅ SAME UPGRADE - VALIDATE LICENSE BEFORE RETURNING
        logger.info("Same upgrade requested, validating license state");

        const license = await licenseModel
          .findById(licenseId)
          .populate("licenseTypeId")
          .populate("productId");

        if (!license) {
          // License deleted - cancel transaction
          existingPendingUpgrade.status = "CANCELLED";
          existingPendingUpgrade.failureReason = "License not found";
          await existingPendingUpgrade.save();
          
          throw new ApiError(404, "License not found");
        }

        // ✅ VALIDATE LICENSE STATUS
        if (license.status !== "active") {
          existingPendingUpgrade.status = "CANCELLED";
          existingPendingUpgrade.failureReason = `License is ${license.status}, not active`;
          await existingPendingUpgrade.save();
          
          throw new ApiError(400, `License is ${license.status}. Cannot proceed with upgrade.`);
        }

        // ✅ CHECK FOR STALE UPGRADE (already applied by another process)
        const currentLiveLimit = license.maxLimits instanceof Map
          ? (license.maxLimits.get('user-limit') || license.maxLimits.get('users') || 1)
          : (license.maxLimits?.['user-limit'] || license.maxLimits?.['users'] || 1);

        if (existingPendingUpgrade.upgradeMetadata.newUserLimit <= currentLiveLimit) {
          existingPendingUpgrade.status = "CANCELLED";
          existingPendingUpgrade.failureReason = `User limit already upgraded to ${currentLiveLimit}`;
          await existingPendingUpgrade.save();
          
          logger.warn("Upgrade already applied", {
            requestedLimit: existingPendingUpgrade.upgradeMetadata.newUserLimit,
            currentLimit: currentLiveLimit
          });
          
          throw new ApiError(400, `User limit is already ${currentLiveLimit}. This upgrade is no longer needed.`);
        }

        // ✅ EVERYTHING VALID - RETURN EXISTING TRANSACTION
        logger.info("Returning existing matching upgrade transaction", {
          transactionId: existingPendingUpgrade._id
        });

        const remainingDays = Math.ceil((new Date(license.endDate) - new Date()) / (1000 * 60 * 60 * 24));
        
        console.log("✅ Returning existing pending upgrade transaction");

        return res.status(200).json({
          success: true,
          message: "Resuming existing upgrade transaction",
          existingTransaction: true,
          transactionId: existingPendingUpgrade._id.toString(),
          data: {
            transactionId: existingPendingUpgrade._id.toString(),
            currentUserLimit: existingPendingUpgrade.upgradeMetadata.currentUserLimit,
            newUserLimit: existingPendingUpgrade.upgradeMetadata.newUserLimit,
            additionalUsers: existingPendingUpgrade.upgradeMetadata.additionalUsers,
            pricing: {
              subtotal: existingPendingUpgrade.subtotal,
              gst: existingPendingUpgrade.gstAmount,
              total: existingPendingUpgrade.amount,
              currency: "INR",
              breakdown: {
                pricePerUser: normalizeToMonthlyPrice(
                  license.licenseTypeId.price.amount,
                  license.licenseTypeId.price.priceUnit || "per_user_per_month"
                ),
                proratedCostPerUser: existingPendingUpgrade.upgradeMetadata.proratedCostPerUser,
                calculationMethod: "Pro-rated based on remaining license period"
              }
            },
            licenseDetails: {
              licenseId: license._id,
              productName: license.productId?.name,
              planName: license.licenseTypeId?.name,
              remainingDays,
              expiryDate: license.endDate
            },
            nextStep: {
              action: "Create Razorpay payment order",
              endpoint: "POST /api/payment/create-order-user-upgrade",
              payload: {
                transactionId: existingPendingUpgrade._id.toString()
              }
            }
          }
        });
      } else {
        // ✅ DIFFERENT UPGRADE - User changed their mind about the user limit
        logger.info("User changed upgrade amount, cancelling old transaction", {
          oldUserLimit: existingPendingUpgrade.upgradeMetadata.newUserLimit,
          newUserLimit: parsedUserLimit,
          oldTransactionId: existingPendingUpgrade._id
        });

        existingPendingUpgrade.status = "CANCELLED";
        existingPendingUpgrade.failureReason = `User requested different upgrade amount (changed from ${existingPendingUpgrade.upgradeMetadata.newUserLimit} to ${parsedUserLimit} users)`;
        await existingPendingUpgrade.save();

        logger.info("Old transaction cancelled, proceeding to create new one");
        
        // Continue to create new transaction below...
      }
    }
  }

  console.log("✅ No matching pending upgrades found, creating new transaction");

  // ==========================================
  // FETCH AND VALIDATE LICENSE
  // ==========================================
  const license = await licenseModel
    .findOne({
      _id: licenseId,
      ownerUserId: user._id,
      status: "active"
    })
    .populate("licenseTypeId")
    .populate("productId");

  if (!license) {
    throw new ApiError(
      404,
      "Active license not found. Please check the license ID or ensure the license is active."
    );
  }

  logger.info("License found", { licenseId: license._id, product: license.productId?.name, type: license.licenseTypeId?.name });

  // ==========================================
  // GET CURRENT USER LIMIT
  // ==========================================
  const currentUserLimit = getUserLimitFromLicense(license);

  console.log("📊 Current User Limit:", currentUserLimit);
  console.log("📊 New User Limit:", parsedUserLimit);

  // ==========================================
  // VALIDATION: Must be an upgrade
  // ==========================================
  if (parsedUserLimit <= currentUserLimit) {
    throw new ApiError(
      400,
      `New user limit (${parsedUserLimit}) must be greater than current limit (${currentUserLimit}). Downgrades are not supported.`
    );
  }

  const additionalUsers = parsedUserLimit - currentUserLimit;

  // ✅ VALIDATION: Reasonable increment check
  const MAX_INCREMENT = 100;
  if (additionalUsers > MAX_INCREMENT) {
    throw new ApiError(
      400,
      `You can add a maximum of ${MAX_INCREMENT} users at once. You're trying to add ${additionalUsers} users. Please contact support for larger upgrades.`
    );
  }

  console.log("➕ Additional Users:", additionalUsers);

  // ==========================================
  // CALCULATE REMAINING DAYS & PRICING
  // ==========================================
  const pricePerUser = license.licenseTypeId.price.amount;
  const priceUnit = license.licenseTypeId.price.priceUnit || "per_user_per_month";
  // a fixed-length plan's price is for its whole term (e.g. 365 days), not per month
  const normalizedPricePerUser = license.licenseTypeId.fixedDays
    ? (pricePerUser / license.licenseTypeId.fixedDays) * 30
    : normalizeToMonthlyPrice(pricePerUser, priceUnit);

  // ✅ VALIDATION: Price must be valid
  if (!pricePerUser || pricePerUser <= 0) {
    throw new ApiError(
      500,
      "Invalid pricing configuration. Please contact support."
    );
  }

  const now = new Date();
  const endDate = new Date(license.endDate);
  const startDate = new Date(license.startDate);
  
  const totalDays = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
  const remainingDays = Math.ceil((endDate - now) / (1000 * 60 * 60 * 24));

  console.log("📅 License Period:", {
    startDate: startDate.toDateString(),
    endDate: endDate.toDateString(),
    totalDays,
    remainingDays
  });

  // ✅ VALIDATION: License must not be expired
  if (remainingDays <= 0) {
    throw new ApiError(
      400,
      `License has expired on ${endDate.toDateString()}. Please renew your license before upgrading.`
    );
  }

  // Calculate pro-rated pricing
  const fullPeriodCostPerUser = normalizedPricePerUser * (totalDays / 30);
  const proratedCostPerUser = (fullPeriodCostPerUser / totalDays) * remainingDays;
  const rawSubtotal = Number((proratedCostPerUser * additionalUsers).toFixed(2));
  const subtotal = Math.max(rawSubtotal, 1);
  const gst = Number((subtotal * 0.18).toFixed(2));
  const rawTotal = Number((subtotal + gst).toFixed(2));
  const total = Math.max(rawTotal, 1);

  console.log("💰 Pricing:", {
    pricePerUser: normalizedPricePerUser,
    proratedCostPerUser: proratedCostPerUser.toFixed(2),
    subtotal,
    gst,
    total
  });

  // ✅ VALIDATION: Ensure amounts are valid
  if (isNaN(total) || total <= 0) {
    throw new ApiError(
      500,
      "Pricing calculation error. Please contact support."
    );
  }

  // ==========================================
  // CREATE PENDING TRANSACTION
  // ==========================================
  try {
    const transaction = await Transaction.create({
      userId: user._id,
      licenseId: license._id,
      licenseTypeId: license.licenseTypeId._id,
      
      transactionType: "USER_LIMIT_UPGRADE",
      
      subtotal: subtotal,
      gstAmount: gst,
      amount: total,
      currency: "INR",
      
      status: "PENDING",
      
      upgradeMetadata: {
        currentUserLimit,
        newUserLimit: parsedUserLimit,
        additionalUsers,
        remainingDays,
        proratedCostPerUser: Number(proratedCostPerUser.toFixed(2)),
      },

      // Add invoice details for reference
      invoiceDate: new Date(),
    });

    logger.info("Upgrade transaction created", { transactionId: transaction._id });

    // ==========================================
    // RETURN SUCCESS RESPONSE (DIRECT JSON)
    // ==========================================
    return res.status(201).json({
      success: true,
      message: "User limit upgrade transaction initiated successfully",
      existingTransaction: false, // ✅ Flag to indicate this is a NEW transaction
      transactionId: transaction._id.toString(),
      data: {
        transactionId: transaction._id.toString(),
        currentUserLimit,
        newUserLimit: parsedUserLimit,
        additionalUsers,
        pricing: {
          subtotal,
          gst,
          total,
          currency: "INR",
          breakdown: {
            pricePerUser: normalizedPricePerUser,
            proratedCostPerUser: Number(proratedCostPerUser.toFixed(2)),
            calculationMethod: "Pro-rated based on remaining license period"
          }
        },
        licenseDetails: {
          licenseId: license._id,
          productName: license.productId?.name,
          planName: license.licenseTypeId?.name,
          remainingDays,
          expiryDate: license.endDate
        },
        nextStep: {
          action: "Create Razorpay payment order",
          endpoint: "POST /api/payment/create-order-user-upgrade",
          payload: {
            transactionId: transaction._id.toString()
          }
        }
      }
    });
  } catch (error) {
    // Handle duplicate transaction errors or other DB errors
    if (error.code === 11000) {
      throw new ApiError(
        409,
        "A transaction with this order ID already exists. Please try again."
      );
    }
    
    logger.error("Transaction creation failed", { error: error.message });
    throw new ApiError(
      500,
      "Failed to create upgrade transaction. Please try again or contact support."
    );
  }
});

// CANCEL PENDING UPGRADE TRANSACTION (called when user dismisses payment modal)
export const cancelUpgradeTransaction = catchAsync(async (req, res, next) => {
  const { transactionId } = req.body;

  if (!transactionId) {
    throw new ApiError(400, "transactionId is required");
  }

  const transaction = await Transaction.findOne({
    _id: transactionId,
    transactionType: "USER_LIMIT_UPGRADE",
    status: "PENDING",
  });

  if (!transaction) {
    // Already processed or doesn't exist — return 200 so frontend doesn't break
    return sendResponse(res, 200, "Transaction not found or already processed", {});
  }

  // Only the owner can cancel — the JWT carries the user id as `userid`
  const requestUserId = req.user.userid;
  
  if (!requestUserId) {
    throw new ApiError(401, "User ID not found in token");
  }

  // Ensure userId exists before comparing
  if (!transaction.userId) {
    throw new ApiError(500, "Transaction has no associated user");
  }

  if (transaction.userId.toString() !== requestUserId.toString()) {
    throw new ApiError(403, "Not authorized to cancel this transaction");
  }

  transaction.status = "CANCELLED";
  transaction.failureReason = "Cancelled by user";
  await transaction.save();

  logger.info("Upgrade transaction cancelled by user", { transactionId: transaction._id, userId: requestUserId });

  sendResponse(res, 200, "Transaction cancelled successfully", {
    transactionId: transaction._id,
  });
});

// FETCH UPGRADE STATUS - FINAL VERSION
export const getUpgradeStatus = catchAsync(async (req, res, next) => {
  const { transactionId } = req.params;

  // ==========================================
  // VALIDATION
  // ==========================================
  if (!transactionId) {
    throw new ApiError(400, "Transaction ID is required");
  }

  if (!mongoose.Types.ObjectId.isValid(transactionId)) {
    throw new ApiError(400, "Invalid transaction ID format");
  }

  logger.info("Fetching upgrade status", { transactionId });

  // ==========================================
  // FETCH TRANSACTION
  // ==========================================
  const transaction = await Transaction.findById(transactionId)
    .select('status amount subtotal gstAmount upgradeMetadata createdLicenseId licenseId transactionType failureReason')
    .populate({
      path: 'licenseId',
      select: 'maxLimits licenseKey status endDate',
      populate: { path: 'licenseTypeId', select: 'name features' }
    })
    .populate({
      path: 'createdLicenseId',
      select: 'maxLimits licenseKey status endDate',
      populate: { path: 'licenseTypeId', select: 'name features' }
    });

  if (!transaction) {
    logger.warn("Transaction not found", { transactionId });
    throw new ApiError(404, "Transaction not found");
  }

  logger.info("Transaction found", { 
    transactionId, 
    status: transaction.status,
    type: transaction.transactionType,
    hasLicense: !!transaction.licenseId
  });

  // ==========================================
  // CHECK COMPLETION STATUS
  // ==========================================
  const completedStatuses = ["SUCCESS", "PAYMENT_VERIFIED"];
  const failedStatuses = ["FAILED", "CANCELLED"];
  
  const isComplete = completedStatuses.includes(transaction.status);
  const isPending = ["PENDING", "PROCESSING"].includes(transaction.status);
  const isFailed = failedStatuses.includes(transaction.status);

  // ==========================================
  // EXTRACT UPDATED LICENSE INFO
  // ==========================================
  let updatedLicense = null;

  if (isComplete) {
    try {
      // For USER_LIMIT_UPGRADE: webhook updates maxLimits in-place on the existing
      // license and sets createdLicenseId = licenseId (same document).
      // Always prefer createdLicenseId as it is explicitly set by the webhook
      // after the upgrade is confirmed; fall back to licenseId if not populated.
      const license = transaction.createdLicenseId || transaction.licenseId;

      if (license) {
        const readLimit = (mapOrObj) => {
          if (!mapOrObj) return null;
          const keys = ['user-limit', 'users', 'user'];
          // Mongoose Map (document not lean'd) - use .get()
          if (typeof mapOrObj.get === 'function') {
            for (const k of keys) {
              const v = mapOrObj.get(k);
              if (v != null) return Number(v);
            }
            return null;
          }
          // Plain object
          for (const k of keys) {
            if (mapOrObj[k] != null) return Number(mapOrObj[k]);
          }
          return null;
        };

        const newUserLimit =
          readLimit(license.maxLimits) ||
          readLimit(
            license.licenseTypeId?.features instanceof Map
              ? Object.fromEntries(license.licenseTypeId.features)
              : license.licenseTypeId?.features
          ) ||
          1;

        updatedLicense = {
          licenseId:     license._id?.toString()    || null,
          licenseKey:    license.licenseKey          || null,
          newUserLimit,
          licenseStatus: license.status              || 'unknown',
          expiryDate:    license.endDate             || null,
          planName:      license.licenseTypeId?.name || null,
        };

        logger.info("License details extracted successfully", {
          licenseId: license._id,
          newUserLimit,
          licenseStatus: license.status,
          source: transaction.createdLicenseId ? 'createdLicenseId' : 'licenseId',
        });
      }
    } catch (error) {
      logger.error("Error extracting license details", {
        error: error.message,
        transactionId,
        stack: error.stack
      });
    }
  }

  // ==========================================
  // PREPARE STATUS MESSAGE
  // ==========================================
  let statusMessage;
  if (isComplete) {
    statusMessage = 'Upgrade completed successfully!';
  } else if (isFailed) {
    statusMessage = transaction.failureReason || 'Upgrade failed. Please contact support.';
  } else if (isPending) {
    statusMessage = 'Payment is being processed. Please wait...';
  } else {
    statusMessage = 'Processing upgrade...';
  }

  // ==========================================
  // PREPARE RESPONSE
  // ==========================================
  const txPlain = transaction.toObject();

  const responseData = {
    transactionId:   txPlain._id?.toString() || transactionId,
    status:          txPlain.status,
    isComplete,
    isPending,
    isFailed,
    amount:          txPlain.amount          || 0,
    upgradeDetails:  txPlain.upgradeMetadata || null,
    updatedLicense,
    statusMessage,
    transactionType: txPlain.transactionType || 'USER_LIMIT_UPGRADE',
  };

  logger.info("Upgrade status retrieved successfully", { 
    transactionId,
    status: transaction.status,
    isComplete,
    isPending,
    isFailed
  });

  sendResponse(res, 200, "Upgrade status retrieved successfully", responseData);
});

