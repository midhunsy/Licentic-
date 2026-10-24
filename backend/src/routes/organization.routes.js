import express from "express";
import { protect, restrictTo, denyStaff } from "../middleware/auth.middleware.js";
import { listStaff, createStaff, updateStaff, deactivateStaff, reactivateStaff } from "../controllers/staff.controller.js";
import {
  listOrganizations,
  createOrganization,
  updateOrganization,
  getMyOrganization,
  updateMyOrganization,
} from "../controllers/organization.controller.js";
import { listApiKeys, createApiKey, revokeApiKey } from "../controllers/apiKey.controller.js";
import { listAuditLogs } from "../controllers/audit.controller.js";

// Organizations (tenants), the caller's own organization, its API keys and audit log.
// Mounted on /api, so guards sit on each route rather than router.use (which would
// also catch unknown /api paths).
const router = express.Router();

const company = [protect, restrictTo("company")];
const platformAdmin = [protect, restrictTo("admin")];

// Own organization (company)
router.get("/organization/me", ...company, getMyOrganization);
router.patch("/organization/me", ...company, updateMyOrganization);

// Staff accounts: the owner only (never staff, whatever their permissions)
const owner = [protect, restrictTo("company"), denyStaff];
router.get("/organization/staff", ...owner, listStaff);
router.post("/organization/staff", ...owner, createStaff);
router.patch("/organization/staff/:id", ...owner, updateStaff);
router.post("/organization/staff/:id/deactivate", ...owner, deactivateStaff);
router.post("/organization/staff/:id/reactivate", ...owner, reactivateStaff);

// Platform admin
router.get("/organizations", ...platformAdmin, listOrganizations);
router.post("/organizations", ...platformAdmin, createOrganization);
router.patch("/organizations/:id", ...platformAdmin, updateOrganization);

// Product-app API keys (per organization)
router.get("/api-keys", ...company, listApiKeys);
router.post("/api-keys", ...company, createApiKey);
router.delete("/api-keys/:id", ...company, revokeApiKey);

// Audit trail
router.get("/audit-logs", protect, restrictTo("company", "admin"), listAuditLogs);

export default router;
