import express from "express";
import {
  triggerReminder,
  getUserPeakTime,
  getMyPeakTime
} from "../controllers/Smartreminder.controller.js";
import { protect, restrictTo } from "../middleware/auth.middleware.js";


const router = express.Router();

/**
 * @route   POST /api/smart-reminder/trigger
 * @desc    Manually trigger smart license expiry reminder (Admin only)
 * @access  Private (Admin)
 */
router.post(
  "/trigger",
  protect,
  restrictTo("admin", "company"),
  triggerReminder
);

/**
 * @route   GET /api/smart-reminder/peak-time/:userId
 * @desc    Get peak activity hour for a specific user (Admin only)
 * @access  Private (Admin)
 */
router.get(
  "/peak-time/:userId",
  protect,
  restrictTo("admin", "company"),
  getUserPeakTime
);

/**
 * @route   GET /api/smart-reminder/my-peak-time
 * @desc    Get peak activity hour for current logged-in user
 * @access  Private
 */
router.get(
  "/my-peak-time",
  protect,
  getMyPeakTime
);

export default router;
