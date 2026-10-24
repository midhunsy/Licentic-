import { Router } from "express";
import { 
  createCustomerSupport,
  getAllCustomerSupport,
  updateCustomerSupportStatus,
  getTicketCount
} from "../controllers/customerSupport.controller.js";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import { publicFormLimiter } from "../middleware/rateLimiter.js";

const router = Router();

// Public route - Create new support ticket (no auth required, rate limited)
router.post("/", publicFormLimiter, createCustomerSupport);

// Protected routes - Only for company role
router.get("/", protect, restrictTo("company"), getAllCustomerSupport);
router.get("/count", protect, restrictTo("company"), getTicketCount);
router.patch("/:ticketId", protect, restrictTo("company"), updateCustomerSupportStatus);

export default router;