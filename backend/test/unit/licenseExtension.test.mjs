// Reward days (POST /api/v1/license/extend): added to the current expiry once per referenceId;
// a customer's queued renewal (from before one-license-per-product) moves back by the same days
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

process.env.MICROSOFT_TENANT_ID = "";

let replSet;
before(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  await mongoose.connect(replSet.getUri("licentic_ext"));
});
after(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

const { default: Organization } = await import("../../src/models/organization.model.js");
const { default: License } = await import("../../src/models/license.model.js");
const { default: User } = await import("../../src/models/user.model.js");
const { default: LicenseExtension } = await import("../../src/models/licenseExtension.model.js");
const { extendLicense } = await import("../../src/services/licenseExtension.service.js");

const DAY = 24 * 60 * 60 * 1000;

const setup = async () => {
  const org = await Organization.create({ name: "Ext Org", slug: `ext-${Date.now()}-${Math.random()}` });
  await LicenseExtension.syncIndexes();
  const owner = await User.create({ name: "Reward Customer", email: `rc${Date.now()}@example.com`, role: "customer", tenantId: org._id, projectKey: "customer" });
  const productId = new mongoose.Types.ObjectId();
  const base = { tenantId: org._id, ownerUserId: owner._id, productId, licenseTypeId: new mongoose.Types.ObjectId(), totalUnits: 1, remainingUnits: 1, validityDays: 30 };
  const end = new Date(Date.now() + 20 * DAY);
  const active = await License.create({ ...base, licenseKey: `LIC-A-${Date.now()}`, status: "active", startDate: new Date(), endDate: end });
  const queued = await License.create({
    ...base,
    licenseKey: `LIC-Q-${Date.now()}`,
    status: "queued",
    startDate: end,
    scheduledStartDate: end,
    endDate: new Date(end.getTime() + 30 * DAY),
  });
  return { owner, active, queued, end };
};

test("days go on the current expiry and the queued renewal moves back with it", async () => {
  const { owner, active, queued, end } = await setup();
  const out = await extendLicense({ licenseId: String(active._id), email: owner.email, days: 7, referenceId: "REF-1" });
  assert.equal(out.success, true);
  assert.equal(out.alreadyApplied, false);
  assert.equal(new Date(out.newEndDate).getTime(), end.getTime() + 7 * DAY);

  const q = await License.findById(queued._id).lean();
  assert.equal(q.scheduledStartDate.getTime(), end.getTime() + 7 * DAY);
  assert.equal(q.startDate.getTime(), end.getTime() + 7 * DAY);
  assert.equal(q.endDate.getTime(), end.getTime() + 37 * DAY);
});

test("the same referenceId never adds twice", async () => {
  const { owner, active, end } = await setup();
  await extendLicense({ licenseId: String(active._id), email: owner.email, days: 7, referenceId: "REF-2" });
  const again = await extendLicense({ licenseId: String(active._id), email: owner.email, days: 7, referenceId: "REF-2" });
  assert.equal(again.alreadyApplied, true);
  assert.equal(new Date(again.newEndDate).getTime(), end.getTime() + 7 * DAY);
  assert.equal((await License.findById(active._id).lean()).endDate.getTime(), end.getTime() + 7 * DAY);
});

test("a wrong email is refused and changes nothing", async () => {
  const { active, end } = await setup();
  await assert.rejects(
    extendLicense({ licenseId: String(active._id), email: "someone.else@example.com", days: 7, referenceId: "REF-3" }),
    (err) => err.code === "EMAIL_MISMATCH"
  );
  assert.equal((await License.findById(active._id).lean()).endDate.getTime(), end.getTime());
});
