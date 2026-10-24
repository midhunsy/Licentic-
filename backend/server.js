import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { fileURLToPath } from "url";
import logger from "./src/config/logger.config.js";

import { startAllCrons } from "./src/cron/index.js";
import { cronEnabled } from "./src/utils/jobLock.js";

// 🔥 Resolve absolute path correctly (ESM-safe)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ✅ LOAD .env from backend folder
dotenv.config({
  path: path.join(__dirname, ".env"),
});

// Refuse to start with a missing or trivially short signing secret
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  logger.error("JWT_SECRET is missing or shorter than 32 characters. Refusing to start.");
  process.exit(1);
}
if (!process.env.EXTERNAL_API_KEY) {
  logger.warn("EXTERNAL_API_KEY is not set: product-app endpoints will only accept user tokens.");
}

if (!process.env.MICROSOFT_CLIENT_SECRET) {
  logger.error("MICROSOFT_CLIENT_SECRET is missing. Email service will not work.");
}

logger.info("Starting server", {
  NODE_ENV: process.env.NODE_ENV,
  PORT: process.env.PORT,
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET ? "Loaded" : "Missing",
  MICROSOFT_CLIENT_SECRET: process.env.MICROSOFT_CLIENT_SECRET ? "Loaded" : "Missing",
});
import app from "./src/app.js";
import { connectDB } from "./src/config/db.config.js";

const PORT = process.env.PORT || 4000;

// Connect to database
connectDB();

// Start server
const server = app.listen(PORT, () => {
  logger.info(`Server running on http://localhost:${PORT}`, {
    environment: process.env.NODE_ENV || 'development',
  });
});

// ==========================================
// START ALL CRON JOBS
// ==========================================
logger.info(cronEnabled() ? "Initializing cron jobs (locked: one instance runs each tick)" : "CRON_ENABLED=false: cron jobs disabled on this instance");

startAllCrons();

// ==========================================
// GRACEFUL SHUTDOWN
// ==========================================
// Finish in-flight requests, then close the DB; force-exit if that takes over 15 s
const shutdown = (signal) => {
  logger.info(`${signal} received: closing HTTP server`);
  setTimeout(() => process.exit(1), 15000).unref();
  server.close(async () => {
    logger.info("HTTP server closed");
    await mongoose.connection.close().catch(() => {});
    process.exit(0);
  });
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logger.error('UNHANDLED REJECTION! Shutting down', { error: err?.message, stack: err?.stack });
  server.close(() => {
    process.exit(1);
  });
});

export default server;
