import express from "express";
import { protect, restrictTo, productAuth, transactionAccess, identifyCaller } from "../middleware/auth.middleware.js";
import { checkoutAccess } from "../middleware/checkoutAccess.middleware.js";
import {
  createOrder,
  verifyPayment,
  razorpayWebhookHandler,
  getTransactionById,
  initiateRefund,
  downloadInvoice,
  createOrderForUserUpgrade,
  recoverStuckTransactions,
  getMyTransactions,
} from "../controllers/payment.controller.js";

const router = express.Router();

// Create Razorpay Order
// A payment can only be started by the product app, the customer, or Licentic checkout
router.post("/create-order", identifyCaller, checkoutAccess, createOrder);

// Verify successful payment
router.post("/verify-payment", verifyPayment);

// Create Razorpay order for user upgrade
router.post(
  "/create-order-user-upgrade", 
  protect,
  createOrderForUserUpgrade
);

// Get transaction details (for Success page)
// Transaction details, invoices and history: integration key, company, or the paying user only
router.get(
  "/transaction/:transactionId",
  productAuth(null),
  transactionAccess(),
  getTransactionById
);

// Download Invoice PDF
router.get("/invoice/:transactionId", productAuth(null), transactionAccess(), downloadInvoice);

// Get all transactions
router.get("/my-transactions", productAuth(null), getMyTransactions);

// Initiate Refund (Admin only)
router.post(
  "/refund",
  protect,
  restrictTo("company"),
  initiateRefund
);

// Recover stuck PROCESSING transactions (Admin only)
router.post(
  "/recover-stuck-transactions",
  protect,
  restrictTo("company"),
  recoverStuckTransactions
);

export default router;