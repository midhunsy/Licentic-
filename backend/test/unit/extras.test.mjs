// Buying more on a license: prices for the days left, fixed-length plans priced per term, add-ons at renewal
import test from "node:test";
import assert from "node:assert/strict";
import { quoteItem, perDay } from "../../src/services/extras.service.js";
import { addOnsSubtotal, addOnExtras } from "../../src/services/pricing.service.js";

const DAY = 86_400_000;
const now = new Date("2027-01-01T00:00:00Z");
const lic = (plan, daysLeft, termDays = 365, extra = {}) => ({
  status: "active",
  licenseTypeId: plan,
  startDate: new Date(now - (termDays - daysLeft) * DAY),
  endDate: new Date(+now + daysLeft * DAY),
  ...extra,
});

test("a fixed 365-day plan: one more unit for a full term costs the term price, not 12 months of it", () => {
  const plan = { fixedDays: 365, price: { amount: 2400, priceUnit: "per_user_per_month" } };
  const q = quoteItem(lic(plan, 365), { unitPrice: 2400, current: 1 }, 1, now);
  assert.equal(q.subtotal, 2400);
  assert.equal(q.total, 2832);
  assert.equal(q.newLimit, 2);
});

test("half a term left: half the price (users add-on at 500 per year)", () => {
  const plan = { fixedDays: 365, price: { amount: 2400 } };
  const q = quoteItem(lic(plan, 182.5), { unitPrice: 500, current: 1 }, 2, now);
  assert.ok(Math.abs(q.subtotal - 500) < 1.5, `subtotal ${q.subtotal}`);
});

test("a monthly-priced plan: price per month for the days left", () => {
  const plan = { price: { amount: 300, priceUnit: "per_user_per_month" } };
  const q = quoteItem(lic(plan, 30, 30), { unitPrice: 300, current: 5 }, 1, now);
  assert.equal(q.subtotal, 300);
  assert.equal(perDay(plan, 300), 10);
});

test("refuses nothing to add, too many, or an ended license", () => {
  const plan = { fixedDays: 365, price: { amount: 2400 } };
  assert.throws(() => quoteItem(lic(plan, 100), { unitPrice: 500, current: 1 }, 0, now));
  assert.throws(() => quoteItem(lic(plan, 100), { unitPrice: 500, current: 1 }, 101, now));
  assert.throws(() => quoteItem(lic(plan, -1), { unitPrice: 500, current: 1 }, 1, now));
});

test("renewal charges add-ons beyond what the plan includes: once per term on a fixed plan", () => {
  const plan = { fixedDays: 365, price: { amount: 2400 }, addOns: [{ slug: "dashboard-users", price: 500, included: 1 }] };
  const l = lic(plan, 10, 365, { maxLimits: new Map([["dashboard-users", 4]]) });
  assert.equal(addOnExtras(l, plan.addOns[0]), 3);
  assert.equal(addOnsSubtotal(l, "yearly"), 1500); // never 12 x
  assert.equal(addOnsSubtotal(lic(plan, 10), "monthly"), 0); // none bought
});

test("renewal of a cycle plan: add-on price per month x months, after the cycle discount", () => {
  const plan = { price: { amount: 100 }, discountConfig: { yearly: 20 }, addOns: [{ slug: "dashboard-users", price: 50, included: 0 }] };
  const l = lic(plan, 10, 365, { maxLimits: { "dashboard-users": 2 }, purchasedExtras: { "dashboard-users": 2 } });
  assert.equal(addOnsSubtotal(l, "yearly"), 960); // 50 x 12 x 2 x 0.8
});
