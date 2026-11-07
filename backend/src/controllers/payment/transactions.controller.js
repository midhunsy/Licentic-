// Transaction details, history, invoices, refunds and stuck-payment recovery
import Transaction from "../../models/transaction.model.js";
import { generateInvoicePdf } from "../../services/invoice.service.js";
import logger from "../../config/logger.config.js";
import { recordAudit } from "../../services/audit.service.js";
import { razorpay } from "./shared.js";
import { balanceOf } from "../../services/wallet.service.js";

// ============================================================================
// RECOVER STUCK PROCESSING TRANSACTIONS (run via cron or admin endpoint)
// ============================================================================
export const recoverStuckTransactions = async (req, res) => {
  const STUCK_THRESHOLD_MINUTES = 15;
  const cutoff = new Date(Date.now() - STUCK_THRESHOLD_MINUTES * 60 * 1000);

  const stuck = await Transaction.updateMany(
    { status: "PROCESSING", processingStartedAt: { $lt: cutoff } },
    { $set: { status: "FAILED", failureReason: "Processing timeout - auto-recovered" } }
  );

  logger.warn("Recovered stuck transactions", { count: stuck.modifiedCount });
  return res.status(200).json({ recovered: stuck.modifiedCount });
};

// GET TRANSACTION DETAILS
export const getTransactionById = async (req, res) => {
  try {
    const { transactionId } = req.params;

    const transaction = await Transaction.findById(transactionId)
      .populate("licenseTypeId");

    if (!transaction) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    let nextBillingDate = null;
    if (transaction.licenseTypeId?.validityDays) {
      nextBillingDate = new Date(transaction.createdAt);
      nextBillingDate.setDate(
        nextBillingDate.getDate() + transaction.licenseTypeId.validityDays
      );
    }

    return res.status(200).json({
      transactionId: transaction._id,
      plan: transaction.licenseTypeId?.name,
      amount: transaction.amount,
      currency: transaction.currency,
      status: transaction.status,
      paymentId: transaction.transactionId,
      nextBilling: nextBillingDate,
      createdAt: transaction.createdAt,
      subtotal: transaction.subtotal,
      gstAmount: transaction.gstAmount,
      invoiceNumber: transaction.invoiceNumber || null,
      invoiceDate: transaction.invoiceDate || null,
      creditNoteNumber: transaction.creditNoteNumber || null,
      tax: transaction.tax?.sacCode ? transaction.tax : null,
    });
  } catch (error) {
    console.error("âŒ getTransactionById Error:", error);
    return res.status(500).json({ message: "Failed to fetch transaction" });
  }
};

// INITIATE REFUND
export const initiateRefund = async (req, res) => {
  try {
    const { transactionId, reason } = req.body;

    const transaction = await Transaction.findById(transactionId);
    // Plan purchases settle as PAYMENT_VERIFIED, renewals as SUCCESS; free plans have nothing to refund
    if (
      !transaction ||
      !["PAYMENT_VERIFIED", "SUCCESS"].includes(transaction.status) ||
      !transaction.transactionId ||
      !(transaction.amount > 0)
    ) {
      return res.status(400).json({ message: "Invalid transaction" });
    }

    if (transaction.transactionType === "WALLET_TOPUP") {
      const credit = transaction.notes?.wallet?.credit || 0;
      const balance = await balanceOf(transaction.tenantId, transaction.userId);
      if (transaction.notes?.wallet?.offline) {
        return res.status(400).json({ message: "This top-up was paid by bank: refund it by bank and correct the wallet" });
      }
      if (balance < credit) {
        return res.status(400).json({ message: `The partner has already spent this credit (balance ₹${balance}, top-up ₹${credit})` });
      }
    }

    const refund = await razorpay.payments.refund(
      transaction.transactionId,
      {
        amount: Math.round(transaction.amount * 100), // Razorpay needs integer paise
        notes: { reason: reason || "Admin refund" }
      }
    );

    transaction.status = "REFUND_INITIATED";
    transaction.refundId = refund.id;
    await transaction.save();
    await recordAudit({ action: "payment.refund_initiate", entityType: "transaction", entityId: transaction._id, meta: { amount: transaction.amount, reason }, req });

    return res.json({
      success: true,
      message: "Refund initiated",
      refundId: refund.id
    });
  } catch (err) {
    console.error("âŒ Refund Error:", err);
    return res.status(500).json({ message: "Refund initiation failed" });
  }
};

// DOWNLOAD INVOICE PDF
export const downloadInvoice = async (req, res, next) => {
  try {
    const { transactionId } = req.params;
    const kind = req.query.type === "credit-note" ? "credit-note" : "invoice";
    await generateInvoicePdf(transactionId, res, kind);
  } catch (err) {
    console.error("❌ downloadInvoice Error:", err);
    next(err);
  }
};

// GET ALL TRANSACTIONS FOR LOGGED-IN USER
export const getMyTransactions = async (req, res) => {
  try {
    // A logged-in user only ever sees their own history; company/admin and the
    // integration key may ask for a specific user.
    const isPrivileged = req.integration || ["company", "admin"].includes(req.user?.role);
    const userId = req.user && !isPrivileged
      ? req.user.userid
      : req.query.userId || req.body?.userId;

    if (!userId) {
      return res.status(400).json({ message: "userId is required" });
    }

    // Paid purchases settle as PAYMENT_VERIFIED, renewals as SUCCESS; refunded ones keep their invoice and credit note
    const transactions = await Transaction.find({
      userId: userId,
      status: { $in: ["PAYMENT_VERIFIED", "SUCCESS", "REFUND_INITIATED", "REFUNDED"] },
      amount: { $gt: 0 },
    })
      .populate({
        path: "licenseId",
        populate: { path: "licenseTypeId", select: "name" },
      })
      .sort({ createdAt: -1 });

    console.log("Transactions found:", transactions.length);

    return res.status(200).json({
      transactions: transactions.map((t) => ({
        _id:          t._id,
        plan:         t.licenseId?.licenseTypeId?.name ?? "Plan",
        billingCycle: t.billingCycle,
        amount:       t.amount,
        status:       t.status,
        createdAt:    t.createdAt,
        invoiceNumber:    t.invoiceNumber || null,
        creditNoteNumber: t.creditNoteNumber || null,
      })),
    });
  } catch (err) {
    console.error("getMyTransactions Error:", err.message, err.stack);
    return res.status(500).json({ message: err.message });
  }
};

