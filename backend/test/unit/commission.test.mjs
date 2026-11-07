// Commission rules that need no database: which rate applies, the pre-GST base, payment kinds
import { test } from "node:test";
import assert from "node:assert/strict";

const { rateFor, baseAmountOf, kindOf, stageOf } = await import("../../src/services/commission.service.js");
const { priceCredit, quoteTopUp, discountFor, creditLimitFor, canUseWallet } = await import("../../src/services/wallet.service.js");

const P1 = "6a0000000000000000000001";
const P2 = "6a0000000000000000000002";
const CP = "6b0000000000000000000001";
const settings = {
  defaultRates: { distributor: 5, channel_partner: 10 },
  productRates: [{ productId: P1, distributor: 7, channel_partner: null }],
  partnerRates: [
    { partnerId: CP, productId: P2, rate: 15 },
    { partnerId: CP, productId: null, rate: 12 },
  ],
};

test("commission: the most specific rate wins", () => {
  assert.deepEqual(rateFor(settings, CP, "channel_partner", P2), { rate: 15, source: "partner+product" });
  assert.deepEqual(rateFor(settings, CP, "channel_partner", P1), { rate: 12, source: "partner" });
  assert.deepEqual(rateFor(settings, "other", "distributor", P1), { rate: 7, source: "product" });
  // A product rate left blank for a role falls back to that role's default
  assert.deepEqual(rateFor(settings, "other", "channel_partner", P1), { rate: 10, source: "default" });
  assert.deepEqual(rateFor(settings, "other", "distributor", null), { rate: 5, source: "default" });
});

test("commission: earned on the amount before GST", () => {
  assert.equal(baseAmountOf({ subtotal: 1000, amount: 1180 }), 1000);
  assert.equal(baseAmountOf({ subtotal: 0, gstAmount: 180, amount: 1180 }), 1000);
  assert.equal(baseAmountOf({ amount: 1180 }), 1000); // product-site payments carry only the total
});

test("commission: payment kinds", () => {
  assert.equal(kindOf({ transactionType: "USER_LIMIT_UPGRADE", isUpgrade: true }), "seats");
  assert.equal(kindOf({ isRenewal: true }), "renewal");
  assert.equal(kindOf({ isUpgrade: true }), "upgrade");
  assert.equal(kindOf({}), "sale");
});

test("commission: waiting until the hold period ends, then payable", () => {
  const now = new Date("2026-10-26T00:00:00Z");
  assert.equal(stageOf({ status: "accrued", availableAt: new Date("2026-10-27") }, now), "waiting");
  assert.equal(stageOf({ status: "accrued", availableAt: new Date("2026-10-25") }, now), "payable");
  assert.equal(stageOf({ status: "paid", availableAt: new Date("2026-10-25") }, now), "paid");
});

const walletTerms = {
  enabled: true,
  scope: "selected",
  partnerIds: [CP],
  defaultDiscount: { distributor: 40, channel_partner: 50 },
  minTopUp: 10000,
  topUpMultiple: 10000,
  partnerTerms: [{ partnerId: CP, discount: 55, creditLimit: 2000 }],
};

test("wallet: credit is priced at the discount, with GST on what is paid", () => {
  assert.deepEqual(priceCredit(10000, 50), { credit: 10000, discount: 50, subtotal: 5000, gst: 900, total: 5900 });
  assert.equal(priceCredit(10000, 0).total, 11800);
});

test("wallet: a partner's own terms beat the rate for their role", () => {
  assert.equal(discountFor(walletTerms, { _id: CP, role: "channel_partner" }), 55);
  assert.equal(discountFor(walletTerms, { _id: "other", role: "distributor" }), 40);
  assert.equal(creditLimitFor(walletTerms, CP), 2000);
  assert.equal(creditLimitFor(walletTerms, "other"), 0);
});

test("wallet: top-ups respect the minimum and multiples", () => {
  const cp = { _id: CP, role: "channel_partner" };
  assert.equal(quoteTopUp(walletTerms, cp, 20000).total, 10620);
  assert.throws(() => quoteTopUp(walletTerms, cp, 5000), /minimum/);
  assert.throws(() => quoteTopUp(walletTerms, cp, 15000), /multiples/);
  assert.throws(() => quoteTopUp(walletTerms, cp, "abc"), /Enter/);
});

test("wallet: only chosen partners, and only when it is on", () => {
  assert.equal(canUseWallet(walletTerms, CP), true);
  assert.equal(canUseWallet(walletTerms, "other"), false);
  assert.equal(canUseWallet({ ...walletTerms, scope: "all" }, "other"), true);
  assert.equal(canUseWallet({ ...walletTerms, enabled: false }, CP), false);
});
