import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import { rateLimiter } from "../middleware/rateLimiter.js";
import {
  listTickets,
  supportSummary,
  openTicketCount,
  newTicket,
  getTicket,
  postMessage,
  patchTicket,
  rateMine,
  getAttachment,
  listAgents,
  supportMeta,
} from "../controllers/support.controller.js";

// Help desk: the organization (and staff with Support) answers; customers see and raise their own
const router = express.Router();
router.use(protect, restrictTo("company", "admin", "customer"));

router.get("/meta", supportMeta);
router.get("/summary", supportSummary);
router.get("/count", restrictTo("company", "admin"), openTicketCount);
router.get("/agents", restrictTo("company", "admin"), listAgents);
router.get("/tickets", listTickets);
router.post("/tickets", rateLimiter(30, 60), newTicket);
router.get("/tickets/:id", getTicket);
router.post("/tickets/:id/messages", rateLimiter(120, 60), postMessage);
router.patch("/tickets/:id", restrictTo("company", "admin"), patchTicket);
router.post("/tickets/:id/feedback", restrictTo("customer"), rateMine);
router.get("/attachments/:id", getAttachment);

export default router;
