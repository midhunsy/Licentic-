/**
 * Test/sandbox runs must not pick up the real backend/.env (production credentials,
 * PRODUCT_AUTH_MODE=warn, a custom organization name, ...). dotenv never overrides a
 * variable that already exists, so setting every known key to "" before the app loads
 * makes the code fall back to its defaults; the caller then sets what it needs.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const keysIn = (file) => {
  try {
    return fs
      .readFileSync(path.join(BACKEND, file), "utf8")
      .split(/\r?\n/)
      .map((line) => line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=/)?.[1])
      .filter(Boolean);
  } catch {
    return [];
  }
};

// Settings read by the code that may not appear in either file
const EXTRA = ["DEFAULT_ORG_SLUG", "RATE_LIMIT_DISABLED", "AUTO_RENEW_MODE", "PRODUCT_AUTH_MODE", "TRUST_PROXY"];

export const isolateFromDotenv = () => {
  // Key names only; values in .env are never read into the test process
  for (const key of new Set([...keysIn(".env.example"), ...keysIn(".env"), ...EXTRA])) {
    process.env[key] = "";
  }
};
