/**
 * Public integration API v1 (see controllers/v1.controller.js and the Developers page).
 * Every route needs an organization API key: x-api-key: lk_... or Authorization: Bearer lk_...
 */
import express from "express";
import { resolveApiKey } from "../middleware/auth.middleware.js";
import { runWithContext } from "../utils/requestContext.js";
import { rateLimiter } from "../middleware/rateLimiter.js";
import {
  V1Error,
  validateLicense,
  getLicense,
  listCustomerLicenses,
  activateDevice,
  deactivateDevice,
  listDevices,
  recordUsage,
  heartbeat,
  submitFeedback,
  extendLicense,
  createSupportTicket,
  listSupportTickets,
  getSupportTicket,
  replySupportTicket,
  rateSupportTicket,
  v1ErrorHandler,
} from "../controllers/v1.controller.js";

const router = express.Router();

// 600 requests per minute per client IP
router.use(rateLimiter(600, 1));

router.use(async (req, res, next) => {
  try {
    const bearer = req.get("authorization")?.match(/^Bearer\s+(lk_\S+)$/i)?.[1];
    const key = req.get("x-api-key") || bearer;
    if (!key) throw new V1Error(401, "API_KEY_REQUIRED", "Send your organization API key in the x-api-key header");
    const integration = await resolveApiKey(key);
    if (!integration) throw new V1Error(401, "INVALID_API_KEY", "The API key is invalid or revoked");
    req.integration = integration;
    const context = integration.legacy ? { bypass: true, integration: true } : { tenantId: integration.tenantId, integration: true };
    runWithContext(context, () => next());
  } catch (err) {
    next(err);
  }
});

router.post("/licenses/validate", validateLicense);
router.get("/licenses/:licenseKey", getLicense);
router.get("/licenses/:licenseKey/devices", listDevices);
router.post("/licenses/:licenseKey/activate", activateDevice);
router.post("/licenses/:licenseKey/deactivate", deactivateDevice);
router.post("/licenses/:licenseKey/usage", recordUsage);
router.post("/licenses/:licenseKey/heartbeat", heartbeat);
router.get("/customers/:email/licenses", listCustomerLicenses);
router.post("/feedback", submitFeedback);
// Refer & Earn and similar rewards: add days to a subscription (idempotent per referenceId)
router.post("/license/extend", extendLicense);
router.post("/licenses/extend", extendLicense);
// Support tickets raised from inside a product, for its customers
router.post("/support/tickets", createSupportTicket);
router.get("/support/tickets", listSupportTickets);
router.get("/support/tickets/:number", getSupportTicket);
router.post("/support/tickets/:number/messages", replySupportTicket);
router.post("/support/tickets/:number/feedback", rateSupportTicket);

router.use((req, res, next) => next(new V1Error(404, "NOT_FOUND", `No API v1 route ${req.method} ${req.path}`)));
router.use(v1ErrorHandler);

export default router;
