// Each scheduled job's real logic, run through the job registry against an in-memory DB
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

process.env.CRON_ENABLED = "false"; // register jobs, never schedule them
process.env.MICROSOFT_TENANT_ID = "";
delete process.env.TIMEZONE;

const { zonedHour, zonedDayKey, startOfZonedDay, greetingForHour } = await import("../../src/utils/time.js");
const { listJobs, runJob } = await import("../../src/utils/lockedCron.js");
const { startAllCrons } = await import("../../src/cron/index.js");
const { default: License } = await import("../../src/models/license.model.js");
const { default: User } = await import("../../src/models/user.model.js");
const { default: Transaction } = await import("../../src/models/transaction.model.js");
const { default: UserUsage } = await import("../../src/models/userUsage.model.js");
const { setEmailDelivery } = await import("../../src/services/email/transporter.js");

let replSet;
before(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(replSet.getUri("licentic_crons"));
  startAllCrons();
});
after(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

const DAY = 86_400_000;
const oid = () => new mongoose.Types.ObjectId();
const tenantId = oid();
const productId = oid();
const planId = oid();

const insertLicense = async (fields) => {
  const doc = {
    _id: oid(),
    tenantId,
    productId,
    licenseTypeId: planId,
    totalUnits: 1,
    allocatedUnits: 0,
    remainingUnits: 1,
    startDate: new Date(Date.now() - 10 * DAY),
    endDate: new Date(Date.now() + 30 * DAY),
    status: "active",
    maxLimits: {},
    usage: {},
    createdAt: new Date(),
    ...fields,
  };
  await License.collection.insertOne(doc);
  return doc;
};
const insertUser = async (fields = {}) => {
  const doc = { _id: oid(), tenantId, name: "Cron Customer", email: `cron${Math.random().toString(36).slice(2)}@example.com`, role: "customer", projectKey: "platform", activeLicenseId: [], ownedLicenseId: [], ...fields };
  await User.collection.insertOne(doc);
  return doc;
};

test("IST helpers: hour, day and start of day are in India time on any server", () => {
  const nineAmIst = new Date("2026-10-17T03:30:00Z");
  assert.equal(zonedHour(nineAmIst), 9);
  const lateEvening = new Date("2026-10-17T20:00:00Z"); // 01:30 IST on the 18th
  assert.equal(zonedDayKey(lateEvening), "2026-10-18");
  assert.equal(startOfZonedDay(lateEvening).toISOString(), "2026-10-17T18:30:00.000Z");
  assert.equal(greetingForHour(9), "Good morning");
  assert.equal(greetingForHour(14), "Good afternoon");
  assert.equal(greetingForHour(19), "Good evening");
});

test("every job is registered with a name and runs on IST", () => {
  const jobs = listJobs();
  const names = jobs.map((j) => j.name);
  for (const n of ["license-expiry", "license-activation", "expiry-reminders", "auto-renewal", "auto-renewal-reminders", "daily-summary", "pending-checkout-cleanup", "user-analytics", "email-outbox", "webhook-delivery"]) {
    assert.ok(names.includes(n), `${n} registered`);
  }
  assert.ok(jobs.every((j) => j.timezone === "Asia/Kolkata"), "all on IST");
});

test("license-expiry: expires ended licenses and starts the next queued one", async () => {
  const owner = await insertUser();
  const ended = await insertLicense({ ownerUserId: owner._id, endDate: new Date(Date.now() - 60_000) });
  const next = await insertLicense({ ownerUserId: owner._id, status: "queued", scheduledStartDate: new Date(Date.now() + 5 * DAY), endDate: new Date(Date.now() + 40 * DAY) });
  const untouched = await insertLicense({ ownerUserId: owner._id, productId: oid(), endDate: new Date(Date.now() + DAY) });
  await User.collection.updateOne({ _id: owner._id }, { $set: { activeLicenseId: [ended._id, untouched._id] } });

  await runJob("license-expiry");

  assert.equal((await License.findById(ended._id).lean()).status, "expired");
  assert.equal((await License.findById(next._id).lean()).status, "active");
  assert.equal((await License.findById(untouched._id).lean()).status, "active");
  const user = await User.findById(owner._id).lean();
  const active = user.activeLicenseId.map(String);
  assert.ok(!active.includes(String(ended._id)), "expired license removed from active list");
  assert.ok(active.includes(String(next._id)) && active.includes(String(untouched._id)));
});

test("license-activation: activates due queued licenses, but not alongside an active one or an upgrade", async () => {
  const owner = await insertUser();
  const due = await insertLicense({ ownerUserId: owner._id, productId: oid(), status: "queued", scheduledStartDate: new Date(Date.now() - 60_000) });
  const productWithActive = oid();
  await insertLicense({ ownerUserId: owner._id, productId: productWithActive, status: "active" });
  const blocked = await insertLicense({ ownerUserId: owner._id, productId: productWithActive, status: "queued", scheduledStartDate: new Date(Date.now() - 60_000) });
  const upgrade = await insertLicense({ ownerUserId: owner._id, productId: oid(), status: "queued", isUpgrade: true, scheduledStartDate: new Date(Date.now() - 60_000) });
  const future = await insertLicense({ ownerUserId: owner._id, productId: oid(), status: "queued", scheduledStartDate: new Date(Date.now() + DAY) });

  await runJob("license-activation");

  assert.equal((await License.findById(due._id).lean()).status, "active");
  assert.equal((await License.findById(blocked._id).lean()).status, "queued");
  assert.equal((await License.findById(upgrade._id).lean()).status, "queued");
  assert.equal((await License.findById(future._id).lean()).status, "queued");
  assert.ok((await User.findById(owner._id).lean()).activeLicenseId.map(String).includes(String(due._id)));
});

test("pending-checkout-cleanup: cancels checkouts unpaid for 24 h, leaves the rest", async () => {
  const licenseId = oid();
  const mk = (fields) => Transaction.collection.insertOne({ _id: oid(), tenantId, licenseId, amount: 100, status: "PENDING", createdAt: new Date(), ...fields });
  const stale = oid();
  const fresh = oid();
  const processing = oid();
  await mk({ _id: stale, createdAt: new Date(Date.now() - 25 * 3600e3) });
  await mk({ _id: fresh, createdAt: new Date(Date.now() - 2 * 3600e3) });
  await mk({ _id: processing, status: "PROCESSING", createdAt: new Date(Date.now() - 30 * 3600e3) });

  await runJob("pending-checkout-cleanup");

  const s = await Transaction.findById(stale).lean();
  assert.equal(s.status, "CANCELLED");
  assert.match(s.failureReason, /^ABANDONED_CHECKOUT/, "reason recorded so a late payment can revive it");
  assert.equal((await Transaction.findById(fresh).lean()).status, "PENDING");
  assert.equal((await Transaction.findById(processing).lean()).status, "PROCESSING");
});

test("expiry-reminders: sends at the customer's usual IST hour, once", async () => {
  const sent = [];
  setEmailDelivery(async (msg) => sent.push(msg));
  try {
    const owner = await insertUser();
    // Usually active at the current IST hour
    await UserUsage.collection.insertOne({ userId: owner._id, tenantId, date: startOfZonedDay(), hourlyActivity: { [String(zonedHour())]: 25 } });
    const lic = await insertLicense({ ownerUserId: owner._id, productId: oid(), licenseKey: "LIC-CRON-REMIND", endDate: new Date(Date.now() + 2.5 * DAY) });

    await runJob("expiry-reminders");
    const after1 = await License.findById(lic._id).lean();
    assert.ok(after1.remindersSent?.["3"] || after1.remindersSent?.get?.("3"), "3-day reminder recorded");
    assert.ok(sent.some((m) => m.to === owner.email), "customer emailed");

    const count = sent.length;
    await runJob("expiry-reminders");
    assert.equal(sent.filter((m) => m.to === owner.email).length, sent.slice(0, count).filter((m) => m.to === owner.email).length, "not sent twice");
  } finally {
    setEmailDelivery(null);
  }
});

test("expiry-reminders: waits when it isn't the customer's hour", async () => {
  const sent = [];
  setEmailDelivery(async (msg) => sent.push(msg));
  try {
    const owner = await insertUser();
    const otherHour = (zonedHour() + 6) % 24;
    await UserUsage.collection.insertOne({ userId: owner._id, tenantId, date: startOfZonedDay(), hourlyActivity: { [String(otherHour)]: 40 } });
    await insertLicense({ ownerUserId: owner._id, productId: oid(), licenseKey: "LIC-CRON-WAIT", endDate: new Date(Date.now() + 6.5 * DAY) });
    await runJob("expiry-reminders");
    assert.ok(!sent.some((m) => m.to === owner.email));
  } finally {
    setEmailDelivery(null);
  }
});
