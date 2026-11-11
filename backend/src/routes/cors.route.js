import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import {
  listCorsOrigins,
  createCorsOrigin,
  updateCorsOriginById,
  deleteCorsOriginById,
  requireCorsManager,
} from "../controllers/cors.controller.js";

const router = express.Router();

// Reading the list needs a sign-in too: it maps which sites the API trusts
router.get("/", protect, restrictTo("company", "admin"), listCorsOrigins);
router.post("/", protect, requireCorsManager, createCorsOrigin);
router.patch("/:id", protect, requireCorsManager, updateCorsOriginById);
router.delete("/:id", protect, requireCorsManager, deleteCorsOriginById);

export default router;
