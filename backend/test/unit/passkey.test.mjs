import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { isolateFromDotenv } from "../../src/scripts/isolate-env.mjs";

isolateFromDotenv();
Object.assign(process.env, {
  NODE_ENV: "test",
  JWT_SECRET: "passkey-test-jwt-secret-0123456789abcdef",
  PASSKEY_PEPPER: "test-passkey-pepper-not-for-production-0123456789",
  EXTERNAL_API_KEY: "test-external-api-key",
  RAZORPAY_KEY_ID: "rzp_test_dummy",
  RAZORPAY_KEY_SECRET: "rzp_test_dummy_secret",
  RAZORPAY_WEBHOOK_SECRET: "test-webhook-secret",
  MICROSOFT_TENANT_ID: "",
  MICROSOFT_CLIENT_ID: "",
  MICROSOFT_CLIENT_SECRET: "",
  EMAIL_FROM: "",
  GEOTRACK_WEBHOOK_URL: "",
  GEOTRACK_WEBHOOK_SECRET: "test-geotrack-secret",
  LMS_WEBHOOK_SECRET: "test-lms-webhook-secret",
  FRONTEND_URL: "http://localhost:5173",
  CLIENT_URL: "http://localhost:5173",
  RATE_LIMIT_DISABLED: "true",
  AUTO_RENEW_MODE: "charge",
  CRON_ENABLED: "false",
  TRUST_PROXY: "1",
});

const PASSWORD = "Pass@12345";
const INVALID = "Invalid email or Passkey";

let replSet;
let server;
let base;
let User;
let Organization;
let app;
let hashPasskey;
let verifyPasskey;
let createPasskeySecret;
let generateTotpSecret;
let totpCode;
let ensureDefaultTenant;
let orgA;
let orgB;
const users = {};
const secrets = {};

const api = async (path, { method = "POST", token, body, ip } = {}) => {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (ip) headers["X-Forwarded-For"] = ip;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, body: data };
};

const tokenFor = async (email) => {
  const result = await api("/api/auth/login", { body: { email, password: PASSWORD } });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  return result.body.token;
};

const rawUser = async (id) => User.findById(id).select("+passkeyVerifier").lean();

const setPasskey = async (user, secret) => {
  const version = (user.passkeyVersion || 0) + 1;
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passkeyEnabled: true,
        passkeyVerifier: hashPasskey({ userId: user._id, version, passkey: secret }),
        passkeyCreatedAt: new Date(),
        passkeyLastUsedAt: null,
        passkeyVersion: version,
        passkeyRotatedAt: null,
      },
    }
  );
};

const auditLogs = (filter) =>
  mongoose.connection.db.collection("auditlogs").find(filter).toArray();

const makeUser = async (email, name, tenantId, extra = {}) =>
  User.create({ name, email, role: "customer", password: PASSWORD, tenantId, ...extra });

before(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  process.env.MONGODB_URI = replSet.getUri("licentic_passkey_unit");

  ({ default: app } = await import("../../src/app.js"));
  ({ default: User } = await import("../../src/models/user.model.js"));
  ({ default: Organization } = await import("../../src/models/organization.model.js"));
  ({ ensureDefaultTenant } = await import("../../src/services/tenant.service.js"));
  ({ hashPasskey, verifyPasskey, createPasskeySecret } = await import("../../src/services/passkey.service.js"));
  ({ generateTotpSecret, totpCode } = await import("../../src/utils/totp.js"));

  await mongoose.connect(process.env.MONGODB_URI);
  await ensureDefaultTenant();

  orgA = await Organization.create({ name: "Passkey Org A", slug: "passkey-org-a" });
  orgB = await Organization.create({ name: "Passkey Org B", slug: "passkey-org-b" });

  for (const [key, email, name, tenantId, extra] of [
    ["primary", "primary@example.com", "Primary User", orgA._id, {}],
    ["random", "random@example.com", "Random User", orgA._id, {}],
    ["deactivated", "deactivated@example.com", "Deactivated User", orgA._id, { isDeleted: true }],
    ["dupA", "shared@example.com", "Shared User A", orgA._id, {}],
    ["dupB", "shared@example.com", "Shared User B", orgB._id, {}],
    ["mfa", "mfa@example.com", "Mfa User", orgA._id, {}],
    ["revoke", "revoke@example.com", "Revoke User", orgA._id, {}],
    ["rotate", "rotate@example.com", "Rotate User", orgA._id, {}],
    ["password", "password@example.com", "Password User", orgA._id, {}],
  ]) {
    users[key] = await makeUser(email, name, tenantId, extra);
  }

  const mfaSecret = generateTotpSecret();
  users.mfaSecret = mfaSecret;
  await User.updateOne(
    { _id: users.mfa._id },
    { $set: { mfaEnabled: true, mfaDevices: [{ name: "Test app", secret: mfaSecret, createdAt: new Date(), lastUsedAt: null }] } }
  );

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  await replSet?.stop();
});

test("passkey generation returns a 256-bit secret once and never stores it", async () => {
  const token = await tokenFor(users.primary.email);
  const first = await api("/api/auth/passkey/generate", { token, body: {} });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.match(first.body.passkey, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(Buffer.from(first.body.passkey, "base64url").length, 32);
  secrets.primary = first.body.passkey;

  const user = await rawUser(users.primary._id);
  assert.equal(user.passkeyEnabled, true);
  assert.notEqual(user.passkeyVerifier, first.body.passkey);
  assert.ok(!JSON.stringify(user).includes(first.body.passkey));

  const again = await api("/api/auth/passkey/generate", { token, body: {} });
  assert.equal(again.status, 409);
  assert.match(again.body.message, /Confirm/i);
});

test("generated secrets are random and independent", async () => {
  const token = await tokenFor(users.random.email);
  const a = await api("/api/auth/passkey/generate", { token, body: {} });
  const b = await api("/api/auth/passkey/generate", { token, body: { confirm: true } });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.notEqual(a.body.passkey, b.body.passkey);
  assert.equal(Buffer.from(b.body.passkey, "base64url").length, 32);
  assert.ok(!b.body.passkey.startsWith("lk_"));
  secrets.randomOld = a.body.passkey;
  secrets.random = b.body.passkey;
});

test("the stored verifier is an HMAC and verifies in constant time", async () => {
  const user = await rawUser(users.primary._id);
  assert.equal(
    user.passkeyVerifier,
    hashPasskey({ userId: user._id, version: user.passkeyVersion, passkey: secrets.primary })
  );
  assert.equal(
    verifyPasskey({ userId: user._id, version: user.passkeyVersion, passkey: secrets.primary, verifier: user.passkeyVerifier }),
    true
  );
  assert.equal(
    verifyPasskey({ userId: user._id, version: user.passkeyVersion, passkey: createPasskeySecret(), verifier: user.passkeyVerifier }),
    false
  );
});

test("passkey login ignores empty tenant context when the email is unique", async () => {
  const missing = await api("/api/auth/login/passkey", {
    body: { email: users.primary.email, passkey: secrets.primary },
  });
  assert.equal(missing.status, 200, JSON.stringify(missing.body));
  assert.ok(missing.body.token);

  const empty = await api("/api/auth/login/passkey", {
    body: { email: users.primary.email, passkey: secrets.primary, tenant: "" },
  });
  assert.equal(empty.status, 200, JSON.stringify(empty.body));
  assert.ok(empty.body.token);

  const spaced = await api("/api/auth/login/passkey", {
    body: { email: users.primary.email, passkey: secrets.primary, tenant: "   " },
  });
  assert.equal(spaced.status, 200, JSON.stringify(spaced.body));
  assert.ok(spaced.body.token);
});

test("passkey login accepts valid tenant context for a unique email", async () => {
  const result = await api("/api/auth/login/passkey", {
    body: { email: users.primary.email, passkey: secrets.primary, tenant: "passkey-org-a" },
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.ok(result.body.token);
  assert.equal(result.body.user._id, String(users.primary._id));
});

test("successful passkey login returns the normal user and token shape", async () => {
  const result = await api("/api/auth/login/passkey", {
    body: { email: users.primary.email, passkey: secrets.primary },
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.ok(result.body.token);
  assert.equal(result.body.user.email, users.primary.email);
  assert.equal(result.body.user.passkeyVerifier, undefined);
  const user = await rawUser(users.primary._id);
  assert.ok(user.passkeyLastUsedAt);

  const logs = await auditLogs({
    action: "auth.login",
    entityId: new mongoose.Types.ObjectId(users.primary._id),
    "meta.via": "passkey",
  });
  assert.ok(logs.length > 0);
  assert.ok(!JSON.stringify(logs).includes(secrets.primary));
});

test("an incorrect passkey gets the same generic response as an unknown email", async () => {
  const wrong = await api("/api/auth/login/passkey", {
    body: { email: users.primary.email, passkey: createPasskeySecret() },
  });
  const unknown = await api("/api/auth/login/passkey", {
    body: { email: "nobody@example.com", passkey: createPasskeySecret() },
  });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.message, INVALID);
  assert.equal(unknown.status, 401);
  assert.equal(unknown.body.message, INVALID);
  assert.equal(wrong.body.token, undefined);
  assert.ok(!JSON.stringify(wrong.body).includes(secrets.primary));

  const logs = await auditLogs({
    action: "auth.login_failed",
    entityId: new mongoose.Types.ObjectId(users.primary._id),
  });
  assert.ok(logs.length > 0);
});

test("unknown email never reveals whether an account exists", async () => {
  const result = await api("/api/auth/login/passkey", {
    body: { email: "missing@example.com", passkey: createPasskeySecret() },
  });
  assert.equal(result.status, 401);
  assert.equal(result.body.message, INVALID);
  assert.equal(result.body.user, undefined);
});

test("a deactivated account cannot sign in with a Passkey", async () => {
  const secret = createPasskeySecret();
  await setPasskey(users.deactivated, secret);
  const result = await api("/api/auth/login/passkey", {
    body: { email: users.deactivated.email, passkey: secret },
  });
  assert.equal(result.status, 403);
  assert.match(result.body.message, /deactivated/i);
  assert.equal(result.body.token, undefined);
});

test("duplicate emails across organizations require the tenant slug", async () => {
  const secretA = createPasskeySecret();
  const secretB = createPasskeySecret();
  await setPasskey(users.dupA, secretA);
  await setPasskey(users.dupB, secretB);

  const ambiguous = await api("/api/auth/login/passkey", {
    body: { email: users.dupA.email, passkey: secretA },
  });
  assert.equal(ambiguous.status, 409);
  assert.match(ambiguous.body.message, /organization/i);

  const scopedA = await api("/api/auth/login/passkey", {
    body: { email: users.dupA.email, passkey: secretA, tenant: "passkey-org-a" },
  });
  assert.equal(scopedA.status, 200, JSON.stringify(scopedA.body));
  assert.equal(scopedA.body.user._id, String(users.dupA._id));

  const scopedB = await api("/api/auth/login/passkey", {
    body: { email: users.dupB.email, passkey: secretB, tenant: "passkey-org-b" },
  });
  assert.equal(scopedB.status, 200, JSON.stringify(scopedB.body));
  assert.equal(scopedB.body.user._id, String(users.dupB._id));
});

test("MFA accounts get a challenge first and update last-used only after verification", async () => {
  const secret = createPasskeySecret();
  await setPasskey(users.mfa, secret);

  const first = await api("/api/auth/login/passkey", {
    body: { email: users.mfa.email, passkey: secret },
  });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.mfaRequired, true);
  assert.ok(first.body.mfaToken);
  assert.equal(first.body.token, undefined);
  assert.equal((await rawUser(users.mfa._id)).passkeyLastUsedAt, null);

  const code = totpCode(users.mfaSecret, Date.now());
  const second = await api("/api/auth/login/mfa", {
    body: { mfaToken: first.body.mfaToken, code },
  });
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.ok(second.body.token);
  assert.ok((await rawUser(users.mfa._id)).passkeyLastUsedAt);

  const logs = await auditLogs({
    action: "auth.login",
    entityId: new mongoose.Types.ObjectId(users.mfa._id),
    "meta.via": "passkey",
  });
  assert.ok(logs.length > 0);
});

test("revoking a Passkey removes the verifier and leaves password login intact", async () => {
  const token = await tokenFor(users.revoke.email);
  const generated = await api("/api/auth/passkey/generate", { token, body: {} });
  assert.equal(generated.status, 200, JSON.stringify(generated.body));

  const revoked = await api("/api/auth/passkey/revoke", { token, body: {} });
  assert.equal(revoked.status, 200, JSON.stringify(revoked.body));
  const user = await rawUser(users.revoke._id);
  assert.equal(user.passkeyEnabled, false);
  assert.equal(user.passkeyVerifier, null);

  const denied = await api("/api/auth/login/passkey", {
    body: { email: users.revoke.email, passkey: generated.body.passkey },
  });
  assert.equal(denied.status, 401);
  assert.equal(denied.body.message, INVALID);

  const password = await tokenFor(users.revoke.email);
  assert.ok(password);
  const logs = await auditLogs({
    action: "auth.passkey_revoke",
    entityId: new mongoose.Types.ObjectId(users.revoke._id),
  });
  assert.ok(logs.length > 0);
});

test("rotation invalidates the old Passkey immediately", async () => {
  const token = await tokenFor(users.rotate.email);
  const first = await api("/api/auth/passkey/generate", { token, body: {} });
  assert.equal(first.status, 200, JSON.stringify(first.body));

  const rotated = await api("/api/auth/passkey/generate", { token, body: { confirm: true } });
  assert.equal(rotated.status, 200, JSON.stringify(rotated.body));
  assert.notEqual(rotated.body.passkey, first.body.passkey);

  const old = await api("/api/auth/login/passkey", {
    body: { email: users.rotate.email, passkey: first.body.passkey },
  });
  assert.equal(old.status, 401);
  assert.equal(old.body.message, INVALID);

  const current = await api("/api/auth/login/passkey", {
    body: { email: users.rotate.email, passkey: rotated.body.passkey },
  });
  assert.equal(current.status, 200, JSON.stringify(current.body));
  assert.ok(current.body.token);

  const user = await rawUser(users.rotate._id);
  assert.equal(
    user.passkeyVerifier,
    hashPasskey({ userId: user._id, version: user.passkeyVersion, passkey: rotated.body.passkey })
  );
});

test("the dedicated Passkey login limiter blocks repeated attempts", async () => {
  process.env.RATE_LIMIT_DISABLED = "false";
  const ip = "198.51.100.77";
  try {
    let limited = null;
    for (let attempt = 0; attempt < 11; attempt++) {
      limited = await api("/api/auth/login/passkey", {
        body: { email: users.primary.email, passkey: createPasskeySecret() },
        ip,
      });
      if (attempt < 10) assert.equal(limited.status, 401);
    }
    assert.equal(limited.status, 429);
  } finally {
    process.env.RATE_LIMIT_DISABLED = "true";
  }
});

test("existing password login still works", async () => {
  const result = await api("/api/auth/login", {
    body: { email: users.password.email, password: PASSWORD },
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.ok(result.body.token);
  assert.equal(result.body.user.email, users.password.email);
});
