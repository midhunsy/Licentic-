import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import validate, {
  validateParams,
} from "../middleware/validateRequest.middleware.js";
import { getUserAnalyticsHistory } from "../controllers/usage.controller.js";

const router = express.Router();

router.get(
  "/user",
  protect,
  restrictTo("admin", "company"),
  getUserAnalyticsHistory)

export default router;