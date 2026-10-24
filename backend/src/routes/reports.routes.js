import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import { exploreLicenses, licenseDetail, removeLicenseDevice, reportSummary, partnerOverview, productSetup, dashboardData } from "../controllers/reports.controller.js";

const router = express.Router();
router.use(protect);

// License explorer: partners see their own part of the tree only
const explorers = restrictTo("admin", "company", "distributor", "channel_partner");
router.get("/licenses", explorers, exploreLicenses);
router.get("/licenses/:id", explorers, licenseDetail);
router.delete("/licenses/:id/devices/:deviceRecordId", restrictTo("admin", "company"), removeLicenseDevice);
router.get("/summary", restrictTo("admin", "company"), reportSummary);
router.get("/partners", restrictTo("admin", "company"), partnerOverview);
router.get("/product-setup", restrictTo("company"), productSetup);
router.get("/dashboard", explorers, dashboardData);

export default router;
