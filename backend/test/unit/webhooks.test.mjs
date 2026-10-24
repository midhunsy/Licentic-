// Webhook signing (server side) against the SDK's verifier, and endpoint URL safety
import { test } from "node:test";
import assert from "node:assert/strict";
import { signPayload, assertSafeEndpointUrl, newSecret, paymentPayload } from "../../src/services/webhook.service.js";
import { Licentic } from "../../sdk/licentic.js";

test("a signed delivery verifies with the SDK and parses the event", () => {
  const secret = newSecret();
  const body = JSON.stringify({ id: "evt_1", type: "license.expired", data: { license: { licenseKey: "LIC-1" } } });
  const event = Licentic.verifyWebhook(body, signPayload(secret, body), secret);
  assert.equal(event.type, "license.expired");
  assert.match(secret, /^whsec_/);
});

test("tampered body, wrong secret or old timestamp is rejected", () => {
  const secret = newSecret();
  const body = '{"type":"license.renewed"}';
  const header = signPayload(secret, body);
  assert.throws(() => Licentic.verifyWebhook('{"type":"license.revoked"}', header, secret), /doesn't match/);
  assert.throws(() => Licentic.verifyWebhook(body, header, newSecret()), /doesn't match/);
  const old = signPayload(secret, body, Math.floor(Date.now() / 1000) - 3600);
  assert.throws(() => Licentic.verifyWebhook(body, old, secret), /too old/);
  assert.throws(() => Licentic.verifyWebhook(body, "garbage", secret), /Malformed/);
});

test("in production, webhook URLs must be https and public", async () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    await assert.rejects(assertSafeEndpointUrl("http://example.com/hook"), /https/);
    await assert.rejects(assertSafeEndpointUrl("https://127.0.0.1/hook"), /public address/);
    await assert.rejects(assertSafeEndpointUrl("https://10.0.0.5/hook"), /public address/);
    await assert.rejects(assertSafeEndpointUrl("https://192.168.1.20/hook"), /public address/);
    await assert.rejects(assertSafeEndpointUrl("https://169.254.169.254/latest/meta-data"), /public address/);
    await assert.rejects(assertSafeEndpointUrl("https://user:pass@8.8.8.8/hook"), /credentials/);
    await assert.rejects(assertSafeEndpointUrl("not a url"), /full URL/);
    const ok = await assertSafeEndpointUrl("https://8.8.8.8/licentic/webhook");
    assert.equal(ok.hostname, "8.8.8.8");
  } finally {
    process.env.NODE_ENV = previous;
  }
});

test("payment payload names the kind of payment", () => {
  const base = { _id: "64b000000000000000000001", amount: 1180, subtotal: 1000, gstAmount: 180, status: "SUCCESS" };
  assert.equal(paymentPayload({ ...base, isRenewal: true }).kind, "renewal");
  assert.equal(paymentPayload({ ...base, isUpgrade: true }).kind, "upgrade");
  assert.equal(paymentPayload({ ...base, transactionType: "USER_LIMIT_UPGRADE" }).kind, "seat_upgrade");
  assert.equal(paymentPayload(base).kind, "purchase");
  assert.equal(paymentPayload(base).currency, "INR");
});
