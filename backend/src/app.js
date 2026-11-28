import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import ApiError from "./utils/ApiError.js";
import cors from "cors";
import morgan from "morgan";
import logger from "./config/logger.config.js";
import cookieParser from "cookie-parser";
import helmet from "helmet";

// Routes
import corsRoute from "./routes/cors.route.js";
import authRoutes from "./routes/user.route.js";
import licenseRoutes from "./routes/license.route.js";
import analyticsRoutes from "./routes/analytics.route.js";
import productRoutes from "./routes/product.route.js";
import licenseTypeRoutes from "./routes/licenseType.route.js";
import dashboardRoutes from "./routes/dashboard.route.js";
import externalPurchaseRoutes from "./routes/purchaseLicense.route.js";
import partnerProgramRoutes from "./routes/partnerProgram.route.js";
import customerSyncRoutes from "./routes/customerSync.route.js";
import purchaseRoutes from "./routes/purchase.route.js";
import paymentRoutes from "./routes/payment.route.js";
import usageRoutes from "./routes/usage.route.js";
import featureRegistryRoute from "./routes/featureRegistry.route.js";
import renewalRoutes from "./routes/renewal.routes.js";
import  customerSupportRoutes  from "./routes/customerSupport.routes.js";
import ReminderRoutes from "./routes/Smartreminder.route.js";
import heartbeatRoute from "./routes/heartbeat.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import alertRoutes, { distributorRouter } from "./routes/alert.routes.js";
import organizationRoutes from "./routes/organization.routes.js";
import webhookRoutes from "./routes/webhook.routes.js";
import v1Routes from "./routes/v1.routes.js";
import reportsRoutes from "./routes/reports.routes.js";

// Middleware
import { errorHandler, notFound } from "./middleware/error.middleware.js";
import { rateLimiter } from "./middleware/rateLimiter.js";
import { requestId } from "./middleware/requestId.middleware.js";
import { protect, restrictTo } from "./middleware/auth.middleware.js";

// Controllers
import { razorpayWebhookHandler } from "./controllers/payment.controller.js";


// Config
import { heartbeat } from "./controllers/heartbeat.controller.js";
import { isOriginAllowed } from "./services/corsStore.js";
import { activityTracker } from "./services/activity.service.js";
import activityRoutes from "./routes/activity.routes.js";
import commissionRoutes from "./routes/commission.routes.js";
import { sanitizeBody } from "./middleware/sanitize.middleware.js";
import stockRequestRoutes from "./routes/stockRequest.routes.js";
import walletRoutes from "./routes/wallet.routes.js";
import { publicCors, getPublicPricing, getPricingWidget, getCheckoutPlan } from "./controllers/publicPricing.controller.js";
import { submitPublicFeedback, getFeedbackWidget } from "./controllers/feedback.controller.js";
import feedbackRoutes from "./routes/feedback.routes.js";
import systemRoutes from "./routes/system.routes.js";
import referralRoutes from "./routes/referral.routes.js";
import { visitReferral } from "./controllers/referral.controller.js";
import { registerFromApp } from "./controllers/register.controller.js";
import supportRoutes from "./routes/support.routes.js";
import { publicTicket, publicReply, publicRate, publicAttachment, publicCreate, supportWidget } from "./controllers/support.controller.js";
import salesPeopleRoutes from "./routes/salesPeople.routes.js";
import bulkRoutes from "./routes/bulk.routes.js";

const app = express();

// Behind nginx: take the client IP from X-Forwarded-For (one proxy hop) so rate limits are per client
// (TRUST_PROXY=2 when another TLS proxy / load balancer sits in front of nginx)
app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);
app.disable("x-powered-by");

// Every request gets an ID first, so all its log lines and any error can be traced
app.use(requestId);
// Then activity tracking: every change ends up in the audit log (see services/activity.service.js)
app.use(activityTracker);

// ==========================================
// 1️⃣ RAW WEBHOOK - MUST BE BEFORE JSON PARSER
// ==========================================
app.post(
  "/api/payment/webhook",
  express.raw({ type: "application/json" }),
  razorpayWebhookHandler
);

// ==========================================
// 2️⃣ PARSERS FOR ALL OTHER ROUTES
// ==========================================
// Bodies are capped at 100 kB, except a user's own background photo (resized in the browser)
const jsonBody = express.json();
const largeJsonBody = express.json({ limit: "2mb" });
// Support messages may carry up to 5 screenshots of 3 MB (sent as base64)
const supportJsonBody = express.json({ limit: "22mb" });
// Larger bodies only where they are expected: a background photo, a spreadsheet's rows, screenshots
const largeBodyPaths = (path) => path === "/api/user/me/background" || path === "/api/auth/me/background" || path.startsWith("/api/bulk/");
const supportBodyPaths = (path) =>
  path.startsWith("/api/support/") || path.startsWith("/api/public/support/") || path.startsWith("/api/v1/support/") ||
  path === "/api/v1/feedback" || path.startsWith("/api/public/feedback/");
app.use((req, res, next) => (supportBodyPaths(req.path) ? supportJsonBody : largeBodyPaths(req.path) ? largeJsonBody : jsonBody)(req, res, next));
app.use(express.urlencoded({ extended: true }));
// No database operators ($ne, $gt...) from request bodies reach a query
app.use(sanitizeBody);

// ==========================================
// 3️⃣ MIDDLEWARE
// ==========================================
app.use(morgan((tokens, req, res) => {
  return JSON.stringify({
    service: "lms-backend",
    type: "http",
    requestId: req.id,
    method: tokens.method(req, res),
    url: tokens.url(req, res),
    status: Number(tokens.status(req, res)),
    responseTime: Number(tokens["response-time"](req, res)),
    contentLength: tokens.res(req, res, "content-length"),
    userAgent: tokens["user-agent"](req, res),
    remoteAddr: tokens["remote-addr"](req, res),
    timestamp: tokens.date(req, res, "iso"),
  });
}));

// Public pricing for product websites: any site may read it (no credentials), so it sits
// before the dashboard's CORS allow-list. See controllers/publicPricing.controller.js
app.use("/api/public", publicCors);
app.get("/api/public/pricing/:code", rateLimiter(600, 5), getPublicPricing);
app.get("/api/public/pricing-widget.js", rateLimiter(600, 5), getPricingWidget);
app.get("/api/public/checkout/:licenseId", rateLimiter(600, 5), getCheckoutPlan);
// Feedback forms on product websites: any site may post (no cookies), 20 per hour per visitor
app.post("/api/public/feedback/:code", rateLimiter(20, 60), submitPublicFeedback);
app.get("/api/public/feedback-widget.js", rateLimiter(600, 5), getFeedbackWidget);
// A click on a partner referral link (/r/<code> in the dashboard): records it, returns where to go
app.post("/api/public/referral/:code/visit", rateLimiter(120, 1), visitReferral);
// Sign-up from inside a product (e.g. the TallyConnect agent): customer + free-plan license + password
// link. No key needed (desktop apps can't keep one secret); free plans only, 20 per hour per IP
app.options("/api/external/register", publicCors);
app.post("/api/external/register", publicCors, rateLimiter(20, 60), registerFromApp);
// Support: a product website's form or widget raises a ticket (no key; 10 per hour per visitor), and
// the customer follows it through the private link emailed to them
app.get("/api/public/support-widget.js", rateLimiter(600, 5), supportWidget);
app.get("/api/public/support/t/:token", rateLimiter(120, 1), publicTicket);
app.post("/api/public/support/t/:token/messages", rateLimiter(30, 10), publicReply);
app.post("/api/public/support/t/:token/feedback", rateLimiter(20, 10), publicRate);
app.get("/api/public/support/t/:token/attachments/:id", rateLimiter(300, 1), publicAttachment);
app.post("/api/public/support/:code", rateLimiter(10, 60), publicCreate);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-api-key",
      "x-request-id",
    ],
    exposedHeaders: ["X-Request-Id"],
    preflightContinue: false,
    optionsSuccessStatus: 204,
  })
);

app.use(cookieParser());
app.use(helmet());

// ==========================================
// 4️⃣ API ROUTES
// ==========================================

// External/Public Routes
app.use("/api/external", externalPurchaseRoutes);
app.use("/api/external", customerSyncRoutes);
app.use("/api/lms", purchaseRoutes);
app.use("/api/payment", paymentRoutes);

// Protected Routes
app.use("/api/user", authRoutes); 
app.use("/api/auth", authRoutes);
app.use("/api/license", licenseRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/product", productRoutes);
app.use("/api/licenseType", licenseTypeRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/feature-registry", featureRegistryRoute);
app.use("/api/partner-program", partnerProgramRoutes);
app.use("/api/usage", usageRoutes);
app.use("/api/renewal", renewalRoutes);
app.use("/api/customer-support", customerSupportRoutes);
app.use("/api/support", supportRoutes); // help desk: tickets, conversation, images, stages, ratings
app.use("/api/smart-reminder", ReminderRoutes);
app.use("/api/heartbeat", heartbeatRoute);
app.use("/api/alerts", alertRoutes);
app.use("/api/alerts", distributorRouter);
app.use("/api/cors-config", corsRoute);
app.use("/api/v1", v1Routes); // public integration API (organization API keys)
app.use("/api/webhooks", webhookRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/activity", activityRoutes); // activity log for every role, scoped to their part
app.use("/api/commissions", commissionRoutes); // partner commissions: rates, earnings, payouts
app.use("/api/stock-requests", stockRequestRoutes); // partners asking their upline for more licenses
app.use("/api/wallet", walletRoutes); // partners' prepaid credit
app.use("/api/feedback", feedbackRoutes); // what customers say about each product
app.use("/api/system", systemRoutes); // platform settings: email delivery health and test
app.use("/api/referrals", referralRoutes); // partner referral links, clicks, sign-ups and purchases
app.use("/api/sales-people", salesPeopleRoutes); // a partner's (or the organization's) own sales team
app.use("/api/bulk", bulkRoutes); // spreadsheet import (customers, partners, allocations) and customer export
app.use("/api", organizationRoutes); // /organization/me, /organizations, /api-keys, /audit-logs

// ==========================================
// 5️⃣ DEFAULT & HEALTH CHECK ROUTES
// ==========================================

app.get("/", (req, res) => {
  res.status(200).json({ 
    message: "API is running...",
    version: "1.0.0",
    environment: process.env.NODE_ENV || 'development'
  });
});

// Liveness: the process is up (container restarts when this fails)
app.get("/health", rateLimiter(300, 5), (req, res) => {
  res.status(200).json({
    status: "OK",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Readiness: the database answers (load balancers stop sending traffic when this fails)
const readiness = async (req, res) => {
  const started = Date.now();
  let database = "down";
  try {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db.admin().ping();
      database = "up";
    }
  } catch {
    database = "down";
  }
  const ready = database === "up";
  res.status(ready ? 200 : 503).json({
    status: ready ? "READY" : "NOT_READY",
    database,
    latencyMs: Date.now() - started,
    timestamp: new Date().toISOString(),
  });
};
app.get("/health/ready", rateLimiter(300, 5), readiness);
app.get("/api/health", rateLimiter(300, 5), readiness);

// API description generated by `npm run openapi` (import into Postman / Swagger Editor)
const openApiFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "api-docs", "openapi.json");
app.get("/api/docs/openapi.json", rateLimiter(60, 5), (req, res, next) => {
  if (!fs.existsSync(openApiFile)) return next(new ApiError(404, "API description not generated: run npm run openapi"));
  res.type("application/json").sendFile(openApiFile);
});

// JavaScript SDK for applications integrating with API v1 (public file, no secrets)
const sdkFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "sdk", "licentic.js");
app.get("/api/developers/sdk/licentic.js", rateLimiter(60, 5), (req, res) => {
  res.type("application/javascript").setHeader("Content-Disposition", "attachment; filename=licentic.js");
  res.sendFile(sdkFile);
});

// Favicon (prevent 404)
app.get('/favicon.ico', (req, res) => res.status(204).end());

// ==========================================
// 6️⃣ ROLE-BASED ACCESS TEST ROUTES
// ==========================================

app.get("/access/admin", protect, restrictTo("admin"), (req, res) => {
  res.status(200).json({ message: "Welcome, Admin!", user: req.user });
});

app.get("/access/distributor", protect, restrictTo("distributor"), (req, res) => {
  res.status(200).json({ message: "Welcome, Distributor!", user: req.user });
});

app.get("/access/channel_partner", protect, restrictTo("channel_partner"), (req, res) => {
  res.status(200).json({ message: "Welcome, Channel Partner!", user: req.user });
});

app.get("/access/customer", protect, restrictTo("customer"), (req, res) => {
  res.status(200).json({ message: "Welcome, Customer!", user: req.user });
});

app.get("/access/company", protect, restrictTo("company"), (req, res) => {
  res.status(200).json({ message: "Welcome, Company!", user: req.user });
});

// ==========================================
// 7️⃣ ERROR HANDLING MIDDLEWARE
// ==========================================
app.use(notFound);
app.use(errorHandler);

export default app; 
