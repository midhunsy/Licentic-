import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import {
  requestOptions,
  createStockRequest,
  listStockRequests,
  pendingStockCount,
  cancelStockRequest,
  rejectStockRequest,
} from "../controllers/stockRequest.controller.js";

// Partners ask their upline for more licenses; filled through POST /api/license/allocate
const router = express.Router();
router.use(protect);

const partners = restrictTo("distributor", "channel_partner");
router.get("/options", partners, requestOptions);
router.post("/", partners, createStockRequest);
router.post("/:id/cancel", partners, cancelStockRequest);

router.get("/", restrictTo("company", "distributor", "channel_partner"), listStockRequests);
router.get("/count", restrictTo("company", "distributor", "channel_partner"), pendingStockCount);
router.post("/:id/reject", restrictTo("company", "distributor"), rejectStockRequest);

export default router;
