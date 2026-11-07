import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import {
  getCommissionSettings,
  updateCommissionSettings,
  commissionOverview,
  listCommissionEntries,
  listPayouts,
  recordPayout,
  recalculateCommissions,
  myCommissions,
} from "../controllers/commission.controller.js";

// Partner commissions: organizations (and the platform admin) manage, partners see their own
const router = express.Router();
router.use(protect);

router.get("/me", restrictTo("distributor", "channel_partner"), myCommissions);

const org = restrictTo("admin", "company");
router.get("/settings", org, getCommissionSettings);
router.put("/settings", org, updateCommissionSettings);
router.get("/overview", org, commissionOverview);
router.get("/entries", org, listCommissionEntries);
router.get("/payouts", org, listPayouts);
router.post("/payouts", org, recordPayout);
router.post("/recalculate", org, recalculateCommissions);

export default router;
