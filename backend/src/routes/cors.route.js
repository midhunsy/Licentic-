import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import {
  listCorsOrigins,
  createCorsOrigin,
  updateCorsOriginById,
  deleteCorsOriginById,
} from "../controllers/cors.controller.js";

const router = express.Router();

router.get("/", listCorsOrigins);
router.post("/", protect, restrictTo("company"), createCorsOrigin);
router.patch("/:id", protect, restrictTo("company"), updateCorsOriginById);
router.delete("/:id", protect, restrictTo("company"), deleteCorsOriginById);

export default router;