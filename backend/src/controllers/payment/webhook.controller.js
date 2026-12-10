// Razorpay webhook: fulfils purchases, upgrades and renewals, reverses refunds, saves auto-renew cards
import mongoose from "mongoose";
import crypto from "crypto";
import Transaction from "../../models/transaction.model.js";
import License from "../../models/license.model.js";
import User from "../../models/user.model.js";
import { generateLicenseKey } from "../../utils/generateLicenseKey.js";
import { sendLicenseActivatedEmail, sendUserLimitUpgradeEmail, sendAllocationConfirmedEmail } from "../../services/email/email.service.js";
import { provisionGeoTrackAccount } from "../../services/geotrack.service.js";
import ApiError from "../../utils/ApiError.js";
import { comparePlans } from "../../utils/planComparison.js";
import logger from "../../config/logger.config.js";
import { BILLING_CYCLES, getPlanUserLimit, getLicenseUserLimit, toPaise, addBillingCycle } from "../../services/pricing.service.js";
import { activateRenewal, sendRenewalNotifications, completeAutoRenewMandate } from "../../services/renewal.service.js";
import { recordAudit } from "../../services/audit.service.js";
import { issueInvoice, issueCreditNote } from "../../services/gst.service.js";
import { signaturesMatch, confirmWithRazorpay } from "./shared.js";
import { emitLicenseEvent, emitPaymentEvent } from "../../services/webhook.service.js";
import { accrueCommissions, reverseCommissions } from "../../services/commission.service.js";
import { recordReferralPayment, recordReferralRefund } from "../../services/referral.service.js";
import { fulfilTopUp, refundTopUp } from "../../services/wallet.service.js";
import { applyAddOnPurchase } from "../../services/extras.service.js";

const USER_SLUGS = ["user-limit", "users", "user"];
const mapToObject = (m) => (m instanceof Map ? Object.fromEntries(m) : m || {});

// Payment was captured but the license can't be issued (no units, plan gone,
// downgrade). Retrying won't help: the payment needs a manual refund or fulfilment.
class FulfillmentError extends Error {}

const markPaidButUnfulfilled = async (transactionId, paymentId, reason) => {
  await Transaction.updateOne(
    { _id: transactionId },
    { $set: { status: "FAILED", transactionId: paymentId, failureReason: `PAID_NOT_FULFILLED: ${reason}` } }
  );
  logger.error("Payment captured but no license issued: refund or fulfil manually", {
    transactionId,
    paymentId,
    reason,
  });
};

// Undo the webhook's PROCESSING lock so a Razorpay retry can pick the transaction up again
const releaseTransactionLock = (transactionId, previousStatus) =>
  Transaction.updateOne(
    { _id: transactionId, status: "PROCESSING" },
    { $set: { status: previousStatus }, $unset: { processingStartedAt: 1 } }
  );

/**
 * Issues the license for a captured plan payment. Runs inside the caller's DB
 * transaction: the pool seat is reserved first, then any upgraded license is
 * retired, the new license created and the transaction finalised — all or nothing.
 */
const fulfillPlanPurchase = async ({ transactionId, paymentId, session }) => {
  const transaction = await Transaction.findById(transactionId).session(session);
  const parentLicense = await License.findById(transaction.licenseId)
    .populate("licenseTypeId")
    .populate("productId")
    .session(session);

  if (!parentLicense?.licenseTypeId) {
    throw new FulfillmentError("Parent license or plan missing");
  }

  const licenseType = parentLicense.licenseTypeId;
  const billingPeriod = BILLING_CYCLES.includes(transaction.billingCycle) ? transaction.billingCycle : "monthly";
  const validityDays = licenseType.getValidityDays(billingPeriod);
  const productId = parentLicense.productId?._id || parentLicense.productId;

  // Reserve the seat first, so an empty pool never yields a license
  const reserved = await License.findOneAndUpdate(
    { _id: parentLicense._id, remainingUnits: { $gte: 1 } },
    { $inc: { allocatedUnits: 1, remainingUnits: -1 } },
    { session }
  );
  if (!reserved) throw new FulfillmentError("No remaining units on parent license");

  const now = new Date();
  const activeLicense = await License.findOne({ ownerUserId: transaction.userId, productId, status: "active" })
    .populate("licenseTypeId", "name")
    .session(session);

  let isUpgrade = false;
  if (activeLicense) {
    const comparison = comparePlans(activeLicense, licenseType, billingPeriod, transaction.subtotal);
    if (comparison.type === "SAME" || comparison.type === "DOWNGRADE") {
      throw new FulfillmentError(`${comparison.type} not allowed`);
    }

    isUpgrade = true;
    transaction.previousLicenseEndDate = activeLicense.endDate;
    activeLicense.status = "upgraded";
    activeLicense.endDate = now;
    activeLicense.revokedAt = now;
    await activeLicense.save({ session });
    await User.updateOne({ _id: transaction.userId }, { $pull: { activeLicenseId: activeLicense._id } }, { session });
  }

  // Limits from the plan; seats bought beyond an old plan carry over on upgrade
  const maxLimits = {};
  for (const [slug, value] of Object.entries(mapToObject(licenseType.features))) {
    if (typeof value === "number") maxLimits[slug] = value;
  }
  const baseAtPurchase = { ...maxLimits };

  // Users paid for: the quantity chosen at checkout, at least the plan's own; seats bought beyond an
  // old plan carry over on upgrade
  const planUsers = getPlanUserLimit(licenseType);
  let users = Math.max(planUsers, Number(transaction.userCount) || planUsers);
  if (isUpgrade) users = Math.max(users, getLicenseUserLimit(activeLicense, null));
  const extraSeats = users - planUsers;
  if (extraSeats > 0) {
    let set = false;
    for (const slug of USER_SLUGS) if (slug in maxLimits) { maxLimits[slug] = users; set = true; }
    if (!set) maxLimits["user-limit"] = users;
  }

  const usage = {};
  for (const slug of Object.keys(maxLimits)) {
    const fresh = USER_SLUGS.includes(slug) ? 1 : 0; // the buyer counts as the first user
    const carried = isUpgrade ? activeLicense.usage?.get?.(slug) ?? fresh : fresh;
    usage[slug] = Math.min(carried, maxLimits[slug]);
  }

  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + validityDays);

  const [license] = await License.create(
    [
      {
        licenseTypeId: licenseType._id,
        productId,
        ownerUserId: transaction.userId,
        parentLicenseId: parentLicense._id,
        createdBy: transaction.userId,
        totalUnits: 1,
        allocatedUnits: 0,
        remainingUnits: 1,
        billingPeriod,
        validityDays,
        startDate: now,
        endDate,
        scheduledStartDate: now,
        activatedAt: now,
        maxLimits,
        baseAtPurchase,
        usage,
        purchasedExtras: extraSeats ? { "user-limit": extraSeats, users: extraSeats } : {},
        hasPurchasedExtras: extraSeats > 0,
        usageCycle: { period: billingPeriod, cycleStart: now, cycleEnd: addBillingCycle(now, billingPeriod) },
        status: "active",
        isDirectPurchase: true,
        licenseKey: generateLicenseKey(),
        isUpgrade,
        upgradeFromLicenseId: activeLicense?._id,
        priceSnapshot: {
          subtotal: transaction.subtotal,
          gst: transaction.gstAmount,
          finalAmount: transaction.amount,
        },
        usageSnapshot: isUpgrade
          ? {
              capturedAt: now,
              oldMaxLimits: mapToObject(activeLicense.maxLimits),
              oldUsage: mapToObject(activeLicense.usage),
            }
          : undefined,
      },
    ],
    { session }
  );

  await User.updateOne(
    { _id: transaction.userId },
    { $addToSet: { activeLicenseId: license._id, ownedLicenseId: license._id } },
    { session }
  );

  transaction.status = "PAYMENT_VERIFIED";
  transaction.transactionId = paymentId;
  transaction.createdLicenseId = license._id;
  transaction.licenseActivated = true;
  transaction.isUpgrade = isUpgrade;
  transaction.upgradeFromLicenseId = activeLicense?._id;
  transaction.invoiceDate = transaction.invoiceDate || now;
  await issueInvoice(transaction, session);
  await transaction.save({ session });

  return { transaction, license, parentLicense, isUpgrade };
};

/**
 * Reverses what a fully refunded payment granted, inside the caller's DB transaction.
 */
const reverseFulfilment = async (transactionId, session) => {
  const txn = await Transaction.findById(transactionId).session(session);
  const now = new Date();

  if (txn.transactionType === "USER_LIMIT_UPGRADE" && txn.upgradeMetadata?.limitKey && !USER_SLUGS.includes(txn.upgradeMetadata.limitKey)) {
    // Add-on bought (e.g. dashboard users): back to what it was, if nothing changed it since
    const license = await License.findById(txn.licenseId).session(session);
    const { limitKey, currentUserLimit, newUserLimit, additionalUsers = 0 } = txn.upgradeMetadata;
    const live = license?.maxLimits instanceof Map ? license.maxLimits.get(limitKey) : license?.maxLimits?.[limitKey];
    if (license && live === newUserLimit) {
      license.maxLimits.set(limitKey, currentUserLimit);
      if (license.purchasedExtras?.has(limitKey)) license.purchasedExtras.set(limitKey, Math.max(0, license.purchasedExtras.get(limitKey) - additionalUsers));
      license.hasPurchasedExtras = [...(license.purchasedExtras?.values() || [])].some((v) => v > 0);
      license.markModified("maxLimits");
      license.markModified("purchasedExtras");
      await license.save({ session });
    }
  } else if (txn.transactionType === "USER_LIMIT_UPGRADE") {
    // Seat top-up: drop the extra seats, keep the license
    const license = await License.findById(txn.licenseId).session(session);
    const { currentUserLimit, newUserLimit, additionalUsers = 0 } = txn.upgradeMetadata || {};
    if (license && currentUserLimit && getLicenseUserLimit(license, null) === newUserLimit) {
      for (const slug of USER_SLUGS) {
        if (license.maxLimits?.has(slug)) license.maxLimits.set(slug, currentUserLimit);
        if (license.purchasedExtras?.has(slug)) {
          license.purchasedExtras.set(slug, Math.max(0, license.purchasedExtras.get(slug) - additionalUsers));
        }
      }
      license.hasPurchasedExtras = [...(license.purchasedExtras?.values() || [])].some((v) => v > 0);
      license.priceSnapshot = {
        subtotal: Math.max(0, (license.priceSnapshot?.subtotal || 0) - (txn.subtotal || 0)),
        gst: Math.max(0, (license.priceSnapshot?.gst || 0) - (txn.gstAmount || 0)),
        finalAmount: Math.max(0, (license.priceSnapshot?.finalAmount || 0) - (txn.amount || 0)),
      };
      await license.save({ session });
    }
  } else if (txn.createdLicenseId) {
    const license = await License.findByIdAndUpdate(
      txn.createdLicenseId,
      { status: "revoked", revokedAt: now, revocationReason: "Payment refunded" },
      { new: true, session }
    );
    await User.updateOne(
      { _id: txn.userId },
      { $pull: { ownedLicenseId: license?._id, activeLicenseId: license?._id } },
      { session }
    );

    if (txn.isRenewal) {
      // The renewal replaced an existing license: give it back
      const old = await License.findById(txn.renewalFromLicenseId).session(session);
      if (old?.status === "renewed") {
        old.status = old.endDate > now ? "active" : "expired";
        old.renewedToLicenseId = undefined;
        await old.save({ session });
        if (old.status === "active") {
          await User.updateOne({ _id: txn.userId }, { $addToSet: { activeLicenseId: old._id } }, { session });
        }
      }
    } else {
      // Return the pool seat
      await License.updateOne(
        { _id: txn.licenseId, allocatedUnits: { $gt: 0 } },
        { $inc: { allocatedUnits: -1, remainingUnits: 1 } },
        { session }
      );

      // A refunded upgrade restores the plan it replaced, if that plan still had time left
      if (txn.isUpgrade && txn.upgradeFromLicenseId && txn.previousLicenseEndDate > now) {
        await License.updateOne(
          { _id: txn.upgradeFromLicenseId, status: "upgraded" },
          { $set: { status: "active", endDate: txn.previousLicenseEndDate }, $unset: { revokedAt: 1 } },
          { session }
        );
        await User.updateOne(
          { _id: txn.userId },
          { $addToSet: { activeLicenseId: txn.upgradeFromLicenseId } },
          { session }
        );
      }
    }
  }

  txn.status = "REFUNDED";
  txn.refundedAt = now;
  // Only invoiced supplies need a credit note
  if (txn.invoiceNumber) await issueCreditNote(txn, session);
  await txn.save({ session });
};

// RAZORPAY WEBHOOK SINGLE SOURCE OF TRUTH
export const razorpayWebhookHandler = async (req, res) => {
  try {
    console.log("\n🔔 ============ WEBHOOK RECEIVED ============");
    console.log("📌 Timestamp:", new Date().toISOString());

    // ==========================================
    // HANDLE DIFFERENT BODY FORMATS
    // ==========================================
    let rawBody;
    let payload;
    
    if (Buffer.isBuffer(req.body)) {
      console.log("✅ Body is Buffer");
      rawBody = req.body.toString("utf8");
      payload = JSON.parse(rawBody);
    } else if (typeof req.body === "string") {
      console.log("✅ Body is String");
      rawBody = req.body;
      payload = JSON.parse(rawBody);
    } else if (typeof req.body === "object") {
      console.log("⚠️ Body is already parsed Object");
      rawBody = JSON.stringify(req.body);
      payload = req.body;
    } else {
      console.error("❌ Unknown body type:", typeof req.body);
      return res.status(400).json({ message: "Invalid body format" });
    }

    // ==========================================
    // SIGNATURE VERIFICATION
    // ==========================================
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    const razorpaySignature = req.headers["x-razorpay-signature"];

    if (!webhookSecret) {
      console.error("❌ RAZORPAY_WEBHOOK_SECRET not configured!");
      return res.status(500).json({ message: "Webhook secret not configured" });
    }

    if (!razorpaySignature) {
      console.error("❌ No signature in headers!");
      return res.status(400).json({ message: "No signature provided" });
    }

    const generatedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    if (!signaturesMatch(generatedSignature, razorpaySignature)) {
      console.error("❌ SIGNATURE MISMATCH");
      return res.status(400).json({ message: "Invalid signature" });
    }
    console.log("✅ Signature verified");

    const { event } = payload;
    console.log("\n📌 EVENT TYPE:", event);

    // PAYMENT CAPTURED
    if (event === "payment.captured") {
      const payment = payload.payload.payment.entity;
      
      console.log("\n💳 PAYMENT DETAILS:");
      console.log("   Payment ID:", payment.id);
      console.log("   Order ID  :", payment.order_id);
      console.log("   Status    :", payment.status);
      console.log("   Amount    :", payment.amount / 100, "INR");

      if (payment.status !== "captured") {
        console.log("⚠️ Payment not captured");
        return res.status(200).json({ message: "Not captured" });
      }

      if (!(await confirmWithRazorpay("payment", payment))) {
        logger.warn("Webhook payment does not match Razorpay; ignored", { paymentId: payment.id, orderId: payment.order_id });
        return res.status(400).json({ message: "Payment could not be confirmed with Razorpay" });
      }

      // TRANSACTION LOOKUP
      console.log("\n🔍 LOOKING FOR TRANSACTION...");
      
      const existingTransaction = await Transaction.findOne({
        orderId: payment.order_id
      });

      if (!existingTransaction) {
        // A card-saving (auto-renew) verification payment has no transaction of its own
        const mandateLicense = await completeAutoRenewMandate(payment);
        if (mandateLicense) {
          await recordAudit({
            action: "renewal.card_saved",
            entityType: "license",
            entityId: mandateLicense._id,
            tenantId: mandateLicense.tenantId,
            actorRole: "system",
            meta: { status: mandateLicense.autoRenew?.mandateStatus },
          });
          return res.status(200).json({ message: "Card saved for auto-renewal", status: mandateLicense.autoRenew?.mandateStatus });
        }
        console.error("❌ NO TRANSACTION FOUND");
        return res.status(200).json({ message: "Transaction not found" });
      }

      console.log("📋 Transaction Found:", {
        id: existingTransaction._id.toString(),
        status: existingTransaction.status,
        hasCreatedLicense: !!existingTransaction.createdLicenseId,
        isUpgrade: !!existingTransaction.isUpgrade
      });

      // IDEMPOTENCY CHECK
      if (existingTransaction.createdLicenseId) {
        console.log("⚠️ LICENSE ALREADY CREATED");
        return res.status(200).json({ 
          message: "Already processed",
          licenseId: existingTransaction.createdLicenseId 
        });
      }

      // A wallet top-up has no license to look at: once settled, a repeat of the webhook stops here
      if (existingTransaction.transactionType === "WALLET_TOPUP" && existingTransaction.status === "SUCCESS") {
        return res.status(200).json({ message: "Already processed" });
      }

      // LOCK TRANSACTION
      console.log("\n🔒 LOCKING TRANSACTION...");
      
      // Lockable: awaiting payment; an order whose earlier attempt failed (Razorpay lets
      // the customer retry the same order); a checkout the cleanup cron gave up on.
      const transaction = await Transaction.findOneAndUpdate(
        {
          orderId: payment.order_id,
          $and: [
            {
              $or: [
                { status: { $in: ["PENDING", "PAYMENT_VERIFIED"] } },
                { status: "FAILED", failureReason: { $not: /^PAID_NOT_FULFILLED/ } },
                { status: "CANCELLED", failureReason: /^ABANDONED_CHECKOUT/ },
              ],
            },
            { $or: [{ createdLicenseId: { $exists: false } }, { createdLicenseId: null }] },
          ],
        },
        { $set: { status: "PROCESSING", processingStartedAt: new Date() } },
        { new: true }
      );

      if (!transaction) {
        const current = await Transaction.findById(existingTransaction._id).lean();
        if (current?.status === "PROCESSING") {
          // Another delivery is fulfilling it right now: ask Razorpay to retry later,
          // so the payment is still handled if that attempt fails and unlocks
          return res.status(409).json({ message: "Payment is being processed; retry later" });
        }
        if (current?.createdLicenseId) {
          return res.status(200).json({ message: "Already processed", licenseId: current.createdLicenseId });
        }
        // Money captured on an order that can no longer be fulfilled (e.g. a superseded
        // renewal): flag it so it shows under PAID_NOT_FULFILLED for a refund
        await markPaidButUnfulfilled(existingTransaction._id, payment.id, `payment captured on a ${current?.status || "missing"} order`);
        return res.status(200).json({ message: "Payment flagged for manual review" });
      }

      console.log("✅ Transaction Locked:", transaction._id.toString());

      // Paid less than the order is for (e.g. a product site made its own, cheaper Razorpay order):
      // no license; flagged under PAID_NOT_FULFILLED to refund or settle by hand
      if (Number(payment.amount) + 100 <= toPaise(transaction.amount || 0)) {
        const reason = `underpaid: received ₹${payment.amount / 100}, order is for ₹${transaction.amount}`;
        await markPaidButUnfulfilled(transaction._id, payment.id, reason);
        await recordAudit({
          action: "payment.underpaid",
          entityType: "transaction",
          entityId: transaction._id,
          tenantId: transaction.tenantId,
          actorRole: "system",
          outcome: "failed",
          meta: { paid: payment.amount / 100, expected: transaction.amount, orderId: payment.order_id },
          subjectUserIds: [transaction.userId],
        });
        return res.status(200).json({ message: "Payment flagged: amount is lower than the order" });
      }

      // ==========================================
      // CHECK TRANSACTION TYPE FIRST
      // ==========================================
      if (transaction.transactionType === "WALLET_TOPUP") {
        const session = await mongoose.startSession();
        let result;
        try {
          await session.withTransaction(async () => {
            result = await fulfilTopUp({ transactionId: transaction._id, paymentId: payment.id, session });
          });
        } catch (err) {
          await releaseTransactionLock(transaction._id, existingTransaction.status);
          throw err;
        } finally {
          session.endSession();
        }
        await recordAudit({
          action: "wallet.topup_paid",
          entityType: "wallet",
          entityId: transaction.userId,
          tenantId: transaction.tenantId,
          actorRole: "system",
          after: { credit: result.entry.amount, paid: transaction.amount, invoiceNumber: result.transaction.invoiceNumber, balance: result.entry.balanceAfter },
          subjectUserIds: [transaction.userId],
        });
        return res.status(200).json({ message: "Wallet topped up", transactionId: transaction._id, balance: result.entry.balanceAfter });
      }

      if (transaction.transactionType === "USER_LIMIT_UPGRADE") {
        logger.info("User limit upgrade detected", { transactionId: transaction._id });

        // ✅ IDEMPOTENCY: Check if upgrade already applied
        if (transaction.createdLicenseId) {
          logger.warn("User limit upgrade already processed", { transactionId: transaction._id });
          return res.status(200).json({ message: "Already processed", licenseId: transaction.createdLicenseId });
        }

        // ✅ Validate transaction has required metadata
        if (!transaction.upgradeMetadata?.newUserLimit) {
          console.error("❌ Missing upgrade metadata");
          transaction.status = "FAILED";
          transaction.failureReason = "Missing upgrade metadata";
          await transaction.save();
          return res.status(200).json({ message: "Invalid upgrade metadata" });
        }
        
        // Update license maxLimits instead of creating new license
        const license = await License.findById(transaction.licenseId);
        
        if (!license) {
          console.error("❌ License not found for user upgrade");
          transaction.status = "FAILED";
          transaction.failureReason = "License not found";
          await transaction.save();
          return res.status(200).json({ message: "License not found" });
        }

        // ✅ Verify license is still active
        if (license.status !== "active") {
          console.error("❌ License is not active:", license.status);
          transaction.status = "FAILED";
          transaction.failureReason = `License is ${license.status}, not active`;
          await transaction.save();
          return res.status(200).json({ message: "License not active" });
        }

        const newUserLimit = transaction.upgradeMetadata.newUserLimit;

        // A plan add-on (e.g. dashboard users), not the plan's own seats: its own limit
        const addOnKey = transaction.upgradeMetadata.limitKey;
        if (addOnKey && !USER_SLUGS.includes(addOnKey)) {
          const addOnSession = await mongoose.startSession();
          let applied;
          try {
            await addOnSession.withTransaction(async () => {
              applied = await applyAddOnPurchase(license, transaction, addOnSession);
              transaction.status = "PAYMENT_VERIFIED";
              transaction.transactionId = payment.id;
              transaction.createdLicenseId = license._id;
              transaction.licenseActivated = true;
              transaction.isUpgrade = true;
              transaction.invoiceDate = new Date();
              await issueInvoice(transaction, addOnSession);
              await transaction.save({ session: addOnSession });
            });
          } catch (err) {
            logger.error("Add-on purchase failed, rolled back", { error: err.message, transactionId: transaction._id });
            await markPaidButUnfulfilled(transaction._id, payment.id, err.message);
            return res.status(200).json({ message: "Add-on could not be applied; flagged for review" });
          } finally {
            addOnSession.endSession();
          }
          await emitLicenseEvent("license.seats_changed", license._id, {
            limit: applied.key, previous: applied.previous, value: applied.value, reason: "add_on_purchase",
          });
          await accrueCommissions(transaction._id);
          await recordReferralPayment(transaction._id);
          await emitPaymentEvent("payment.succeeded", transaction._id);
          return res.status(200).json({ message: "Add-on applied", transactionId: transaction._id, licenseId: license._id, limit: applied.key, value: applied.value });
        }

        // ✅ Validate new limit against CURRENT live DB state (not stale metadata)
        const currentLiveLimit = license.maxLimits instanceof Map
          ? (license.maxLimits.get('user-limit') || license.maxLimits.get('users') || 1)
          : (license.maxLimits?.['user-limit'] || license.maxLimits?.['users'] || 1);

        if (newUserLimit <= currentLiveLimit) {
          logger.warn("Stale upgrade metadata detected", { newUserLimit, currentLiveLimit, transactionId: transaction._id });
          transaction.status = "FAILED";
          transaction.failureReason = `Stale upgrade: requested limit (${newUserLimit}) is not greater than current live limit (${currentLiveLimit})`;
          await transaction.save();
          return res.status(200).json({ message: "Upgrade already applied or stale" });
        }

        logger.info("Upgrading user limit", {
          licenseId: license._id,
          currentLimit: license.maxLimits?.get?.('user-limit') || 
                      license.maxLimits?.['user-limit'] || 1,
          newLimit: newUserLimit
        });
        
        const mongoSession = await mongoose.startSession();
        mongoSession.startTransaction();
        try {
          // Get base limit (plan default at purchase time)
          const baseLimit = license.baseAtPurchase instanceof Map
            ? (license.baseAtPurchase.get('user-limit') || license.baseAtPurchase.get('users') || 1)
            : (license.baseAtPurchase?.['user-limit'] || license.baseAtPurchase?.['users'] || currentLiveLimit);

          const extrasPurchased = newUserLimit - baseLimit;

          if (license.maxLimits instanceof Map) {
            license.maxLimits.set('user-limit', newUserLimit);
            license.maxLimits.set('users', newUserLimit);
          } else {
            license.maxLimits = license.maxLimits || {};
            license.maxLimits['user-limit'] = newUserLimit;
            license.maxLimits['users'] = newUserLimit;
          }

          // Track purchased extras — survives plan type changes
          if (!license.purchasedExtras) license.purchasedExtras = new Map();
          if (license.purchasedExtras instanceof Map) {
            license.purchasedExtras.set('user-limit', extrasPurchased);
            license.purchasedExtras.set('users', extrasPurchased);
          } else {
            license.purchasedExtras['user-limit'] = extrasPurchased;
            license.purchasedExtras['users'] = extrasPurchased;
          }

          license.hasPurchasedExtras = true;
          license.markModified('maxLimits');
          license.markModified('purchasedExtras');

          // ==========================================
          // ACCUMULATE PRICE SNAPSHOT FOR CORRECT CREDIT ON FUTURE UPGRADES
          // ==========================================
          const prevSubtotal = license.priceSnapshot?.subtotal || 0;
          const prevGst = license.priceSnapshot?.gst || 0;
          const prevFinal = license.priceSnapshot?.finalAmount || 0;

          license.priceSnapshot = {
            subtotal:    prevSubtotal + (transaction.subtotal || 0),
            gst:         prevGst     + (transaction.gstAmount || 0),
            finalAmount: prevFinal   + (transaction.amount    || 0),
          };
          license.markModified('priceSnapshot');

          console.log("✅ PRICE SNAPSHOT ACCUMULATED:", {
            previousSubtotal: prevSubtotal,
            addedSubtotal:    transaction.subtotal,
            newSubtotal:      license.priceSnapshot.subtotal,
            previousFinal:    prevFinal,
            addedFinal:       transaction.amount,
            newFinal:         license.priceSnapshot.finalAmount,
          });

          await license.save({ session: mongoSession });

          transaction.status = "PAYMENT_VERIFIED";
          transaction.transactionId = payment.id;
          transaction.createdLicenseId = license._id;
          transaction.licenseActivated = true;
          transaction.isUpgrade = true;    
          transaction.invoiceDate = new Date();
          await issueInvoice(transaction, mongoSession);
          await transaction.save({ session: mongoSession });

          await mongoSession.commitTransaction();
        } catch (sessionErr) {
          await mongoSession.abortTransaction();
          logger.error("User limit upgrade transaction failed, rolled back", { error: sessionErr.message, transactionId: transaction._id });
          // The invoice number was rolled back with the counter: don't keep it
          transaction.invoiceNumber = undefined;
          transaction.invoiceDate = undefined;
          transaction.tax = undefined;
          transaction.status = "FAILED";
          transaction.failureReason = "DB transaction failed during upgrade";
          await transaction.save();
          return res.status(200).json({ message: "Upgrade failed, rolled back" });
        } finally {
          mongoSession.endSession();
        }

        console.log("✅ USER LIMIT UPGRADED:", {
          licenseId: license._id,
          newUserLimit,
          previousLimit: transaction.upgradeMetadata.currentUserLimit
        });

        // ✅ SEND EMAIL NOTIFICATION
        setImmediate(async () => {
          try {
            const user = await User.findById(transaction.userId);
            const parentLicense = await License.findById(transaction.licenseId)
              .populate('productId')
              .populate('licenseTypeId');
            
            await sendUserLimitUpgradeEmail({
              to: user.email,
              userName: user.name || "Customer",
              productName: parentLicense.productId?.name || "Your Plan",
              licenseKey: license.licenseKey,
              oldUserLimit: transaction.upgradeMetadata.currentUserLimit,
              newUserLimit: transaction.upgradeMetadata.newUserLimit,
              additionalUsers: transaction.upgradeMetadata.additionalUsers,
              expiryDate: license.endDate.toDateString(),
              amountPaid: transaction.amount,
              transactionId: transaction._id.toString(),
              invoiceUrl: transaction.invoiceNumber 
                ? `${process.env.FRONTEND_URL}/invoice/${transaction._id}` 
                : null,
            });
            
            console.log("✅ User limit upgrade email sent to:", user.email);
          } catch (e) {
            console.error("❌ Email failed:", e.message);
          }
        });

        // Outbound webhooks (after commit)
        await emitLicenseEvent("license.seats_changed", license._id, {
          previousUserLimit: transaction.upgradeMetadata?.currentUserLimit ?? null,
          newUserLimit,
          reason: "seat_upgrade",
        });
        await accrueCommissions(transaction._id);
        await recordReferralPayment(transaction._id);
        await emitPaymentEvent("payment.succeeded", transaction._id);

        console.log("\n🎉 ============ USER UPGRADE COMPLETE ============");
        return res.status(200).json({
          message: "User limit upgraded successfully",
          transactionId: transaction._id,
          licenseId: license._id,
          newUserLimit,
        });
      }

      // ==========================================
      // RENEWAL PAYMENT
      // ==========================================
      if (transaction.isRenewal) {
        const session = await mongoose.startSession();
        let renewal;
        try {
          await session.withTransaction(async () => {
            renewal = await activateRenewal({ transactionId: transaction._id, paymentId: payment.id, session });
          });
        } catch (err) {
          if (err instanceof ApiError && err.statusCode < 500) {
            await markPaidButUnfulfilled(transaction._id, payment.id, err.message);
            return res.status(200).json({ message: err.message });
          }
          await releaseTransactionLock(transaction._id, existingTransaction.status);
          throw err;
        } finally {
          session.endSession();
        }

        setImmediate(() => {
          sendRenewalNotifications(renewal).catch((e) =>
            logger.error("Renewal notifications failed", { error: e.message, transactionId: transaction._id })
          );
        });
        await emitLicenseEvent("license.renewed", renewal.renewedLicense._id, {
          previousLicenseId: String(renewal.oldLicense._id),
          isAutoRenewal: !!transaction.isAutoRenewal,
        });
        await accrueCommissions(transaction._id);
        await recordReferralPayment(transaction._id);
        await emitPaymentEvent("payment.succeeded", transaction._id);

        return res.status(200).json({
          message: "Renewal activated",
          transactionId: transaction._id,
          licenseId: renewal.renewedLicense._id,
        });
      }

      // ==========================================
      // PLAN PURCHASE / UPGRADE (all writes in one DB transaction)
      // ==========================================
      const session = await mongoose.startSession();
      let outcome;
      try {
        await session.withTransaction(async () => {
          outcome = await fulfillPlanPurchase({ transactionId: transaction._id, paymentId: payment.id, session });
        });
      } catch (err) {
        if (err instanceof FulfillmentError) {
          await markPaidButUnfulfilled(transaction._id, payment.id, err.message);
          return res.status(200).json({ message: err.message });
        }
        // Unexpected failure: nothing was written, so unlock and let Razorpay retry
        await releaseTransactionLock(transaction._id, existingTransaction.status);
        throw err;
      } finally {
        session.endSession();
      }

      const { license, parentLicense, isUpgrade } = outcome;
      const paidTransaction = outcome.transaction;

      logger.info("License issued from payment", {
        transactionId: paidTransaction._id,
        licenseId: license._id,
        isUpgrade,
      });
      await recordAudit({
        action: isUpgrade ? "payment.upgrade_fulfilled" : "payment.purchase_fulfilled",
        entityType: "transaction",
        entityId: paidTransaction._id,
        tenantId: paidTransaction.tenantId,
        actorRole: "system",
        after: { licenseId: license._id, amount: paidTransaction.amount },
      });

      await emitLicenseEvent(isUpgrade ? "license.upgraded" : "license.created", license._id, {
        source: "purchase",
        ...(isUpgrade && paidTransaction.upgradeFromLicenseId ? { previousLicenseId: String(paidTransaction.upgradeFromLicenseId) } : {}),
      });
      await accrueCommissions(paidTransaction._id);
        await recordReferralPayment(paidTransaction._id);
      await emitPaymentEvent("payment.succeeded", paidTransaction._id);

      // ==========================================
      // BACKGROUND TASKS (after commit) - GEOTRACK + EMAIL
      // ==========================================
      setImmediate(async () => {
        try {
          await provisionGeoTrackAccount({
            licenseId: license._id.toString(),
            userId: paidTransaction.userId,
            transactionId: paidTransaction._id.toString(),
            parentLicenseId: parentLicense._id.toString(),
            isUpgrade,
          });
        } catch (err) {
          logger.error("GeoTrack provisioning failed", { error: err.message, licenseId: license._id });
        }
      });

      setImmediate(async () => {
        try {
          const user = await User.findById(paidTransaction.userId);

          await sendLicenseActivatedEmail({
            to: user.email,
            userName: user.name || "Customer",
            productName: parentLicense.licenseTypeId.name || "Subscription Plan",
            licenseKey: license.licenseKey,
            expiryDate: license.endDate.toDateString(),
            isUpgrade,
            creditApplied: paidTransaction.proratedCredit || 0,
          });

          const companyUser = await User.findOne({
            role: "company",
            tenantId: parentLicense.tenantId,
            isDeleted: { $ne: true },
          });
          if (companyUser?.email) {
            await sendAllocationConfirmedEmail({
              to: companyUser.email,
              userName: companyUser.name || "Company Admin",
              productName: `${parentLicense.licenseTypeId?.name || "License"} - ${parentLicense.productId?.name || "Product"}`,
              recipientName: user.name || "Customer",
              recipientRole: "customer",
              units: 1,
              remainingUnits: parentLicense.remainingUnits - 1,
              expiryDate: license.endDate.toDateString(),
            });
          }
        } catch (e) {
          logger.error("Purchase emails failed", { error: e.message, transactionId: paidTransaction._id });
        }
      });

      return res.status(200).json({
        message: isUpgrade ? "License upgraded" : "License purchased",
        transactionId: paidTransaction._id,
        licenseId: license._id,
        upgrade: isUpgrade
          ? { creditApplied: paidTransaction.proratedCredit || 0, amountPaid: paidTransaction.amount }
          : null,
      });
    }

    // ==========================================
    // REFUND PROCESSED
    // ==========================================
    if (event === "refund.processed") {
      const refund = payload.payload.refund.entity;

      if (!(await confirmWithRazorpay("refund", refund))) {
        logger.warn("Webhook refund does not match Razorpay; ignored", { refundId: refund.id, paymentId: refund.payment_id });
        return res.status(400).json({ message: "Refund could not be confirmed with Razorpay" });
      }

      const transaction = await Transaction.findOne({
        $or: [
          { refundId: refund.id },
          { transactionId: refund.payment_id }
        ]
      });

      if (!transaction || transaction.status === "REFUNDED") {
        return res.status(200).json({ message: "Already refunded" });
      }

      // Partial refund: record it, keep the license
      if (refund.amount < toPaise(transaction.amount)) {
        await Transaction.updateOne(
          { _id: transaction._id },
          { $push: { "notes.partialRefunds": { refundId: refund.id, amount: refund.amount / 100, at: new Date() } } }
        );
        await reverseCommissions(transaction._id, { refundId: refund.id, refundAmount: refund.amount / 100, full: false });
        await recordReferralRefund(transaction._id, refund.amount / 100, { refundId: refund.id, full: false });
        if (transaction.transactionType === "WALLET_TOPUP") {
          await refundTopUp({ transaction, refundId: refund.id, refundAmount: refund.amount / 100 });
        }
        return res.status(200).json({ message: "Partial refund recorded" });
      }

      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await reverseFulfilment(transaction._id, session);
          if (transaction.transactionType === "WALLET_TOPUP") {
            await refundTopUp({ transaction, refundId: refund.id, refundAmount: refund.amount / 100, session });
          }
        });
      } finally {
        session.endSession();
      }

      await reverseCommissions(transaction._id, { refundId: refund.id, refundAmount: refund.amount / 100, full: true });
      await recordReferralRefund(transaction._id, refund.amount / 100, { refundId: refund.id, full: true });
      logger.info("Refund processed", { transactionId: transaction._id, refundId: refund.id });
      await recordAudit({
        action: "payment.refund_processed",
        entityType: "transaction",
        entityId: transaction._id,
        tenantId: transaction.tenantId,
        actorRole: "system",
        meta: { refundId: refund.id, amount: refund.amount / 100 },
      });
      if (transaction.transactionType === "WALLET_TOPUP") return res.status(200).json({ message: "Refund processed" });
      await emitPaymentEvent("payment.refunded", transaction._id, { refundId: refund.id, refundAmount: refund.amount / 100 });
      if (transaction.transactionType === "USER_LIMIT_UPGRADE") {
        await emitLicenseEvent("license.seats_changed", transaction.licenseId, { reason: "refund" });
      } else if (transaction.createdLicenseId) {
        await emitLicenseEvent("license.revoked", transaction.createdLicenseId, { reason: "refund" });
      }
      return res.status(200).json({ message: "Refund processed" });
    }

    // ==========================================
    // PAYMENT FAILED
    // ==========================================
    if (event === "payment.failed") {
      const payment = payload.payload.payment.entity;
      console.log("\n❌ PAYMENT FAILED:", payment.error_description);

      const transaction = await Transaction.findOne({ orderId: payment.order_id });
      if (!transaction) {
        console.log("⚠️ Transaction not found");
        return res.status(200).json({ message: "Transaction missing" });
      }

      // An order can have several attempts; a failed one must not undo a later success
      if (!["PENDING", "PAYMENT_VERIFIED"].includes(transaction.status) || transaction.createdLicenseId) {
        return res.status(200).json({ message: "Failure ignored: transaction already settled" });
      }

      transaction.status = "FAILED";
      transaction.transactionId = payment.id;
      transaction.failureReason = payment.error_description || "Payment failed";
      await transaction.save();

      console.log("✅ Marked as FAILED");

      return res.status(200).json({ message: "Payment marked failed" });
    }

    // ==========================================
    // UNKNOWN EVENT
    // ==========================================
    console.log("ℹ️ Event ignored:", event);
    return res.status(200).json({ message: "Event not handled" });

  } catch (err) {
    logger.error("Razorpay webhook failed", { error: err.message, stack: err.stack });

    // Non-2xx makes Razorpay retry; handlers above unlock transactions before rethrowing
    return res.status(500).json({ message: "Webhook processing failed" });
  }
};

