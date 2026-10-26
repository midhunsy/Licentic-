import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import { listActivity } from "../controllers/activity.controller.js";

// Activity log for every signed-in role, each scoped to their own part (see the controller)
const router = express.Router();
router.get("/", protect, listActivity);

export default router;
