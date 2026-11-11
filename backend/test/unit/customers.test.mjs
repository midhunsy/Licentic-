// One customer account per email: folding the per-product accounts older versions created
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const { mergeDuplicateCustomers } = await import("../../src/services/customerMerge.service.js");
const { default: User } = await import("../../src/models/user.model.js");
const { default: License } = await import("../../src/models/license.model.js");
const { default: Transaction } = await import("../../src/models/transaction.model.js");
const { default: RefreshToken } = await import("../../src/models/refreshToken.model.js");
const { resolveProjectKey, CUSTOMER_PROJECT } = await import("../../src/utils/projectScope.js");
const { normalizeOrigin } = await import("../../src/services/corsStore.js");

let replSet;
before(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(replSet.getUri("licentic_customers"));
  await User.syncIndexes();
});
after(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

const oid = () => new mongoose.Types.ObjectId();
const DAY = 86_400_000;

test("customers share one key; the organization's own people keep theirs", () => {
  assert.equal(resolveProjectKey({ role: "customer", source: "geotrack" }), CUSTOMER_PROJECT);
  assert.equal(resolveProjectKey({ role: "customer", orgName: "Acme" }), CUSTOMER_PROJECT);
  assert.equal(resolveProjectKey({ role: "distributor" }), "platform");
  assert.equal(resolveProjectKey({ role: "company" }), "platform");
});

test("per-product duplicates fold into the account the person uses; everything moves with them", async () => {
  const tenantId = oid();
  const otherTenant = oid();
  const email = "asha@example.com";
  const now = Date.now();
  // GeoTrack account (bought first, never set a password), MeetHub account (password set later)
  const geo = { _id: oid(), tenantId, email, name: "Asha", role: "customer", projectKey: "product:geotrack", password: "x", createdAt: new Date(now - 30 * DAY), ownedLicenseId: [] };
  const meet = { _id: oid(), tenantId, email, name: "Asha", role: "customer", projectKey: "product:meethub", password: "y", createdAt: new Date(now - 5 * DAY), passwordChangedAt: new Date(now - 4 * DAY), ownedLicenseId: [] };
  // Same email in another organization, and a single customer: both untouched (only rekeyed)
  const elsewhere = { _id: oid(), tenantId: otherTenant, email, name: "Asha", role: "customer", projectKey: "product:geotrack", password: "z", createdAt: new Date(now) };
  const solo = { _id: oid(), tenantId, email: "solo@example.com", name: "Solo", role: "customer", projectKey: "platform", password: "s", createdAt: new Date(now) };
  await User.collection.insertMany([geo, meet, elsewhere, solo]);

  const geoLicense = oid();
  await License.collection.insertOne({ _id: geoLicense, tenantId, ownerUserId: geo._id, status: "active", totalUnits: 1 });
  await User.collection.updateOne({ _id: geo._id }, { $set: { ownedLicenseId: [geoLicense] } });
  await Transaction.collection.insertOne({ _id: oid(), tenantId, userId: geo._id, status: "SUCCESS", amount: 100 });
  await RefreshToken.collection.insertOne({ _id: oid(), userId: geo._id, tokenHash: "h", expiresAt: new Date(now + DAY) });

  const result = await mergeDuplicateCustomers();
  assert.equal(result.mergedAccounts, 1);

  const kept = await User.collection.findOne({ _id: meet._id });
  assert.equal(kept.isDeleted, undefined, "the account with the chosen password is kept");
  assert.equal(kept.projectKey, CUSTOMER_PROJECT);
  assert.deepEqual(kept.ownedLicenseId.map(String), [String(geoLicense)]);

  const folded = await User.collection.findOne({ _id: geo._id });
  assert.equal(folded.isDeleted, true);
  assert.equal(String(folded.mergedInto), String(meet._id));
  assert.equal(folded.mergedEmail, email);
  assert.notEqual(folded.email, email, "the folded account no longer answers to the email");

  assert.equal(String((await License.collection.findOne({ _id: geoLicense })).ownerUserId), String(meet._id));
  assert.equal(await Transaction.collection.countDocuments({ userId: meet._id }), 1);
  assert.equal(await RefreshToken.collection.countDocuments({ userId: geo._id }), 0, "old sessions end");

  assert.equal((await User.collection.findOne({ _id: elsewhere._id })).isDeleted, undefined, "other organizations are separate");
  assert.equal((await User.collection.findOne({ _id: solo._id })).projectKey, CUSTOMER_PROJECT);

  // Idempotent
  assert.equal((await mergeDuplicateCustomers()).mergedAccounts, 0);

  // From now on the database itself refuses a second customer account for the email
  await assert.rejects(() => User.collection.insertOne({ tenantId, email, role: "customer", projectKey: CUSTOMER_PROJECT, name: "Dup" }), /duplicate key/);
});

test("allowed websites are stored as the origin a browser sends", () => {
  assert.equal(normalizeOrigin("https://Shop.Example.com/"), "https://shop.example.com");
  assert.equal(normalizeOrigin("shop.example.com"), "https://shop.example.com");
  assert.equal(normalizeOrigin("http://a.example.com:8080/pricing?x=1"), "http://a.example.com:8080");
  assert.equal(normalizeOrigin("ftp://example.com"), null);
  assert.equal(normalizeOrigin(""), null);
});
