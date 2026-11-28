import express from "express";
import { protect, restrictTo, denyStaff } from "../middleware/auth.middleware.js";
import { listFeedback, feedbackSummary, newFeedbackCount, exportFeedback, updateFeedback, markAllReviewed,
  feedbackImage, getFeedbackStorage, saveFeedbackStorage, removeFeedbackStorage, testFeedbackStorage } from "../controllers/feedback.controller.js";

// Product feedback for the organization (public submissions: /api/public/feedback/:code)
const router = express.Router();
router.use(protect, restrictTo("company"));

router.get("/", listFeedback);
router.get("/summary", feedbackSummary);
router.get("/count", newFeedbackCount);
router.get("/export", exportFeedback);
router.post("/mark-reviewed", markAllReviewed);
// Where feedback images are kept (MinIO/S3): the organization owner sets it up
router.get("/storage", getFeedbackStorage);
router.put("/storage", denyStaff, saveFeedbackStorage);
router.delete("/storage", denyStaff, removeFeedbackStorage);
router.post("/storage/test", testFeedbackStorage);
router.get("/:id/images/:index", feedbackImage);
router.patch("/:id", updateFeedback);

export default router;
