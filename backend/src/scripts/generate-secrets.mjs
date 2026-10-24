/**
 * Generates fresh values for every secret Licentic creates itself, for rotation or a
 * new install. Values go to a file (never the console):
 *
 *   node src/scripts/generate-secrets.mjs            -> ../secrets/rotated-<date>.env
 *   node src/scripts/generate-secrets.mjs --keyfile  -> also ../secrets/mongo-keyfile (if absent)
 *
 * Copy the values into backend/.env and the compose .env, restart, then delete the file.
 * Razorpay and Microsoft Graph secrets are issued by those dashboards (listed at the end).
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SECRETS_DIR = path.resolve(__dirname, "..", "..", "..", "secrets");
const token = (bytes) => crypto.randomBytes(bytes).toString("base64url");

const values = {
  // backend/.env
  JWT_SECRET: token(48),
  LMS_WEBHOOK_SECRET: token(32),
  GEOTRACK_WEBHOOK_SECRET: token(32),
  EXTERNAL_API_KEY: `lk_legacy_${token(32)}`,
  // also paste into Razorpay Dashboard > Webhooks (both sides must match)
  RAZORPAY_WEBHOOK_SECRET: token(24),
  // compose .env (and the password inside MONGODB_URI)
  MONGO_ROOT_PASSWORD: token(24),
};

fs.mkdirSync(SECRETS_DIR, { recursive: true });
const stamp = new Date().toISOString().slice(0, 10);
const file = path.join(SECRETS_DIR, `rotated-${stamp}.env`);
const body = [
  `# Generated ${new Date().toISOString()}. Copy into place, restart, then delete this file.`,
  "# Changing JWT_SECRET signs everyone out; changing EXTERNAL_API_KEY breaks product apps still using it.",
  ...Object.entries(values).map(([k, v]) => `${k}=${v}`),
  "",
].join("\n");
fs.writeFileSync(file, body, { mode: 0o600 });
console.log(`Wrote ${Object.keys(values).length} new secrets to ${file}`);
console.log(`  ${Object.keys(values).join(", ")}`);

if (process.argv.includes("--keyfile")) {
  const keyfile = path.join(SECRETS_DIR, "mongo-keyfile");
  if (fs.existsSync(keyfile)) {
    console.log(`Kept the existing ${keyfile} (delete it first to replace it).`);
  } else {
    fs.writeFileSync(keyfile, crypto.randomBytes(756).toString("base64"), { mode: 0o400 });
    console.log(`Wrote ${keyfile}`);
  }
}

console.log(`
Rotate these in their own dashboards:
  RAZORPAY_KEY_SECRET      Razorpay Dashboard > Account & Settings > API Keys > Regenerate
  RAZORPAY_WEBHOOK_SECRET  Razorpay Dashboard > Webhooks > edit the webhook > paste the generated value
  MICROSOFT_CLIENT_SECRET  Azure portal > App registrations > the app > Certificates & secrets
MongoDB password: run db.changeUserPassword() on the server, then update MONGODB_URI and the compose .env.`);
