import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import {
  getFeatureRegistryByProduct,
  getAllFeatureRegistries,
  createFeatureRegistry,
  updateFeatureRegistry,
  removeFeatureRegistry,
  getFeatureMetaLookup,
} from "../controllers/featureRegistry.controller.js";

const router = express.Router();

router.get("/", getAllFeatureRegistries);
router.get("/meta", getFeatureMetaLookup);
router.post("/", protect, restrictTo("company"), createFeatureRegistry);
router.get("/:productId", getFeatureRegistryByProduct);
router.patch("/:productId", protect, restrictTo("company"), updateFeatureRegistry);
router.delete("/:productId", protect, restrictTo("company"), removeFeatureRegistry);

export default router;