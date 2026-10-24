import express from "express";
import {
  createLicenseType,
  getAllLicenseTypes,
  getLicenseTypeById,
  updateLicenseType,
  deleteLicenseType,
} from "../controllers/licenseType.controller.js";

import { protect, restrictTo } from "../middleware/auth.middleware.js";
import validate from "../middleware/validateRequest.middleware.js";
import { licTypeCreateSchema } from "../schemas/licenseType.schema.js";

const router = express.Router();

router.use(protect);
router.use(restrictTo("admin", "company"));

router.get("/test", (req, res) => {
  res.send("License Type Route is working");
});

// ===============================
//  CREATE LICENSE TYPE
// ===============================
    

router.post("/create",  validate(licTypeCreateSchema), createLicenseType);
router.get("/", getAllLicenseTypes);
router.get("/:id", getLicenseTypeById);
router.patch("/update/:id", updateLicenseType);
router.delete("/delete/:id", deleteLicenseType);

export default router;
