// Pure pricing, GST and invoice-wording rules (no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import { financialYear, splitGst, SAC_CODE } from "../../src/services/gst.service.js";
import { amountInWords } from "../../src/services/invoice.service.js";
import { priceForCycle, withGst, addBillingCycle, getPlanUserLimit, getLicenseUserLimit, toPaise, resolvePurchaseUsers, MAX_PURCHASE_USERS } from "../../src/services/pricing.service.js";

test("financial year runs April to March", () => {
  assert.equal(financialYear(new Date(2026, 2, 31)), "2025-26");
  assert.equal(financialYear(new Date(2026, 3, 1)), "2026-27");
  assert.equal(financialYear(new Date(2099, 11, 31)), "2099-00");
});

test("intra-state supply splits GST into equal CGST and SGST", () => {
  const s = splitGst({ taxableValue: 1000, gstAmount: 180, supplierStateCode: "27", buyerStateCode: "27" });
  assert.deepEqual(s, { placeOfSupply: "27", interState: false, cgst: 90, sgst: 90, igst: 0 });
});

test("odd paise still add up to the GST amount", () => {
  const s = splitGst({ taxableValue: 100.05, gstAmount: 18.01, supplierStateCode: "27", buyerStateCode: "27" });
  assert.equal(Math.round((s.cgst + s.sgst) * 100), 1801);
});

test("inter-state supply is charged as IGST", () => {
  const s = splitGst({ taxableValue: 1000, gstAmount: 180, supplierStateCode: "27", buyerStateCode: "29" });
  assert.deepEqual(s, { placeOfSupply: "29", interState: true, cgst: 0, sgst: 0, igst: 180 });
});

test("unknown buyer state defaults to the supplier's state (B2C)", () => {
  const s = splitGst({ taxableValue: 1000, supplierStateCode: "27" });
  assert.equal(s.placeOfSupply, "27");
  assert.equal(s.interState, false);
  assert.equal(s.cgst + s.sgst, 180);
});

test("software licensing SAC code", () => {
  assert.equal(SAC_CODE, "997331");
});

test("amount in words uses the Indian numbering system", () => {
  assert.equal(amountInWords(0), "Zero Rupees Only");
  assert.equal(amountInWords(5888.2), "Five Thousand Eight Hundred Eighty Eight Rupees and Twenty Paise Only");
  assert.equal(amountInWords(123456789), "Twelve Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine Rupees Only");
  assert.equal(amountInWords(100000), "One Lakh Rupees Only");
});

const plan = {
  price: { amount: 499 },
  features: new Map([["user-limit", 10]]),
  discountConfig: { yearly: 20 },
};

test("plan price scales with months, users and cycle discount", () => {
  assert.equal(getPlanUserLimit(plan), 10);
  assert.equal(priceForCycle(plan, "monthly").subtotal, 4990);
  const yearly = priceForCycle(plan, "yearly");
  assert.equal(yearly.base, 59880);
  assert.equal(yearly.discountPct, 20);
  assert.equal(yearly.subtotal, 47904);
});

test("per-user-per-day pricing counts days", () => {
  const daily = { price: { amount: 2, priceUnit: "per_user_per_day" }, features: { users: 3 } };
  assert.equal(priceForCycle(daily, "quarterly").subtotal, 2 * 90 * 3);
});

test("invalid billing cycle is a 400", () => {
  assert.throws(() => priceForCycle(plan, "weekly"), (err) => err.statusCode === 400);
});

test("GST is 18% rounded to paise", () => {
  assert.deepEqual(withGst(4990), { subtotal: 4990, gst: 898.2, total: 5888.2 });
  assert.equal(toPaise(5888.2), 588820);
});

test("purchased seats override the plan's user limit", () => {
  assert.equal(getLicenseUserLimit({ maxLimits: { "user-limit": 40 } }, plan), 40);
  assert.equal(getLicenseUserLimit({ maxLimits: {} }, plan), 10);
});

test("billing cycles add calendar months", () => {
  const end = addBillingCycle(new Date(2026, 0, 15), "quarterly");
  assert.equal(end.getMonth(), 3);
  assert.equal(end.getDate(), 15);
});

test("checkout quantity: defaults to the plan, may go up, never below or past the cap", () => {
  const perNumber = { price: { amount: 300 }, features: new Map([["user-limit", 1]]), discountConfig: { yearly: 20 } };
  assert.equal(resolvePurchaseUsers(perNumber, undefined), 1);
  assert.equal(resolvePurchaseUsers(perNumber, ""), 1);
  assert.equal(resolvePurchaseUsers(perNumber, 10), 10);
  assert.equal(resolvePurchaseUsers(perNumber, "12"), 12);
  assert.throws(() => resolvePurchaseUsers(perNumber, 0), /at least 1 user/);
  assert.throws(() => resolvePurchaseUsers(perNumber, 2.5), /whole number/);
  assert.throws(() => resolvePurchaseUsers(perNumber, MAX_PURCHASE_USERS + 1), /At most/);
  assert.throws(() => resolvePurchaseUsers(plan, 3), /at least 10 users/); // a 10-user plan cannot be bought for 3
  // Free plans ignore the quantity
  assert.equal(resolvePurchaseUsers({ price: { amount: 0 }, features: new Map([["user-limit", 5]]) }, 50), 5);
  // 10 numbers at Rs 300, yearly with 20% off: 300 x 12 x 10 x 0.8
  assert.equal(priceForCycle(perNumber, "yearly", 10).subtotal, 28800);
  assert.equal(withGst(priceForCycle(perNumber, "monthly", 10).subtotal).total, 3540);
});
