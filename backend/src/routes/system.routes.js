import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import { rateLimiter } from "../middleware/rateLimiter.js";
import { requirePlatformOperator } from "../utils/platformOperator.js";
import { emailStatus, sendTestEmail, retryEmailsNow } from "../controllers/emailHealth.controller.js";

// Platform settings shared by every organization (System Settings)
const router = express.Router();
router.use(protect, requirePlatformOperator("Only the platform's administrators can see email delivery"));

router.get("/email", emailStatus);
router.post("/email/test", rateLimiter(10, 15), sendTestEmail);
router.post("/email/retry", rateLimiter(10, 15), retryEmailsNow);

export default router;
