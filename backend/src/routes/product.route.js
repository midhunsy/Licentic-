import express from "express";
import { protect, restrictTo } from "../middleware/auth.middleware.js";
import validate, {
  validateParams,
} from "../middleware/validateRequest.middleware.js";
import { createProduct, deleteProductById, getAllProducts, getProductById, updateProductById } from "../controllers/product.controller.js";
import { createProductSchema, updateProductSchema } from "../schemas/product.schema.js";
import { licenseIdParamSchema } from "../schemas/license.schema.js";


const router = express.Router();


router.post("/create", protect, restrictTo("company"),validate(createProductSchema), createProduct)
// The platform admin reads every organization's products (dashboard and report filters)
router.get("/", protect, restrictTo("company", "admin"), getAllProducts)
router.get("/:id", protect, restrictTo("company", "admin"), getProductById)
router.patch("/update/:id", protect, restrictTo("company"), validateParams(licenseIdParamSchema), validate(updateProductSchema), updateProductById )
router.delete("/delete/:id", protect, restrictTo("company"), validateParams(licenseIdParamSchema), deleteProductById )




export default router;