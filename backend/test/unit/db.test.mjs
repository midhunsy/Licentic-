// Database-backed building blocks: invoice numbering, tenant isolation, cron locks, email outbox
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

process.env.MICROSOFT_TENANT_ID = "";
process.env.CRON_ENABLED = "true";

let replSet;
before(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(replSet.getUri("licentic_unit"));
});
after(async () => {
  await mongoose.connection.syncIndexes().catch(() => {});
  await mongoose.disconnect();
  await replSet?.stop();
});

const { default: Organization } = await import("../../src/models/organization.model.js");
const { default: Transaction } = await import("../../src/models/transaction.model.js");
const { default: Product } = await import("../../src/models/product.model.js");
const { issueInvoice, issueCreditNote } = await import("../../src/services/gst.service.js");
const { runWithContext } = await import("../../src/utils/requestContext.js");
const { runExclusive, JobLock } = await import("../../src/utils/jobLock.js");
const { default: EmailOutbox } = await import("../../src/models/emailOutbox.model.js");
const { createTransporter, processEmailOutbox, setEmailDelivery, MAX_ATTEMPTS } = await import("../../src/services/email/transporter.js");

const newOrg = (name, extra = {}) =>
  Organization.create({ name, slug: `${name.toLowerCase()}-${Date.now()}`, ...extra });

const paidTxn = (tenantId, extra = {}) =>
  new Transaction({
    tenantId,
    licenseId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    amount: 1180,
    subtotal: 1000,
    gstAmount: 180,
    status: "PAYMENT_VERIFIED",
    ...extra,
  });

test("invoice numbers run consecutively per organization", async () => {
  const a = await newOrg("Alpha", { invoicePrefix: "ALP", stateCode: "27", gstin: "27AAPFU0939F1ZV" });
  const b = await newOrg("Beta", { invoicePrefix: "BET" });

  const a1 = await issueInvoice(paidTxn(a._id));
  const a2 = await issueInvoice(paidTxn(a._id));
  const b1 = await issueInvoice(paidTxn(b._id));

  assert.match(a1.invoiceNumber, /^ALP\/\d{4}-\d{2}\/00001$/);
  assert.match(a2.invoiceNumber, /^ALP\/\d{4}-\d{2}\/00002$/);
  assert.match(b1.invoiceNumber, /^BET\/\d{4}-\d{2}\/00001$/, "each organization has its own series");
  assert.equal(a1.tax.supplierGstin, "27AAPFU0939F1ZV");
  assert.equal(a1.tax.cgst + a1.tax.sgst, 180);
});

test("issuing an invoice twice keeps the first number", async () => {
  const org = await newOrg("Gamma");
  const txn = await issueInvoice(paidTxn(org._id));
  const number = txn.invoiceNumber;
  await issueInvoice(txn);
  assert.equal(txn.invoiceNumber, number);
});

test("a new financial year restarts the series", async () => {
  const org = await newOrg("Delta", { invoicePrefix: "DEL" });
  const march = await issueInvoice(paidTxn(org._id, { invoiceDate: new Date(2027, 2, 31) }));
  const april = await issueInvoice(paidTxn(org._id, { invoiceDate: new Date(2027, 3, 1) }));
  assert.equal(march.invoiceNumber, "DEL/2026-27/00001");
  assert.equal(april.invoiceNumber, "DEL/2027-28/00001");
});

test("an aborted payment transaction gives its invoice number back", async () => {
  const org = await newOrg("Epsilon", { invoicePrefix: "EPS" });
  const session = await mongoose.startSession();
  await assert.rejects(
    session.withTransaction(async () => {
      await issueInvoice(paidTxn(org._id), session);
      throw new Error("fulfilment failed");
    })
  );
  await session.endSession();
  const next = await issueInvoice(paidTxn(org._id));
  assert.match(next.invoiceNumber, /\/00001$/, "no gap after a rollback");
});

test("credit notes have their own series", async () => {
  const org = await newOrg("Zeta", { invoicePrefix: "ZET" });
  const txn = await issueInvoice(paidTxn(org._id));
  await issueCreditNote(txn);
  assert.match(txn.creditNoteNumber, /^ZET-CN\/\d{4}-\d{2}\/00001$/);
});

test("tenant scope hides another organization's documents", async () => {
  const a = await newOrg("Eta");
  const b = await newOrg("Theta");
  await Product.collection.insertMany([
    { name: "Eta product", productId: `P-ETA-${Date.now()}`, tenantId: a._id },
    { name: "Theta product", productId: `P-THETA-${Date.now()}`, tenantId: b._id },
  ]);
  const seenByA = await runWithContext({ tenantId: String(a._id) }, async () => await Product.find({ name: /product$/ }).lean());
  assert.deepEqual(seenByA.map((p) => p.name), ["Eta product"]);
  const countByB = await runWithContext({ tenantId: String(b._id) }, async () => await Product.countDocuments({ name: "Eta product" }));
  assert.equal(countByB, 0);
});

test("only one caller runs a locked job at a time", async () => {
  let running = 0;
  let maxConcurrent = 0;
  let runs = 0;
  const job = async () => {
    running++;
    runs++;
    maxConcurrent = Math.max(maxConcurrent, running);
    await new Promise((r) => setTimeout(r, 100));
    running--;
    return "done";
  };
  const results = await Promise.all(Array.from({ length: 5 }, () => runExclusive("unit-job", job)));
  assert.equal(runs, 1);
  assert.equal(maxConcurrent, 1);
  assert.equal(results.filter((r) => r === "done").length, 1);

  // Released after finishing: the next tick runs again
  assert.equal(await runExclusive("unit-job", job), "done");
  const lock = await JobLock.findById("unit-job").lean();
  assert.ok(lock.lastFinishedAt);
  assert.equal(lock.lastError, null);
});

test("a crashed job's lease expires and the job can run again", async () => {
  await JobLock.updateOne({ _id: "stale-job" }, { $set: { owner: "dead-instance", lockedUntil: new Date(Date.now() - 1000) } }, { upsert: true });
  assert.equal(await runExclusive("stale-job", async () => "recovered"), "recovered");
});

test("a failed email is queued, retried with backoff, then delivered", async () => {
  await EmailOutbox.deleteMany({});
  let calls = 0;
  setEmailDelivery(async () => {
    calls++;
    if (calls <= 2) throw new Error("Graph unavailable");
  });

  await assert.rejects(createTransporter().sendMail({ to: "a@example.com", subject: "Hi", html: "<p>secret</p>" }));
  let item = await EmailOutbox.findOne({ to: "a@example.com" }).lean();
  assert.equal(item.status, "pending");
  assert.ok(item.nextAttemptAt > new Date(), "first retry is scheduled in the future");

  // Not due yet: nothing happens
  assert.deepEqual(await processEmailOutbox(), { sent: 0, retried: 0, failed: 0 });

  await EmailOutbox.updateOne({ _id: item._id }, { $set: { nextAttemptAt: new Date(0) } });
  assert.deepEqual(await processEmailOutbox(), { sent: 0, retried: 1, failed: 0 });

  await EmailOutbox.updateOne({ _id: item._id }, { $set: { nextAttemptAt: new Date(0) } });
  assert.deepEqual(await processEmailOutbox(), { sent: 1, retried: 0, failed: 0 });

  item = await EmailOutbox.findById(item._id).lean();
  assert.equal(item.status, "sent");
  assert.equal(item.html, null, "body (may hold passwords) is cleared after delivery");
  assert.ok(item.finishedAt);
});

test("an email that keeps failing is given up after the last attempt", async () => {
  await EmailOutbox.deleteMany({});
  setEmailDelivery(async () => {
    throw new Error("mailbox not found");
  });
  await assert.rejects(createTransporter().sendMail({ to: "b@example.com", subject: "Hi", html: "x" }));
  for (let i = 1; i < MAX_ATTEMPTS; i++) {
    await EmailOutbox.updateMany({}, { $set: { nextAttemptAt: new Date(0) } });
    await processEmailOutbox();
  }
  const item = await EmailOutbox.findOne({ to: "b@example.com" }).lean();
  assert.equal(item.status, "failed");
  assert.equal(item.attempts, MAX_ATTEMPTS);
  assert.equal(item.html, null);
  setEmailDelivery(null);
});

test("passwords are hashed at cost 12; a hash is only stored as-is when the code says so", async () => {
  const { default: User, BCRYPT_ROUNDS } = await import("../../src/models/user.model.js");
  const bcrypt = (await import("bcryptjs")).default;
  const org = await newOrg("Hashing");
  const lookalike = "$2b$10$" + "B".repeat(53);
  const u = await User.create({ name: "Hash Test", email: `hash${Date.now()}@example.com`, password: lookalike, tenantId: org._id });
  assert.equal(BCRYPT_ROUNDS, 12);
  assert.equal(bcrypt.getRounds(u.password), 12);
  assert.ok(await bcrypt.compare(lookalike, u.password)); // hashed, not stored as typed

  const synced = await User.findById(u._id);
  synced.password = await bcrypt.hash("Synced#Pass1", 10);
  synced.$locals.passwordIsHash = true;
  await synced.save();
  assert.ok(await bcrypt.compare("Synced#Pass1", (await User.findById(u._id)).password));

  const bad = await User.findById(u._id);
  bad.password = "not-a-hash";
  bad.$locals.passwordIsHash = true;
  await assert.rejects(bad.save(), /bcrypt hash/);
});

test("signing in upgrades an older, cheaper password hash", async () => {
  const { default: User } = await import("../../src/models/user.model.js");
  const { loginUserService } = await import("../../src/services/user.service.js");
  const bcrypt = (await import("bcryptjs")).default;
  const org = await newOrg("Rehash");
  const email = `rehash${Date.now()}@example.com`;
  const u = await User.create({ name: "Old Hash", email, password: "Temp#Pass123", tenantId: org._id });
  await User.collection.updateOne({ _id: u._id }, { $set: { password: await bcrypt.hash("Old#Password9", 10) } });

  await loginUserService({ email, password: "Old#Password9" });
  const after = await User.collection.findOne({ _id: u._id });
  assert.equal(bcrypt.getRounds(after.password), 12);
  assert.ok(await bcrypt.compare("Old#Password9", after.password));
});
