import express from "express";
import { consumeUsage } from "../controllers/usage.controller.js";
import { productAuth } from "../middleware/auth.middleware.js";

const router = express.Router();

// Called by product apps: needs the x-api-key or a token that can access this license
router.post('/consume/:licenseId', productAuth("licenseId"), consumeUsage );

export default router;
