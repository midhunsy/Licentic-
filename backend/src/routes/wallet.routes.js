import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import {
  getSettings,
  updateSettings,
  walletOverview,
  listEntries,
  recordBankTopUp,
  adjustWallet,
  myWallet,
  myEntries,
  walletCatalog,
  startTopUp,
  activateCustomer,
  reverseActivation,
  quoteExtraUsersFromWallet,
  addExtraUsers,
} from "../controllers/wallet.controller.js";
import {
  listChannelPartners,
  setChannelPartnerTerms,
  transferCredit,
  markTransferPaid,
  takeBackTransfer,
  quoteActivation,
  renewalsWorklist,
  saveFollowUp,
  partnerDashboard,
} from "../controllers/walletNetwork.controller.js";

// Partners' prepaid credit: partners use their own wallet, organizations set the terms and oversee
const router = express.Router();
router.use(protect);

const partners = restrictTo("distributor", "channel_partner");
router.get("/me", partners, myWallet);
router.get("/me/entries", partners, myEntries);
router.get("/catalog", partners, walletCatalog);
router.post("/top-up", partners, startTopUp);
router.post("/activate", partners, activateCustomer);
router.get("/extra-users/quote", partners, quoteExtraUsersFromWallet);
router.post("/extra-users", partners, addExtraUsers);
router.get("/quote", partners, quoteActivation);
router.get("/dashboard", partners, partnerDashboard);
router.get("/renewals", partners, renewalsWorklist);
router.put("/renewals/:licenseId/follow-up", partners, saveFollowUp);

// Down the hierarchy: a distributor passes credit to their channel partners
const distributor = restrictTo("distributor");
router.get("/channel-partners", distributor, listChannelPartners);
router.put("/channel-partners/:id/terms", distributor, setChannelPartnerTerms);
router.post("/transfers", distributor, transferCredit);
router.post("/transfers/:transferId/paid", distributor, markTransferPaid);
router.post("/transfers/:transferId/take-back", distributor, takeBackTransfer);

const org = restrictTo("admin", "company");
router.get("/settings", org, getSettings);
router.put("/settings", org, updateSettings);
router.get("/overview", org, walletOverview);
router.get("/entries", org, listEntries);
router.post("/record-payment", org, recordBankTopUp);
router.post("/adjust", org, adjustWallet);

// A partner undoes their own within the allowed days; the organization at any time
router.post("/entries/:id/reverse", restrictTo("admin", "company", "distributor", "channel_partner"), reverseActivation);

export default router;
