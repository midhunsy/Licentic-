import express from "express";
import { heartbeat } from "../controllers/heartbeat.controller.js";
import { productAuth } from "../middleware/auth.middleware.js";

const router = express.Router();
// Called by product apps: needs the x-api-key or a token that can access this license
router.post("/:licenseId", productAuth("licenseId"), heartbeat);
export default router;
