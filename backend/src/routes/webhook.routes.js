import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import {
  listWebhooks,
  createWebhook,
  updateWebhook,
  rotateWebhookSecret,
  deleteWebhook,
  testWebhook,
  listDeliveries,
  retryDelivery,
} from "../controllers/webhook.controller.js";

// Outbound webhook endpoints of the caller's organization (company; staff with "settings")
const router = express.Router();
router.use(protect, restrictTo("company"));

router.get("/", listWebhooks);
router.post("/", createWebhook);
router.post("/deliveries/:deliveryId/retry", retryDelivery);
router.patch("/:id", updateWebhook);
router.delete("/:id", deleteWebhook);
router.post("/:id/rotate-secret", rotateWebhookSecret);
router.post("/:id/test", testWebhook);
router.get("/:id/deliveries", listDeliveries);

export default router;
