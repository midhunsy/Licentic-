/**
 * Self-contained test runner: starts an in-memory MongoDB replica set, boots the
 * API against it with all outbound integrations disabled, seeds privileged test
 * users directly in the database, then runs the smoke test against it.
 *
 * Usage: node src/scripts/test-harness.mjs
 */
import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.TEST_PORT || "4100";

// Must be set before any app module loads: dotenv never overrides existing vars, so
// blanking every known setting keeps the real .env (production credentials, warn mode,
// organization name...) out of tests. Only the values below apply.
import { isolateFromDotenv } from "./isolate-env.mjs";
isolateFromDotenv();
// Feedback images come from a stand-in MinIO that checks signatures like the real one
const { startFakeMinio, FAKE_MINIO } = await import("./fake-minio.mjs");
const fakeMinio = await startFakeMinio();
Object.assign(process.env, {
  MINIO_ENDPOINT: fakeMinio.endpoint,
  MINIO_BUCKET: "feedback",
  MINIO_BUCKETS: "",
  MINIO_ACCESS_KEY: FAKE_MINIO.accessKey,
  MINIO_SECRET_KEY: FAKE_MINIO.secretKey,
  NODE_ENV: "test",
  PORT,
  JWT_SECRET: "test-jwt-secret-please-change-0123456789abcdef",
  EXTERNAL_API_KEY: "test-external-api-key",
  RAZORPAY_KEY_ID: "rzp_test_dummy",
  RAZORPAY_KEY_SECRET: "rzp_test_dummy_secret",
  RAZORPAY_WEBHOOK_SECRET: "test-webhook-secret",
  MICROSOFT_TENANT_ID: "",
  MICROSOFT_CLIENT_ID: "",
  MICROSOFT_CLIENT_SECRET: "",
  EMAIL_FROM: "",
  GEOTRACK_WEBHOOK_URL: "",
  GEOTRACK_WEBHOOK_SECRET: "test-geotrack-secret",
  LMS_WEBHOOK_SECRET: "test-lms-webhook-secret",
  FRONTEND_URL: "http://localhost:5173",
  CLIENT_URL: "http://localhost:5173",
  RATE_LIMIT_DISABLED: "true",
  AUTO_RENEW_MODE: "charge",
  CRON_ENABLED: "false",
});

const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
process.env.MONGODB_URI = replSet.getUri("licentic_test");

const { connectDB } = await import("../config/db.config.js");
const { default: app } = await import("../app.js");
await connectDB();
// Register every job (CRON_ENABLED=false: runnable on demand, never scheduled)
const { startAllCrons } = await import("../cron/index.js");
startAllCrons();

// Fake Razorpay for renewal orders: deterministic order ids, no network
const { setRazorpayClient } = await import("../services/renewal.service.js");
let fakeOrderSeq = 0;
setRazorpayClient({
  orders: {
    create: async ({ amount, currency }) => ({ id: `order_fake_${Date.now()}_${++fakeOrderSeq}`, amount, currency }),
    cancel: async () => ({}),
  },
  customers: {
    create: async ({ email }) => ({ id: `cust_fake_${Buffer.from(email).toString("hex").slice(0, 12)}` }),
    deleteToken: async () => ({ deleted: true }),
  },
  payments: {
    // Recurring charges need the saved card's details; a missing one is how Razorpay fails
    createRecurringPayment: async ({ order_id, token, customer_id, contact }) => {
      if (!token || !customer_id || !contact) throw new Error("token, customer_id and contact are required");
      return { razorpay_payment_id: `pay_fake_rec_${++fakeOrderSeq}`, razorpay_order_id: order_id };
    },
    refund: async (paymentId, { amount }) => ({ id: `rfnd_fake_${++fakeOrderSeq}`, payment_id: paymentId, amount }),
  },
});

// Fake Razorpay lookups for webhook confirmation: every payment/refund the tests send exists
// at "Razorpay" as sent, except ids starting with "pay_forged_" / "rfnd_forged_" (unknown there)
const { setRazorpayLookup, setRazorpayApi } = await import("../controllers/payment/shared.js");
setRazorpayApi({
  orders: {
    create: async ({ amount, currency }) => ({ id: `order_fake_co_${Date.now()}_${++fakeOrderSeq}`, amount, currency }),
    cancel: async () => ({}),
  },
});
const notAtRazorpay = () => Object.assign(new Error("The id provided does not exist"), { statusCode: 400 });
setRazorpayLookup({
  payment: async (id, claimed) => {
    if (id.startsWith("pay_forged_")) throw notAtRazorpay();
    return { ...claimed, status: "captured" };
  },
  refund: async (id, claimed) => {
    if (id.startsWith("rfnd_forged_")) throw notAtRazorpay();
    return { ...claimed, status: "processed" };
  },
});

// Privileged accounts can't be self-registered; seed them the way an operator would.
const { default: User } = await import("../models/user.model.js");
const SEED_PASSWORD = "Pass@12345";
const seeded = {};
for (const [role, email, name] of [
  ["company", "seed.company@example.com", "Seed Company"],
  ["admin", "seed.admin@example.com", "Seed Admin"],
  ["distributor", "seed.distributor@example.com", "Seed Distributor"],
  ["channel_partner", "seed.cp@example.com", "Seed Channel Partner"],
]) {
  const user = await User.create({ name, email, role, password: SEED_PASSWORD, orgName: `${name} Org` });
  seeded[role] = String(user._id);
}

const server = app.listen(PORT);
await new Promise((resolve) => server.once("listening", resolve));

const child = spawn(process.execPath, [path.join(__dirname, "smoke-test.mjs")], {
  stdio: "inherit",
  env: {
    ...process.env,
    API_BASE: `http://localhost:${PORT}`,
    SEED_PASSWORD,
    SEED_COMPANY_EMAIL: "seed.company@example.com",
    SEED_ADMIN_EMAIL: "seed.admin@example.com",
    SEED_DISTRIBUTOR_EMAIL: "seed.distributor@example.com",
    SEED_CP_EMAIL: "seed.cp@example.com",
  },
});

const code = await new Promise((resolve) => child.on("exit", resolve));
server.close();
fakeMinio.server.close();
await (await import("mongoose")).default.disconnect();
await replSet.stop();
process.exit(code ?? 1);
