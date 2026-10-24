/**
 * Upgrade dry run: loads a mongodump archive of the live database into a throwaway in-memory
 * MongoDB, runs this release's startup migrations on it, and checks nothing was lost.
 * Nothing touches the real database. Prints counts and checks only, never record contents.
 *
 *   mongodump --archive=live.archive --uri "<live URI>"        (on the server; add --gzip if you like)
 *   node src/scripts/upgrade-dryrun.mjs path/to/live.archive
 *
 * Exit code 0 = safe to upgrade with this data; 1 = a problem is printed.
 */
import fs from "fs";
import zlib from "zlib";
import crypto from "crypto";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { isolateFromDotenv } from "./isolate-env.mjs";

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error("Usage: node src/scripts/upgrade-dryrun.mjs <mongodump archive file>");
  process.exit(1);
}

// Keep the real backend/.env (production credentials) out of this process
isolateFromDotenv();
Object.assign(process.env, {
  NODE_ENV: "test",
  JWT_SECRET: "dryrun-jwt-secret-0123456789abcdef0123456789",
  CRON_ENABLED: "false",
  DEFAULT_ORG_NAME: process.env.DRYRUN_ORG_NAME || "Averlon",
});

const { default: mongoose } = await import("mongoose");
const { BSON } = mongoose.mongo;

// ---- mongodump --archive format: magic, prelude + collection metadata, then namespace blocks
let buf = fs.readFileSync(file);
if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
if (buf.readUInt32LE(0) !== 0x8199e26d) throw new Error("Not a mongodump archive (wrong magic number)");
let pos = 4;
const TERMINATOR = 0xffffffff;
const atTerminator = () => buf.readUInt32LE(pos) === TERMINATOR;
const readDoc = () => {
  const size = buf.readInt32LE(pos);
  const doc = BSON.deserialize(buf.subarray(pos, pos + size), { promoteBuffers: true });
  pos += size;
  return doc;
};

readDoc(); // archive header
const metadata = [];
while (!atTerminator()) metadata.push(readDoc());
pos += 4;

const docs = new Map(); // "db.collection" -> documents
while (pos < buf.length) {
  const header = readDoc();
  const ns = `${header.db}.${header.collection}`;
  if (!docs.has(ns)) docs.set(ns, []);
  while (pos < buf.length && !atTerminator()) docs.get(ns).push(readDoc());
  pos += 4;
}

const dbNames = [...new Set(metadata.map((m) => m.db))].filter((d) => !["admin", "config", "local"].includes(d));
if (dbNames.length !== 1) throw new Error(`Expected one application database in the archive, found: ${dbNames.join(", ")}`);
const dbName = dbNames[0];

// ---- restore into a throwaway replica set, with the original indexes
const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
const uri = replSet.getUri(dbName);
const client = new mongoose.mongo.MongoClient(uri);
await client.connect();
const db = client.db(dbName);
for (const m of metadata.filter((x) => x.db === dbName)) {
  const coll = db.collection(m.collection);
  const rows = docs.get(`${dbName}.${m.collection}`) || [];
  if (rows.length) await coll.insertMany(rows, { ordered: false });
  else await db.createCollection(m.collection).catch(() => {});
  const meta = m.metadata ? BSON.EJSON.parse(m.metadata, { relaxed: false }) : {};
  for (const ix of meta.indexes || []) {
    if (ix.name === "_id_") continue;
    const { key, v, ns, ...options } = ix;
    await coll.createIndex(key, options).catch((e) => console.log(`  (index ${m.collection}.${ix.name} not restored: ${e.message})`));
  }
}

// ---- before: counts, and a fingerprint of what matters per license / user / transaction
const KEEP = {
  licenses: ["_id", "licenseKey", "status", "startDate", "endDate", "ownerUserId", "licenseTypeId", "productId", "totalUnits", "allocatedUnits", "remainingUnits", "parentLicenseId"],
  users: ["_id", "email", "role", "password", "isActive", "parentDistributor"],
  products: ["_id", "name"],
  licensetypes: ["_id", "name", "price", "productId"],
  transaction2: ["_id", "status", "amount", "orderId", "transactionId", "createdLicenseId"],
};
const fingerprint = async (name) => {
  const rows = await db.collection(name).find({}, { sort: { _id: 1 } }).toArray();
  const pick = rows.map((r) => KEEP[name].map((k) => BSON.EJSON.stringify(r[k] ?? null)).join("|"));
  return crypto.createHash("sha256").update(pick.join("\n")).digest("hex");
};
const snapshot = async () => {
  const counts = {};
  for (const c of await db.listCollections({}, { nameOnly: true }).toArray()) counts[c.name] = await db.collection(c.name).countDocuments();
  const prints = {};
  for (const name of Object.keys(KEEP)) if (counts[name] !== undefined) prints[name] = await fingerprint(name);
  return { counts, prints };
};

const before = await snapshot();
console.log(`Archive: database "${dbName}", ${Object.keys(before.counts).length} collections`);
for (const [name, n] of Object.entries(before.counts).sort()) console.log(`  ${name.padEnd(28)} ${n}`);

// ---- run this release's startup (migrations, index changes, seeding) against it
process.env.MONGODB_URI = uri;
const problems = [];
try {
  const { connectDB } = await import("../config/db.config.js");
  // connectDB exits the process on failure; catch that as a finding instead
  const realExit = process.exit;
  process.exit = (code) => { throw new Error(`startup called process.exit(${code})`); };
  try {
    await connectDB();
  } finally {
    process.exit = realExit;
  }
} catch (err) {
  problems.push(`The new version could not start on this data: ${err.message}`);
}

if (!problems.length) {
  const after = await snapshot();
  console.log("\nAfter the upgrade's startup steps:");
  for (const [name, n] of Object.entries(before.counts)) {
    const now = after.counts[name];
    if (now < n) problems.push(`${name}: ${n} records before, ${now} after`);
  }
  for (const [name, hash] of Object.entries(before.prints)) {
    const same = after.prints[name] === hash;
    console.log(`  ${name.padEnd(28)} ${same ? "unchanged" : "CHANGED"}`);
    if (!same) problems.push(`${name}: existing records were modified`);
  }
  const added = Object.keys(after.counts).filter((c) => before.counts[c] === undefined);
  if (added.length) console.log(`  new collections: ${added.join(", ")}`);
  for (const name of ["users", "products", "licensetypes", "licenses", "transaction2"]) {
    if (after.counts[name] === undefined) continue;
    const untagged = await db.collection(name).countDocuments({ tenantId: { $exists: false } });
    if (untagged) problems.push(`${name}: ${untagged} records were not assigned to the organization`);
  }
  const org = await db.collection("organizations").findOne({ isDefault: true });
  console.log(`  organization created: ${org ? `"${org.name}"` : "none"}`);
}

await mongoose.disconnect().catch(() => {});
await client.close();
await replSet.stop();

if (problems.length) {
  console.log("\nPROBLEMS:");
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log("\nOK: no records lost or changed; every record now belongs to the organization.");
process.exit(0);
