import CorsOrigin from "../models/corsOrigin.model.js";
import { corsDefaults, isLocalOrigin } from "../config/corsDefaults.js";
import { config } from "../config/env.config.js";

let originCache = new Set();
let cacheReady = false;

const usable = (origin) => !!origin && !(process.env.NODE_ENV === "production" && isLocalOrigin(origin));

const envOrigins = () => {
  const raw = [
    config.clientUrl,
    process.env.FRONTEND_URL,
    process.env.DASHBOARD_URL,
    "http://localhost:5173",
  ];
  return raw.filter(usable);
};

/**
 * The exact text a browser sends in its Origin header: scheme + host (+ port), lowercase, no
 * slash or path. People paste "https://Site.com/", "site.com" or a page address; all of those
 * become "https://site.com", which is what the CORS check compares against. Null when unusable.
 */
export const normalizeOrigin = (value) => {
  let text = String(value || "").trim();
  if (!text) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname) return null;
    return url.origin.toLowerCase();
  } catch {
    return null;
  }
};

export const getCorsOrigins = () => Array.from(originCache);

export const isOriginAllowed = (origin, reqUrl) => {
  if (!origin) return true;
  if (originCache.has(origin)) return true;
  // Built-in list only until the database list has loaded; after that, origins switched off
  // in the admin console stay off
  if (!cacheReady && corsDefaults.some((o) => o.origin === origin)) return true;
  return false;
};

export const loadCorsOrigins = async () => {
  const docs = await CorsOrigin.find({ enabled: true }).lean();
  // Entries saved before origins were normalized ("https://site.com/") still work
  originCache = new Set(docs.map((d) => normalizeOrigin(d.origin)).filter(usable));

  if (docs.length === 0) {
    const seen = new Set();
    const uniqueDefaults = corsDefaults.filter((entry) => {
      if (!entry.origin || seen.has(entry.origin)) return false;
      seen.add(entry.origin);
      return true;
    });
    if (uniqueDefaults.length) {
      await CorsOrigin.insertMany(
        uniqueDefaults.map((entry) => ({ ...entry, source: "default" }))
      );
    }
    const seeded = await CorsOrigin.find({ enabled: true }).lean();
    originCache = new Set(seeded.map((d) => normalizeOrigin(d.origin)).filter(usable));
  }

  envOrigins().forEach((o) => originCache.add(o));
  cacheReady = true;
  return Array.from(originCache);
};

export const addCorsOrigin = async ({ origin, label, createdBy = null }) => {
  const doc = await CorsOrigin.findOneAndUpdate(
    { origin },
    { $set: { origin, label, enabled: true }, $setOnInsert: { source: "manual", createdBy } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  await loadCorsOrigins();
  return doc;
};

export const updateCorsOrigin = async (id, updates) => {
  const doc = await CorsOrigin.findByIdAndUpdate(id, { $set: updates }, { new: true });
  if (doc) await loadCorsOrigins();
  return doc;
};

export const removeCorsOrigin = async (id) => {
  const doc = await CorsOrigin.findByIdAndDelete(id);
  if (doc) await loadCorsOrigins();
  return doc;
};

export { cacheReady };