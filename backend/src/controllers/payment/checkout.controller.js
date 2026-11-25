// Razorpay orders for plan purchases and seat upgrades, and client-side payment verification
import crypto from "crypto";
import Transaction from "../../models/transaction.model.js";
import License from "../../models/license.model.js";
import { comparePlans, calculateUpgradeCredit, calculateRemainingDays } from "../../utils/planComparison.js";
import logger from "../../config/logger.config.js";
import { BILLING_CYCLES, getPlanUserLimit, getLicenseUserLimit, priceForCycle, withGst } from "../../services/pricing.service.js";
import { razorpay, signaturesMatch } from "./shared.js";

// HELPER FUNCTION FOR SAFE PAISE CONVERSION
const convertToPaise = (rupees) => {
  const rupeesStr = Number(rupees).toFixed(2);
  const [whole, decimal = '00'] = rupeesStr.split('.');
  const paise = parseInt(whole) * 100 + parseInt(decimal.padEnd(2, '0'));
  return paise;
};

// CREATE ORDER WITH GST CALCULATION + UPGRADE CREDIT
export const createOrder = async (req, res) => {
  try {
    const { userId, licenseId, billingCycle } = req.body;

    if (!userId || !licenseId || !billingCycle) {
      return res.status(400).json({ message: "userId, licenseId & billingCycle required" });
    }

    const parentLicense = await License.findById(licenseId)
      .populate("licenseTypeId")
      .populate("productId");

    if (!parentLicense) {
      return res.status(400).json({ message: "Invalid licenseId" });
    }

    if (!BILLING_CYCLES.includes(billingCycle)) {
      return res.status(400).json({ message: `billingCycle must be one of: ${BILLING_CYCLES.join(", ")}` });
    }

    // ==========================================
    // BACKEND PRICING (shared pricing service)
    // ==========================================
    const planUsers = getPlanUserLimit(parentLicense.licenseTypeId);

    // The purchase being paid for (created by purchase-license) says how many users were chosen
    const pendingForQuantity = await Transaction.findOne({
      userId,
      licenseId,
      licenseTypeId: parentLicense.licenseTypeId._id,
      billingCycle,
      status: "PENDING",
    }).sort({ createdAt: -1 });
    const userCount = Math.max(planUsers, pendingForQuantity?.userCount || planUsers);
    let subtotal = priceForCycle(parentLicense.licenseTypeId, billingCycle, userCount).subtotal;

    // ==========================================
    // CHECK FOR ACTIVE LICENSE (UPGRADE SCENARIO)
    // ==========================================
    let isUpgrade = false;
    let creditAmount = 0;
    
    const activeLicense = await License.findOne({
      ownerUserId: userId,
      productId: parentLicense.productId,
      status: "active",
    });

    if (activeLicense) {
      console.log("⬆️ UPGRADE DETECTION STARTED");

      // ✅ Populate license type and productId for comparison
      await activeLicense.populate('licenseTypeId', 'name');
      await activeLicense.populate('productId', '_id');

      // ==========================================
      // ✅ USE TIER-BASED COMPARISON
      // ==========================================
      const comparison = comparePlans(
        activeLicense,
        parentLicense.licenseTypeId,
        billingCycle,
        subtotal
      );

      console.log("📊 Plan Comparison Result:", comparison);

      // ==========================================
      // RULE 1: Block same plan purchase
      // ==========================================
      if (comparison.type === 'SAME') {
        const remainingDays = calculateRemainingDays(activeLicense.endDate);
        const endDate = new Date(activeLicense.endDate);
        
        return res.status(400).json({ 
          success: false,
          message: "You already have an active subscription to this plan.",
          error: "DUPLICATE_PLAN_NOT_ALLOWED",
          details: {
            currentPlan: comparison.currentPlanName,
            currentBillingCycle: comparison.currentBillingCycle,
            expiryDate: endDate.toDateString(),
            daysRemaining: remainingDays,
            suggestion: `Your ${comparison.currentPlanName} (${comparison.currentBillingCycle}) expires on ${endDate.toDateString()} (${remainingDays} days remaining). You can renew or change plans after expiration.`
          }
        });
      }

      // ==========================================
      // RULE 2: Block downgrades
      // ==========================================
      if (comparison.type === 'DOWNGRADE') {
        const remainingDays = calculateRemainingDays(activeLicense.endDate);
        const endDate = new Date(activeLicense.endDate);
        
        return res.status(400).json({ 
          success: false,
          message: "Downgrade not allowed while your current plan is active.",
          error: "DOWNGRADE_NOT_ALLOWED",
          details: {
            currentPlan: comparison.currentPlanName,
            currentTier: comparison.currentTier,
            currentPricePerDay: `₹${comparison.currentPricePerDay}/day`,
            attemptedPlan: comparison.newPlanName,
            attemptedTier: comparison.newTier,
            attemptedPricePerDay: `₹${comparison.newPricePerDay}/day`,
            expiryDate: endDate.toDateString(),
            daysRemaining: remainingDays,
            suggestion: `Your current ${comparison.currentPlanName} plan expires on ${endDate.toDateString()}. You can switch to ${comparison.newPlanName} after this date.`
          }
        });
      }

      // ==========================================
      // RULE 3: Allow upgrades (including lateral)
      // ==========================================
      if (comparison.type === 'UPGRADE' || comparison.type === 'LATERAL') {
        const creditInfo = calculateUpgradeCredit(activeLicense);
        creditAmount = creditInfo.creditAmount;
        isUpgrade = true;
        
        console.log(`✅ ${comparison.type} ALLOWED:`, {
          from: comparison.currentPlanName,
          to: comparison.newPlanName,
          tierChange: comparison.tierDiff,
          pricePerDayChange: comparison.priceDiff,
          credit: creditInfo
        });

        // ==========================================
        // EXTRA USER CARRY-FORWARD PRICING
        // Seats bought beyond the old plan carry over and are priced on the new plan
        // ==========================================
        const previousLimit = getLicenseUserLimit(activeLicense, null);
        if (previousLimit > userCount) {
          subtotal = priceForCycle(parentLicense.licenseTypeId, billingCycle, previousLimit).subtotal;
        }
      }
    }

    // ==========================================
    // APPLY CREDIT AND CALCULATE FINAL AMOUNT
    // ==========================================
    const { subtotal: adjustedSubtotal, gst, total: finalAmount } = withGst(
      Math.max(
        subtotal - creditAmount,
        subtotal * 0.1 // Minimum 10% of original price
      )
    );

    console.log("💵 ORDER AMOUNTS:", {
      originalSubtotal: subtotal,
      creditApplied: creditAmount,
      adjustedSubtotal,
      gst,
      finalAmount
    });

    // ✅ CRITICAL FIX: Convert to paise properly
    // Method 1: Round to avoid floating point issues
    const amountInPaise = Math.round(finalAmount * 100);
    
    // Method 2: Alternative - use integer arithmetic
    // const amountInPaise = Math.round(adjustedSubtotal * 100) + Math.round(gst * 100);

    console.log(`💰 Converting ₹${finalAmount} → ${amountInPaise} paise`);

    // ✅ Validate that we have a proper integer
    if (!Number.isInteger(amountInPaise) || amountInPaise <= 0) {
      console.error("❌ Invalid amount conversion:", {
        finalAmount,
        amountInPaise,
        isInteger: Number.isInteger(amountInPaise)
      });
      return res.status(500).json({ 
        message: "Invalid amount calculation",
        debug: { finalAmount, amountInPaise }
      });
    }

    // ==========================================
    // CHECK FOR EXISTING PENDING TRANSACTION
    // ==========================================

    // Cancel any stale pending transaction (wrong credit/amount from earlier session)
    const stalePending = await Transaction.findOne({
      userId,
      licenseId,
      status: "PENDING",
      orderId: { $exists: true, $ne: null },
    });

    if (stalePending) {
      if (stalePending.orderId) {
        try {
          await razorpay.orders.cancel(stalePending.orderId);
          logger.info(`🗑️ Stale Razorpay order cancelled: ${stalePending.orderId}`);
        } catch (cancelErr) {
          // Order may already be paid/expired — log and continue
          logger.warn(`⚠️ Could not cancel Razorpay order ${stalePending.orderId}: ${cancelErr.message}`);
        }
      }

      const sameCheckout =
        stalePending.billingCycle === billingCycle && String(stalePending.licenseTypeId) === String(parentLicense.licenseTypeId._id);
      if (sameCheckout) {
        // The buyer closed the payment window and is paying again (maybe for another quantity):
        // keep this purchase and give it a fresh order below
        await Transaction.updateOne({ _id: stalePending._id }, { $unset: { orderId: 1 } });
        logger.info(`🔁 Pending purchase reused for a new order: ${stalePending._id}`);
      } else {
        await Transaction.findByIdAndUpdate(stalePending._id, {
          status: "CANCELLED",
          failureReason: "Superseded by new upgrade order",
          cancelledAt: new Date(),
        });
        logger.info(`🔁 Stale pending transaction cancelled: ${stalePending._id}`);
      }
    }

    // Find the fresh transaction created by the initiate-purchase step
    let transaction = await Transaction.findOne({
      userId,
      licenseId,
      licenseTypeId: parentLicense.licenseTypeId._id,
      billingCycle,
      status: "PENDING",
    });

    if (!transaction) {
      logger.warn("No pending transaction found for createOrder", {
        userId,
        licenseId,
        billingCycle
      });

      return res.status(400).json({
        message: "No pending transaction found. Please initiate purchase first.",
        code: "NO_PENDING_TRANSACTION"
      });
    }

    // ==========================================
    // CREATE RAZORPAY ORDER
    // ==========================================
    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `rcpt_${Date.now()}`,
      notes: { 
        userId, 
        licenseId, 
        billingCycle,
        isUpgrade: isUpgrade.toString(),
        creditApplied: creditAmount.toString()
      },
    });

    // ==========================================
    // UPDATE TRANSACTION WITH UPGRADE INFO
    // ==========================================
    transaction.orderId = order.id;
    transaction.billingCycle = billingCycle;
    transaction.userCount = userCount;
    transaction.isUpgrade = isUpgrade;
    transaction.proratedCredit = creditAmount;
    transaction.subtotal = adjustedSubtotal;
    transaction.gstAmount = gst;
    transaction.amount = finalAmount;
    
    if (isUpgrade && activeLicense) {
      transaction.upgradeFromLicenseId = activeLicense._id;
    }
    
    await transaction.save();

    console.log("✅ ORDER CREATED:", {
      orderId: order.id,
      amountInRupees: finalAmount,
      amountInPaise: amountInPaise,
      userId,
      licenseId,
      billingCycle,
      isUpgrade,
      creditApplied: creditAmount
    });

    res.json({
      key: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: finalAmount,
      amountInPaise: amountInPaise,
      currency: "INR",
      transactionId: transaction._id,
      isUpgrade,
      creditApplied: creditAmount,
      originalAmount: subtotal,
      users: userCount,
      existingOrder: false
    });
  } catch (err) {
    console.error("❌ createOrder Error:", err);
    res.status(500).json({ 
      message: "Order creation failed",
      error: err.message 
    });
  }
};

// VERIFY PAYMENT (FRONTEND) DOES NOT ACTIVATE LICENSE
export const verifyPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (!signaturesMatch(generatedSignature, razorpay_signature)) {
      return res.status(400).json({ success: false, message: "Invalid signature" });
    }

    const transaction = await Transaction.findOne({ orderId: razorpay_order_id });
    if (!transaction) return res.status(400).json({ message: "Transaction not found" });

    // The webhook may already have settled it; never move a transaction backwards
    if (transaction.status === "PENDING") {
      transaction.transactionId = razorpay_payment_id;
      transaction.status = "PAYMENT_VERIFIED";
      await transaction.save();
    }

    res.json({
      success: true,
      message: "Payment verified. Awaiting webhook confirmation.",
      transactionId: transaction._id,
    });
  } catch (err) {
    console.error("âŒ verifyPayment Error:", err);
    res.status(500).json({ message: "Payment verification failed" });
  }
};

// ============================================================================
// CREATE RAZORPAY ORDER FOR USER LIMIT UPGRADE
// ============================================================================

export const createOrderForUserUpgrade = async (req, res) => {
  try {
    const { transactionId } = req.body;

    console.log("\n💳 ============ CREATING USER UPGRADE ORDER ============");
    console.log("📋 Transaction ID:", transactionId);

    // ==========================================
    // 1. VALIDATE INPUT
    // ==========================================
    if (!transactionId) {
      return res.status(400).json({ 
        success: false,
        message: "transactionId is required" 
      });
    }

    // ==========================================
    // 2. FETCH TRANSACTION WITH FULL DETAILS
    // ==========================================
    const transaction = await Transaction.findById(transactionId)
      .populate({
        path: "licenseId",
        populate: [
          { path: "licenseTypeId", select: "name price" },
          { path: "productId", select: "name" },
          { path: "ownerUserId", model: "user", select: "name email" } 
        ]
      })
      .populate({ path: "userId", model: "user", select: "name email" }); 

    if (!transaction) {
      return res.status(404).json({ 
        success: false,
        message: "Transaction not found" 
      });
    }

    console.log("✅ Transaction found:", {
      id: transaction._id,
      type: transaction.transactionType,
      status: transaction.status,
      amount: transaction.amount
    });

    // ==========================================
    // 3. VALIDATE TRANSACTION TYPE
    // ==========================================
    if (transaction.transactionType !== "USER_LIMIT_UPGRADE") {
      return res.status(400).json({ 
        success: false,
        message: "This transaction is not a user limit upgrade",
        actualType: transaction.transactionType
      });
    }

    // ==========================================
    // 4. CHECK TRANSACTION AGE
    // ==========================================
    const transactionAge = Date.now() - new Date(transaction.createdAt).getTime();
    const MAX_PENDING_AGE = 24 * 60 * 60 * 1000; // 24 hours

    if (transactionAge > MAX_PENDING_AGE) {
      logger.warn("Transaction too old for order creation", {
        transactionId: transaction._id,
        ageHours: Math.floor(transactionAge / (60 * 60 * 1000))
      });
      
      transaction.status = "CANCELLED";
      transaction.failureReason = "Transaction expired (>24 hours old)";
      await transaction.save();
      
      return res.status(400).json({
        success: false,
        message: "Transaction has expired. Please create a new upgrade request.",
        code: "TRANSACTION_EXPIRED",
        ageHours: Math.floor(transactionAge / (60 * 60 * 1000))
      });
    }

    // ==========================================
    // 5. VALIDATE TRANSACTION STATUS
    // ==========================================
    if (transaction.status !== "PENDING") {
      return res.status(400).json({ 
        success: false,
        message: `Transaction is not in pending state. Current status: ${transaction.status}`,
        currentStatus: transaction.status
      });
    }

    // ==========================================
    // 6. VALIDATE LICENSE IS STILL ACTIVE
    // ==========================================

    // ✅ Handle both ObjectId and populated object
    const licenseIdToFetch = (typeof transaction.licenseId === 'object' && transaction.licenseId._id)
      ? transaction.licenseId._id
      : transaction.licenseId;

    const license = await License.findById(licenseIdToFetch)
      .populate('licenseTypeId', 'name price')
      .populate('productId', 'name');

    if (!license) {
      return res.status(404).json({ 
        success: false,
        message: "License not found" 
      });
    }

    if (license.status !== "active") {
      return res.status(400).json({ 
        success: false,
        message: `License is not active. Current status: ${license.status}`,
        currentStatus: license.status
      });
    }

    // ✅ VALIDATE UPGRADE IS STILL NEEDED
    const currentLiveLimit = license.maxLimits instanceof Map
      ? (license.maxLimits.get('user-limit') || license.maxLimits.get('users') || 1)
      : (license.maxLimits?.['user-limit'] || license.maxLimits?.['users'] || 1);

    if (transaction.upgradeMetadata.newUserLimit <= currentLiveLimit) {
      logger.warn("Upgrade already applied before payment", {
        requestedLimit: transaction.upgradeMetadata.newUserLimit,
        currentLimit: currentLiveLimit,
        transactionId: transaction._id
      });
      
      transaction.status = "CANCELLED";
      transaction.failureReason = `User limit already upgraded to ${currentLiveLimit}`;
      await transaction.save();
      
      return res.status(400).json({
        success: false,
        message: `User limit is already ${currentLiveLimit}. This upgrade is no longer needed.`,
        code: "UPGRADE_ALREADY_APPLIED",
        currentUserLimit: currentLiveLimit
      });
    }

    console.log("✅ License validated:", {
      id: license._id,
      status: license.status,
      currentUserLimit: currentLiveLimit,
      requestedLimit: transaction.upgradeMetadata.newUserLimit
    });

    // ==========================================
    // 6. VALIDATE AMOUNT EXISTS
    // ==========================================
    if (!transaction.amount || transaction.amount <= 0) {
      return res.status(400).json({ 
        success: false,
        message: "Invalid transaction amount",
        amount: transaction.amount
      });
    }

    // ==========================================
    // 7. CONVERT TO PAISE (SAME AS MAIN createOrder)
    // ==========================================
    const finalAmount = Number(transaction.amount.toFixed(2));
    const amountInPaise = convertToPaise(finalAmount);

    console.log(`💰 Converting ₹${finalAmount} → ${amountInPaise} paise`);

    // ✅ Enhanced validation
    if (!Number.isInteger(amountInPaise)) {
      console.error("❌ Amount is not an integer:", {
        finalAmount,
        amountInPaise,
        transactionAmount: transaction.amount
      });
      return res.status(500).json({ 
        success: false,
        message: "Invalid amount calculation - not an integer",
        debug: { finalAmount, amountInPaise }
      });
    }

    if (amountInPaise < 100) {
      console.error("❌ Amount below Razorpay minimum (₹1):", {
        finalAmount,
        amountInPaise
      });
      return res.status(400).json({ 
        success: false,
        message: "Amount must be at least ₹1 (100 paise)",
        debug: { finalAmount, amountInPaise, minimumRequired: 100 }
      });
    }

    // ==========================================
    // 8. CREATE RAZORPAY ORDER
    // ==========================================
    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `user_upgrade_${Date.now()}`,
      notes: {
        userId: transaction.userId.toString(),
        licenseId: transaction.licenseId._id.toString(),
        transactionId: transaction._id.toString(),
        transactionType: "USER_LIMIT_UPGRADE",
        currentUserLimit: transaction.upgradeMetadata.currentUserLimit.toString(),
        newUserLimit: transaction.upgradeMetadata.newUserLimit.toString(),
        additionalUsers: transaction.upgradeMetadata.additionalUsers.toString(),
      },
    });

    console.log("✅ Razorpay order created:", {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency
    });

    // ==========================================
    // 9. UPDATE TRANSACTION WITH ORDER ID
    // ==========================================
    transaction.orderId = order.id;
    await transaction.save();

    console.log("✅ Transaction updated with order ID");

    // ==========================================
// 10. PREPARE RESPONSE
// ==========================================
const response = {
  success: true,
  key: process.env.RAZORPAY_KEY_ID,
  orderId: order.id,
  amount: finalAmount,
  amountInPaise: amountInPaise,
  currency: "INR",
  transactionId: transaction._id,
  upgradeDetails: {
    currentUserLimit: transaction.upgradeMetadata.currentUserLimit,
    newUserLimit: transaction.upgradeMetadata.newUserLimit,
    additionalUsers: transaction.upgradeMetadata.additionalUsers,
    remainingDays: transaction.upgradeMetadata.remainingDays,
    proratedCostPerUser: transaction.upgradeMetadata.proratedCostPerUser,
  },
  licenseDetails: {
    licenseId: license._id,
    productName: 
      transaction.licenseId?.productId?.name || 
      license.productId?.name ||                  
      "Unknown Product",
    planName: 
      transaction.licenseId?.licenseTypeId?.name ||  
      license.licenseTypeId?.name ||             
      "Unknown Plan",
    expiryDate: license.endDate,
  },
  pricing: {
    subtotal: transaction.subtotal,
    gst: transaction.gstAmount,
    total: transaction.amount,
  }
};

    console.log("✅ ============ ORDER CREATED SUCCESSFULLY ============\n");

    return res.status(200).json(response);

  } catch (err) {
    console.error("❌ createOrderForUserUpgrade Error:", err);
    console.error("Stack:", err.stack);
    
    return res.status(500).json({ 
      success: false,
      message: "Failed to create order for user upgrade",
      error: err.message 
    });
  }
};

