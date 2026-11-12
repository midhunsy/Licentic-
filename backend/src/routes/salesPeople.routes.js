import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import { listSalesPeople, createSalesPerson, updateSalesPerson, deactivateSalesPerson } from "../controllers/salesPeople.controller.js";

// A partner's (or the organization's) own sales team
const router = express.Router();
router.use(protect, restrictTo("company", "distributor", "channel_partner"));

router.get("/", listSalesPeople);
router.post("/", createSalesPerson);
router.patch("/:id", updateSalesPerson);
router.delete("/:id", deactivateSalesPerson);

export default router;
