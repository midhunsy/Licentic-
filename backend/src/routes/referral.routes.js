import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import {
  referralOptions,
  listLinks,
  createLink,
  updateLink,
  referralSummary,
  referredClients,
  exportClients,
  clientTimeline,
} from "../controllers/referral.controller.js";
import {
  getProgram,
  saveProgram,
  listRewards,
  rewardTotalsHandler,
  listPayouts,
  recordReferralPayout,
} from "../controllers/referralRewards.controller.js";

// Partner referrals: partners see their own, the organization sees all (public clicks: /api/public/referral)
const router = express.Router();
router.use(protect, restrictTo("company", "distributor", "channel_partner"));

router.get("/options", referralOptions);
router.get("/links", listLinks);
router.post("/links", createLink);
router.patch("/links/:id", updateLink);
router.get("/summary", referralSummary);
router.get("/clients", referredClients);
router.get("/clients/export", exportClients);
router.get("/clients/:id", clientTimeline);

// Rewards: the organization sets the program and pays; partners see their own rewards and payouts
const orgOnly = restrictTo("company");
router.get("/program", getProgram);
router.put("/program", orgOnly, saveProgram);
router.get("/rewards", listRewards);
router.get("/rewards/totals", rewardTotalsHandler);
router.get("/payouts", listPayouts);
router.post("/payouts", orgOnly, recordReferralPayout);

export default router;
