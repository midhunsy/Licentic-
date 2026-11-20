// One entry per customer per product: a queued renewal never shows as another customer
import { test } from "node:test";
import assert from "node:assert/strict";
const { oneEntryPerCustomerProduct } = await import("../../src/services/licenseGrouping.service.js");

const lic = (id, owner, product, status, extra = {}) => ({ _id: id, ownerUserId: { _id: owner }, productId: { _id: product }, licenseTypeId: { name: "Pro" }, status, ...extra });

test("an active license and the renewal queued behind it are one entry", () => {
  const out = oneEntryPerCustomerProduct([
    lic("q", "c1", "tally", "queued", { scheduledStartDate: new Date("2027-04-01") }),
    lic("a", "c1", "tally", "active", { endDate: new Date("2027-04-01") }),
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0]._id, "a");
  assert.equal(out[0].queuedLicenses.length, 1);
  assert.equal(out[0].queuedLicenses[0]._id, "q");
});

test("other products and other customers stay separate; older licenses fold in", () => {
  const out = oneEntryPerCustomerProduct([
    lic("a", "c1", "tally", "active"),
    lic("old", "c1", "tally", "expired"),
    lic("g", "c1", "geo", "active"),
    lic("b", "c2", "tally", "suspended"),
  ]);
  assert.deepEqual(out.map((e) => e._id).sort(), ["a", "b", "g"]);
  assert.equal(out.find((e) => e._id === "a").otherLicenses, 1);
});

test("with only a queued license, that license is the entry", () => {
  const out = oneEntryPerCustomerProduct([lic("q", "c1", "tally", "queued")]);
  assert.equal(out.length, 1);
  assert.equal(out[0]._id, "q");
  assert.equal(out[0].queuedLicenses.length, 0);
});
