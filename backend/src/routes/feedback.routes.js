import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import { listFeedback, feedbackSummary, newFeedbackCount, exportFeedback, updateFeedback, markAllReviewed } from "../controllers/feedback.controller.js";

// Product feedback for the organization (public submissions: /api/public/feedback/:code)
const router = express.Router();
router.use(protect, restrictTo("company"));

router.get("/", listFeedback);
router.get("/summary", feedbackSummary);
router.get("/count", newFeedbackCount);
router.get("/export", exportFeedback);
router.post("/mark-reviewed", markAllReviewed);
router.patch("/:id", updateFeedback);

export default router;
