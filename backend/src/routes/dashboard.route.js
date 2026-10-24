import express from "express";
import mongoose from "mongoose";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import ApiError from "../utils/ApiError.js";
import licenseModel from "../models/license.model.js";
import {
  getOverviewData,
  getDistributorDetails,
  getChannelPartnerDetails,
  getPartnerCustomers,
  getProductLicenseDetailsDistributorController,
  getProductLicenseDetailsCPController
} from "../controllers/dashboard.controller.js";

import { exportDashboard } from '../controllers/dashboard.export.controller.js';


const router = express.Router();

router.use(protect);

// A distributor may only drill into partners it allocated licenses to
const partnerInScope = async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.userId)) return next(new ApiError(400, "Invalid user ID"));
  if (["company", "admin"].includes(req.user.role)) return next();
  if (String(req.params.userId) === String(req.user.userid)) return next();

  const myLicenseIds = await licenseModel.find({ ownerUserId: req.user.userid }).distinct("_id");
  const allocatedByMe = await licenseModel.exists({
    ownerUserId: req.params.userId,
    parentLicenseId: { $in: myLicenseIds },
  });
  if (!allocatedByMe) return next(new ApiError(403, "This partner is not in your network"));
  next();
};

router.get("/overview", getOverviewData);
// Export only reads the caller's own company pools, so every role gets its own (possibly empty) report
router.get('/export', exportDashboard);

router.get('/distributor/product/:productName/details',
  restrictTo("distributor"),
  getProductLicenseDetailsDistributorController
);
router.get("/distributor/:distributorId", restrictTo("company", "admin"), getDistributorDetails);
router.get("/channel-partner/:channelPartnerId", restrictTo("company", "admin"), getChannelPartnerDetails);
router.get(
  "/partner/:userId/customers",
  restrictTo("company", "admin", "distributor"),
  partnerInScope,
  getPartnerCustomers
);
router.get('/product-licenses/:productName', restrictTo("channel_partner", "distributor"), getProductLicenseDetailsCPController);

export default router;
