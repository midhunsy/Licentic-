import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import { rateLimiter } from "../middleware/rateLimiter.js";
import { previewImport, runImport, exportCustomers } from "../controllers/bulk.controller.js";

// Bulk import from spreadsheets, and the customer export in the same columns
const router = express.Router();
router.use(protect);

const people = restrictTo("company", "distributor", "channel_partner");
// Who may import what (the import itself repeats the dashboard's own rules for every row)
const allowed = (req, res, next) =>
  req.params.type === "partners" ? restrictTo("company")(req, res, next) : people(req, res, next);

router.get("/customers/export", people, exportCustomers);
router.post("/:type/preview", rateLimiter(60, 15), allowed, previewImport);
router.post("/:type/import", rateLimiter(20, 15), allowed, runImport);

export default router;
