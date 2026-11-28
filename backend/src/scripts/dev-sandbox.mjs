/**
 * Local sandbox: API on an in-memory MongoDB with demo data, for clicking through
 * the dashboard without a real database. Integrations (email, Razorpay, GeoTrack)
 * are disabled. Data is lost when the process stops.
 *
 * Usage: node src/scripts/dev-sandbox.mjs        (API on http://localhost:4000)
 * Demo logins are printed at startup.
 */
import { MongoMemoryReplSet } from "mongodb-memory-server";

import { isolateFromDotenv } from "./isolate-env.mjs";

const PORT = process.env.PORT || "4000";
const PASSWORD = "Demo@12345";

// Never run the sandbox with the real .env (production credentials and settings)
isolateFromDotenv();
// Feedback images come from a stand-in MinIO (set MINIO_* yourself to use a real one)
const { startFakeMinio, FAKE_MINIO } = await import("./fake-minio.mjs");
const fakeMinio = await startFakeMinio();
Object.assign(process.env, {
  MINIO_ENDPOINT: fakeMinio.endpoint,
  MINIO_BUCKET: "feedback",
  MINIO_BUCKETS: "extra",
  MINIO_ACCESS_KEY: FAKE_MINIO.accessKey,
  MINIO_SECRET_KEY: FAKE_MINIO.secretKey,
  NODE_ENV: "development",
  PORT,
  JWT_SECRET: "sandbox-jwt-secret-not-for-production-0123456789",
  EXTERNAL_API_KEY: "sandbox-external-api-key",
  RAZORPAY_KEY_ID: "rzp_test_sandbox",
  RAZORPAY_KEY_SECRET: "rzp_test_sandbox_secret",
  RAZORPAY_WEBHOOK_SECRET: "sandbox-webhook-secret",
  MICROSOFT_TENANT_ID: "",
  MICROSOFT_CLIENT_ID: "",
  MICROSOFT_CLIENT_SECRET: "",
  EMAIL_FROM: "",
  GEOTRACK_WEBHOOK_URL: "",
  GEOTRACK_WEBHOOK_SECRET: "sandbox-geotrack-secret",
  LMS_WEBHOOK_SECRET: "sandbox-lms-webhook-secret",
  FRONTEND_URL: process.env.SANDBOX_FRONTEND_URL || "http://localhost:5173",
  CLIENT_URL: process.env.SANDBOX_FRONTEND_URL || "http://localhost:5173",
  RATE_LIMIT_DISABLED: "true",
});

// First start on a machine can be slow (binary unpack, antivirus scan), so allow a minute
const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: "wiredTiger" },
  instanceOpts: [{ launchTimeout: 60_000 }],
});
process.env.MONGODB_URI = replSet.getUri("licentic_sandbox");

const { connectDB } = await import("../config/db.config.js");
const { default: app } = await import("../app.js");
await connectDB();

const { setRazorpayClient } = await import("../services/renewal.service.js");
setRazorpayClient({
  orders: {
    create: async ({ amount, currency }) => ({ id: `order_sandbox_${Date.now()}`, amount, currency }),
    cancel: async () => ({}),
  },
});

// Checkout orders too (the Razorpay window itself can't take a payment in the sandbox)
const { setRazorpayApi, setRazorpayLookup } = await import("../controllers/payment/shared.js");
setRazorpayApi({
  orders: {
    create: async ({ amount, currency }) => ({ id: `order_sandbox_co_${Date.now()}`, amount, currency }),
    cancel: async () => ({}),
  },
});
// A payment or refund webhook signed with the sandbox secret is taken as genuine (nothing at
// Razorpay to ask), so paid flows can be tried end to end: sign the body with
// RAZORPAY_WEBHOOK_SECRET and POST it to /api/payment/webhook
setRazorpayLookup({
  payment: async (id, claimed) => ({ ...claimed, status: "captured" }),
  refund: async (id, claimed) => ({ ...claimed, status: "processed" }),
});

const { default: User } = await import("../models/user.model.js");
const seeded = {};
for (const [role, email, name] of [
  ["admin", "admin@sandbox.example.com", "Platform Admin"],
  ["company", "company@sandbox.example.com", "Acme Company"],
  ["distributor", "distributor@sandbox.example.com", "North Distribution"],
]) {
  seeded[role] = await User.create({ name, email, role, password: PASSWORD, orgName: "Acme" });
}
// Channel partner under the distributor, as the partner program would create it
seeded.channel_partner = await User.create({
  name: "Delhi Partner", email: "partner@sandbox.example.com", role: "channel_partner", password: PASSWORD, orgName: "Acme", parentDistributor: seeded.distributor._id,
});

await new Promise((resolve) => app.listen(PORT, resolve));

// Demo data through the public API, like a real company would create it
const BASE = `http://localhost:${PORT}`;
const api = async (method, path, token, body) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json).slice(0, 200)}`);
  return json;
};

const { token: companyToken } = await api("POST", "/api/user/login", null, { email: "company@sandbox.example.com", password: PASSWORD });
const { product } = await api("POST", "/api/product/create", companyToken, { name: "GeoTrack", description: "GPS tracking", category: "Field Tracking" });
const { licenseType } = await api("POST", "/api/licenseType/create", companyToken, {
  name: "Professional",
  productId: product._id,
  price: { amount: 499, currency: "INR", billingPeriod: "monthly" },
  features: { "user-limit": 10, "real-time-gps": true, "storage-per-user": 1024 },
  validityConfig: { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 },
  discountConfig: { monthly: 0, quarterly: 5, "half-yearly": 10, yearly: 20 },
});
const { license: pool } = await api("POST", "/api/license/create", companyToken, { licenseTypeId: licenseType._id, totalUnits: 50, billingPeriod: "yearly" });
const { user: customer } = await api("POST", "/api/user/register", companyToken, {
  name: "Ravi Customer", email: "customer@sandbox.example.com", password: PASSWORD, role: "customer", source: "geotrack",
});
await api("POST", "/api/license/allocate", companyToken, { licenseId: pool._id, newOwnerId: customer._id, units: 1, billingPeriod: "monthly" });

// Partner channel: organization -> distributor (10 units) -> channel partner (4) -> a customer of the partner
const login = async (email) => (await api("POST", "/api/user/login", null, { email, password: PASSWORD })).token;
const distToken = await login("distributor@sandbox.example.com");
const cpToken = await login("partner@sandbox.example.com");
const { allocatedLicense: distStock } = await api("POST", "/api/license/allocate", companyToken, { licenseId: pool._id, newOwnerId: seeded.distributor._id, units: 10, billingPeriod: "yearly" });
const { allocatedLicense: cpStock } = await api("POST", "/api/license/allocate", distToken, { licenseId: distStock._id, newOwnerId: seeded.channel_partner._id, units: 4, billingPeriod: "yearly" });
const { user: cpCustomer } = await api("POST", "/api/user/register", cpToken, {
  name: "Priya Customer", email: "customer2@sandbox.example.com", password: PASSWORD, role: "customer", source: "geotrack",
});
await api("POST", "/api/license/allocate", cpToken, { licenseId: cpStock._id, newOwnerId: cpCustomer._id, units: 1, billingPeriod: "yearly" });

// States, so the zone charts and filters have something to show
for (const [id, state] of [[seeded.distributor._id, "09"], [seeded.channel_partner._id, "07"], [customer._id, "27"], [cpCustomer._id, "29"]]) {
  await api("PATCH", `/api/user/${id}/location`, companyToken, { state });
}

// Feedback from inside an app, with screenshots in the (stand-in) MinIO bucket
{
  const key = (await api("POST", "/api/api-keys", companyToken, { name: "Sandbox app backend" }))?.key;
  const products = (await api("GET", "/api/product", companyToken))?.products || [];
  if (key && products[0]) {
    await fetch(`${BASE}/api/v1/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify({ productCode: products[0].productId, rating: 2, category: "problem", message: "Sync fails after the last update; screenshots attached.", email: "customer@sandbox.example.com", images: ["feedback/shots/screen 1.png", "s3://extra/photo.png", "feedback/page.svg"] }),
    });
  }
}

// A year of realistic activity for the dashboards (SANDBOX_DEMO=off for the bare minimum)
if (process.env.SANDBOX_DEMO !== "off") {
  const { seedDemoData } = await import("./sandbox-demo-data.mjs");
  await seedDemoData({ api, password: PASSWORD, companyToken, login });
}

console.log(`\nSandbox API ready on ${BASE}  (dashboard: ${process.env.FRONTEND_URL})`);
console.log(`Demo logins, all with password ${PASSWORD}:`);
console.log("  Platform admin    admin@sandbox.example.com");
console.log("  Organization      company@sandbox.example.com");
console.log("  Distributor       distributor@sandbox.example.com");
console.log("  Channel partner   partner@sandbox.example.com");
console.log("  Customers         customer@sandbox.example.com, customer2@sandbox.example.com");
console.log("  More partners     south@, west@, east@, central@ (distributors), pune@, chennai@, kolkata@ ... (@sandbox.example.com)\n");

const shutdown = async () => {
  await replSet.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
