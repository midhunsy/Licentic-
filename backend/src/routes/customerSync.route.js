import express from "express";
import { verifyApiKey } from "../middleware/apiKey.middleware.js";
import {
  syncCustomer,
  checkCustomerExists,
  loginCustomer,
  syncCustomerPassword,  
} from "../controllers/customerSync.controller.js";



const router = express.Router();
router.use(verifyApiKey);


router.post("/customer-sync", verifyApiKey, syncCustomer);
//router.get("/customers", verifyApiKey, getCustomers);
router.post("/customer-exists", verifyApiKey, checkCustomerExists);

router.post("/customer-login",verifyApiKey, loginCustomer);
router.post("/customer-password-sync",verifyApiKey,syncCustomerPassword);


export default router;
