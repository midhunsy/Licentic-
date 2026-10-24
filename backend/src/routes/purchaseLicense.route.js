import express from "express";
import { getCustomerLicense } from "../controllers/purchaseLicense.controller.js";
import { productAuth } from "../middleware/auth.middleware.js";
const router = express.Router();

// Product apps: x-api-key, or the customer's own token (checked in the controller)
router.get("/actve-license/:email", productAuth(null), getCustomerLicense)
// router.get("/actve-license2/:email", getCustomerLicense2)

export default router;