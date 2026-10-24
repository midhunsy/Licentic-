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
  originCache = new Set(docs.map((d) => d.origin).filter(usable));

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
    originCache = new Set(seeded.map((d) => d.origin).filter(usable));
  }

  envOrigins().forEach((o) => originCache.add(o));
  cacheReady = true;
  return Array.from(originCache);
};

export const addCorsOrigin = async ({ origin, label }) => {
  const doc = await CorsOrigin.findOneAndUpdate(
    { origin },
    { $set: { origin, label, enabled: true } },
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