/**
 * Pre-deploy check of backend/.env (or the process environment). Prints each setting's
 * status, never its value. Exit code 1 when something blocks a production start.
 *   npm run check:env                 # reads backend/.env
 *   node src/scripts/check-env.mjs path/to/other.env
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const file = process.argv[2] ? path.resolve(process.argv[2]) : path.join(backend, ".env");
const env = fs.existsSync(file) ? { ...dotenv.parse(fs.readFileSync(file)), ...pick(process.env) } : pick(process.env);

// Real environment variables win over the file, as they do at runtime
function pick(source) {
  const out = {};
  for (const [k, v] of Object.entries(source)) if (/^[A-Z][A-Z0-9_]*$/.test(k) && v !== "") out[k] = v;
  return out;
}

const results = [];
const ok = (key, note = "") => results.push({ level: "ok", key, note });
const warn = (key, note) => results.push({ level: "warn", key, note });
const fail = (key, note) => results.push({ level: "fail", key, note });
const has = (k) => typeof env[k] === "string" && env[k].trim() !== "";

const PLACEHOLDER = /(your|change|example|placeholder|secret[-_]?key|my-secret|test|dummy|local|sandbox|^password$|123)/i;
const strength = (key, { min = 24, required = true } = {}) => {
  if (!has(key)) return required ? fail(key, "missing") : warn(key, "not set");
  const v = env[key];
  if (v.length < min) return (key === "JWT_SECRET" ? fail : warn)(key, `only ${v.length} characters (use ${min}+ random characters)`);
  if (PLACEHOLDER.test(v)) return warn(key, "looks like a placeholder or guessable value");
  ok(key);
};
const url = (key, { required = true } = {}) => {
  if (!has(key)) return required ? fail(key, "missing") : warn(key, "not set");
  if (!/^https:\/\//.test(env[key])) return warn(key, "not https");
  ok(key);
};

// Server
env.NODE_ENV === "production" ? ok("NODE_ENV") : fail("NODE_ENV", `is "${env.NODE_ENV || "unset"}", must be production (secure cookies, no error details)`);
has("PORT") ? ok("PORT") : warn("PORT", "not set (defaults to 4000)");
!has("TRUST_PROXY") || /^\d+$/.test(env.TRUST_PROXY) ? ok("TRUST_PROXY", has("TRUST_PROXY") ? "" : "defaults to 1") : fail("TRUST_PROXY", "must be a number of proxy hops");

// Database
if (!has("MONGODB_URI")) fail("MONGODB_URI", "missing");
else if (!/[?&]replicaSet=/.test(env.MONGODB_URI)) fail("MONGODB_URI", "no replicaSet=... (payments and allocations need transactions)");
else if (!/^mongodb(\+srv)?:\/\/[^/]*:[^/]*@/.test(env.MONGODB_URI)) warn("MONGODB_URI", "no username/password (database without authentication?)");
else if (decodeURIComponent(env.MONGODB_URI.match(/^mongodb(?:\+srv)?:\/\/[^:/@]*:([^@]*)@/)?.[1] || "").length < 16) warn("MONGODB_URI", "database password under 16 characters");
else ok("MONGODB_URI");

// Auth
strength("JWT_SECRET", { min: 32 });
strength("EXTERNAL_API_KEY", { required: false });
["warn", "enforce", undefined, ""].includes(env.PRODUCT_AUTH_MODE)
  ? env.PRODUCT_AUTH_MODE === "warn"
    ? warn("PRODUCT_AUTH_MODE", "warn: product calls without a key are allowed; switch to enforce after the rollout")
    : ok("PRODUCT_AUTH_MODE", "enforce")
  : fail("PRODUCT_AUTH_MODE", "must be warn or enforce");

// URLs
url("CLIENT_URL");
url("FRONTEND_URL");
url("DASHBOARD_URL");

// Razorpay
if (!has("RAZORPAY_KEY_ID")) fail("RAZORPAY_KEY_ID", "missing");
else if (env.RAZORPAY_KEY_ID.startsWith("rzp_test_")) warn("RAZORPAY_KEY_ID", "test key: no real payments");
else ok("RAZORPAY_KEY_ID", env.RAZORPAY_KEY_ID.startsWith("rzp_live_") ? "live" : "");
has("RAZORPAY_KEY_SECRET") ? ok("RAZORPAY_KEY_SECRET") : fail("RAZORPAY_KEY_SECRET", "missing");
strength("RAZORPAY_WEBHOOK_SECRET", { min: 16 });
["link", "charge", undefined, ""].includes(env.AUTO_RENEW_MODE) ? ok("AUTO_RENEW_MODE", env.AUTO_RENEW_MODE || "link") : fail("AUTO_RENEW_MODE", "must be link or charge");
["warn", "enforce", "off", undefined, ""].includes(env.PURCHASE_PRICE_CHECK) ? ok("PURCHASE_PRICE_CHECK", env.PURCHASE_PRICE_CHECK || "warn") : fail("PURCHASE_PRICE_CHECK", "must be warn, enforce or off");

// Email
for (const k of ["MICROSOFT_TENANT_ID", "MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET", "EMAIL_FROM"]) {
  has(k) ? ok(k) : fail(k, "missing (emails won't send; they queue in the outbox)");
}
has("ADMIN_EMAILS") ? ok("ADMIN_EMAILS") : warn("ADMIN_EMAILS", "not set (no daily summary recipients)");

// Integrations
strength("LMS_WEBHOOK_SECRET", { min: 24, required: false });
if (has("GEOTRACK_WEBHOOK_URL") || has("GEOTRACK_WEBHOOK_SECRET")) {
  url("GEOTRACK_WEBHOOK_URL");
  strength("GEOTRACK_WEBHOOK_SECRET", { min: 24 });
} else ok("GEOTRACK_WEBHOOK_URL", "GeoTrack provisioning off");
const minio = ["MINIO_ENDPOINT", "MINIO_BUCKET", "MINIO_ACCESS_KEY", "MINIO_SECRET_KEY"];
if (minio.some(has)) {
  url("MINIO_ENDPOINT");
  for (const k of minio.slice(1)) has(k) ? ok(k) : fail(k, "missing (feedback images need all four MINIO_ settings)");
} else ok("MINIO_ENDPOINT", "feedback images from the server settings off (organizations can set their own)");

const icon = { ok: "PASS", warn: "WARN", fail: "FAIL" };
console.log(`Checking ${fs.existsSync(file) ? path.relative(process.cwd(), file) : "process environment"} (values are never printed)\n`);
for (const r of results) console.log(`${icon[r.level]}  ${r.key}${r.note ? `: ${r.note}` : ""}`);
const fails = results.filter((r) => r.level === "fail").length;
const warns = results.filter((r) => r.level === "warn").length;
console.log(`\n${fails} blocking, ${warns} warnings, ${results.length - fails - warns} OK`);
process.exit(fails ? 1 : 0);
