import { Router } from "express";
import { getAllCustomerSupport, updateCustomerSupportStatus, getTicketCount } from "../controllers/customerSupport.controller.js";
import { legacyCreate } from "../controllers/support.controller.js";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import { publicFormLimiter } from "../middleware/rateLimiter.js";

// The older support endpoints (licentic.org's contact form). Tickets now live in the help desk
// (/api/support); these keep working for anything that still calls them.
const router = Router();

// Public: licentic.org's contact form; becomes a help desk ticket with a number, emails and a private link
router.post("/", publicFormLimiter, legacyCreate);

router.get("/", protect, restrictTo("company"), getAllCustomerSupport);
router.get("/count", protect, restrictTo("company"), getTicketCount);
router.patch("/:ticketId", protect, restrictTo("company"), updateCustomerSupportStatus);

export default router;
