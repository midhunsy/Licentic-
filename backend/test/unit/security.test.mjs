// Token and two-factor primitives (no database)
import { test } from "node:test";
import assert from "node:assert/strict";
import { totpCode, verifyTotp, generateTotpSecret, otpauthUrl } from "../../src/utils/totp.js";

// RFC 6238 appendix B, SHA-1 secret "12345678901234567890"
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test("TOTP matches the RFC 6238 test vectors", () => {
  assert.equal(totpCode(RFC_SECRET, 59 * 1000), "287082");
  assert.equal(totpCode(RFC_SECRET, 1111111109 * 1000), "081804");
  assert.equal(totpCode(RFC_SECRET, 1234567890 * 1000), "005924");
});

test("TOTP accepts one step of clock drift, not two", () => {
  const now = 1_800_000_000_000;
  assert.equal(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, now - 30_000), now), true);
  assert.equal(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, now + 30_000), now), true);
  assert.equal(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, now - 90_000), now), false);
});

test("TOTP rejects malformed codes", () => {
  assert.equal(verifyTotp(RFC_SECRET, "12345"), false);
  assert.equal(verifyTotp(RFC_SECRET, "abcdef"), false);
  assert.equal(verifyTotp(null, "123456"), false);
});

test("generated secrets are 32 base32 characters", () => {
  const s = generateTotpSecret();
  assert.match(s, /^[A-Z2-7]{32}$/);
  assert.notEqual(s, generateTotpSecret());
  assert.match(otpauthUrl({ secret: s, account: "a@b.c" }), /^otpauth:\/\/totp\/Licentic:a%40b\.c\?secret=/);
});

test("access tokens carry the tenant and are rejected when tampered", async () => {
  process.env.JWT_SECRET ||= "unit-test-secret-0123456789abcdef0123456789";
  const { generateAccessToken, verifyAccessToken } = await import("../../src/utils/Token.js");
  const token = generateAccessToken({ _id: "64b000000000000000000001", role: "customer", tenantId: "64b000000000000000000009", tokenVersion: 3 });
  const payload = verifyAccessToken(token);
  assert.equal(payload.role, "customer");
  assert.equal(String(payload.tenantId), "64b000000000000000000009");
  assert.equal(payload.tv, 3);

  const [h, p, s] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...payload, role: "admin" })).toString("base64url");
  assert.throws(() => verifyAccessToken(`${h}.${forged}.${s}`));
});

test("webhook payments must match what Razorpay's API returns", async () => {
  const { paymentMatches } = await import("../../src/utils/razorpayMatch.js");
  const claimed = { id: "pay_1", order_id: "order_1", status: "captured", amount: 10000 };
  assert.ok(paymentMatches(claimed, { ...claimed }));
  assert.ok(paymentMatches(claimed, { ...claimed, amount: "10000" }));
  assert.ok(!paymentMatches(claimed, null));
  assert.ok(!paymentMatches(claimed, { ...claimed, status: "authorized" }));
  assert.ok(!paymentMatches(claimed, { ...claimed, order_id: "order_2" }));
  assert.ok(!paymentMatches(claimed, { ...claimed, amount: 100 }));
  assert.ok(!paymentMatches(claimed, { ...claimed, id: "pay_2" }));
});

test("local dev origins are recognised (never trusted for CORS in production)", async () => {
  const { isLocalOrigin } = await import("../../src/config/corsDefaults.js");
  for (const o of ["http://localhost:5173", "http://127.0.0.1:4000", "https://localhost", "http://[::1]:8080"]) assert.ok(isLocalOrigin(o), o);
  for (const o of ["https://dashboard.licentic.org", "https://localhost.evil.com", "http://localhost.example.org:5173"]) assert.ok(!isLocalOrigin(o), o);
});

test("webhook refunds must match what Razorpay's API returns", async () => {
  const { refundMatches } = await import("../../src/utils/razorpayMatch.js");
  const claimed = { id: "rfnd_1", payment_id: "pay_1", status: "processed", amount: 10000 };
  assert.ok(refundMatches(claimed, { ...claimed }));
  assert.ok(!refundMatches(claimed, { ...claimed, status: "pending" }));
  assert.ok(!refundMatches(claimed, { ...claimed, payment_id: "pay_2" }));
  assert.ok(!refundMatches(claimed, { ...claimed, amount: 5000 }));
});

test("activity log names changes from the URL (ids and license keys become placeholders)", async () => {
  process.env.JWT_SECRET ||= "x".repeat(40);
  const { patternOf, nameFor } = await import("../../src/services/activity.service.js");
  assert.equal(patternOf("/api/customer-support/6ad88ca0ee80999c0b231ee8?x=1"), "/api/customer-support/:id");
  assert.equal(patternOf("/api/v1/licenses/LIC-AB12C-DE34F-GH56I-JK78L/activate"), "/api/v1/licenses/:licenseKey/activate");
  assert.equal(nameFor("PATCH", "/api/customer-support/:id").action, "support.ticket_update");
  assert.equal(nameFor("POST", "/api/v1/licenses/:licenseKey/activate").action, "device.activate");
  assert.equal(nameFor("DELETE", "/api/user/:id").action, "user.delete");
  assert.equal(nameFor("PATCH", "/api/license/:id/enterprise-customize").action, "license.enterprise_customize");
  assert.equal(nameFor("GET", "/api/activity", true).action, "report.export");
});

test("password rules: length, letters and numbers, not personal, not common", async () => {
  const { passwordProblems } = await import("../../src/utils/passwordPolicy.js");
  assert.deepEqual(passwordProblems("Saffron#River42"), []);
  assert.ok(passwordProblems("short1").some((p) => /10 characters/.test(p)));
  assert.ok(passwordProblems("abcdefghijkl").some((p) => /letters and numbers/.test(p)));
  assert.ok(passwordProblems("Password123").some((p) => /common/.test(p)));
  assert.ok(passwordProblems("meera2026xyz", { email: "meera.shah@example.com" }).some((p) => /name or email/.test(p)));
  assert.ok(passwordProblems("rajeshkumar99", { name: "Rajesh Kumar" }).some((p) => /name or email/.test(p)));
});

test("request bodies lose database operators at any depth", async () => {
  const { sanitizeBody } = await import("../../src/middleware/sanitize.middleware.js");
  const req = { body: { email: { $ne: null }, nested: { list: [{ $gt: "" , ok: 1 }], keep: "x" }, $where: "1" } };
  let called = false;
  sanitizeBody(req, {}, () => (called = true));
  assert.ok(called);
  assert.deepEqual(req.body, { email: {}, nested: { list: [{ ok: 1 }], keep: "x" } });
});
