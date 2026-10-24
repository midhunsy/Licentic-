import express from "express";
import validate from "../middleware/validateRequest.middleware.js";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import { publicFormLimiter } from "../middleware/rateLimiter.js";
import {
  createPartnerProgram,
  getAllPartnerPrograms,
  getPartnerProgramById,
  assignDistributor,
  updateStatus,
  getPartnerStats,
  resendCredentials,
} from "../controllers/partnerProgram.controller.js";
import {
  PartnerProgramSchema,
  UpdatePartnerProgramStatusSchema,
  AssignDistributorSchema,
} from "../schemas/partnerProgram.schema.js";

const router = express.Router();

// Public route - anyone can apply (rate limited)
router.post("/create", publicFormLimiter, validate(PartnerProgramSchema), createPartnerProgram);

// Protected routes - require authentication
router.use(protect);

// Get all applications (filtered by role)
router.get(
  "/",
  restrictTo("admin", "company", "distributor"),
  getAllPartnerPrograms
);

// Get single application
router.get(
  "/:id",
  restrictTo("admin", "company", "distributor"),
  getPartnerProgramById
);

// Update status (accept/reject)
// Distributors can only update channel_partner applications assigned to them
// Company can update any application
router.patch(
  "/update-status/:id",
  restrictTo("distributor", "company", "admin"),
  validate(UpdatePartnerProgramStatusSchema),
  updateStatus
);

// Assign distributor (only for channel_partner applications)
// Only company/admin can assign
router.patch(
  "/assign-distributor/:id",
  restrictTo("company", "admin"),
  validate(AssignDistributorSchema),
  assignDistributor
);

// Get statistics
router.get(
  "/stats/overview",
  restrictTo("company", "admin"),
  getPartnerStats
);

// Resend credentials email
router.post(
  "/resend-credentials/:id",
  restrictTo("company", "admin"),
  resendCredentials
);

export default router;