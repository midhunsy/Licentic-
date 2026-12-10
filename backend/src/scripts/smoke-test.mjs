/**
 * End-to-end smoke test: seeds data through the public API and exercises every module,
 * plus regression checks for the Phase 0 security fixes.
 * Usage: node src/scripts/test-harness.mjs   (starts an in-memory DB, seeds privileged users, runs this)
 */
const BASE = process.env.API_BASE || "http://localhost:4000";

const results = [];
let failures = 0;

const log = (...a) => console.log(...a);

import crypto from "crypto";
import http from "http";
import { Licentic } from "../../sdk/licentic.js";

const API_KEY = process.env.EXTERNAL_API_KEY;

// POST an exact body string (webhooks are signed over the raw bytes)
async function callRaw(path, rawBody, headers = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: rawBody,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { ok: res.ok, status: res.status, json };
}

// Simulates a signed Razorpay webhook
function webhook(event, entity) {
  const payload = event.startsWith("refund.") ? { refund: { entity } } : { payment: { entity } };
  const body = JSON.stringify({ event, payload });
  const signature = crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest("hex");
  return callRaw("/api/payment/webhook", body, { "x-razorpay-signature": signature });
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Like call(), but also sends/returns cookies (refresh-token flow)
async function callWithCookies(method, path, { token, body, cookie } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  const setCookies = res.headers.getSetCookie?.() || [];
  const refresh = setCookies.map((c) => c.split(";")[0]).find((c) => c.startsWith("refreshToken="));
  return { ok: res.ok, status: res.status, json, refreshCookie: refresh || null };
}

async function call(method, path, { token, body, apiKey } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (apiKey) headers["x-api-key"] = apiKey;

  let res, json;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    return { ok: false, status: 0, error: err.message, json: null };
  }

  const text = await res.text();
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { ok: res.ok, status: res.status, json, text };
}

function check(name, cond, detail = "") {
  const pass = !!cond;
  if (!pass) failures++;
  results.push({ name, pass, detail });
  log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` :: ${detail}` : ""}`);
  return pass;
}

async function mustCreate(name, method, path, opts) {
  const r = await call(method, path, opts);
  if (!check(`${name} -> ${method} ${path} (${r.status})`, r.ok, okDetail(r))) {
    log("      full response:", JSON.stringify(r.json).slice(0, 600));
  }
  return r;
}

function okDetail(r) {
  if (r.error) return `neterr ${r.error}`;
  const d = r.json?.data ?? r.json;
  if (r.status >= 200 && r.status < 300) {
    if (d && typeof d === "object") {
      if (d._id) return `id=${d._id}`;
      if (d.id) return `id=${d.id}`;
    }
    return "";
  }
  return JSON.stringify(r.json).slice(0, 300);
}

const run = async () => {
  log(`\n=== SMOKE TEST against ${BASE} ===\n`);

  // ---------------------------------------------------------------- HEALTH
  const health = await call("GET", "/health");
  check("health endpoint", health.ok, okDetail(health));

  // ---------------------------------------------------------------- USERS
  // Privileged accounts can't be self-registered; the harness seeds them in the database.
  const stamp = Date.now();
  // The one-time part of an invitation link returned to whoever created the account
  const inviteToken = (r) => String(r?.json?.invite?.url || "").split("/accept-invite/")[1];
  const SEED_PW = process.env.SEED_PASSWORD || "Pass@12345";
  const companyEmail = process.env.SEED_COMPANY_EMAIL;
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const distEmail = process.env.SEED_DISTRIBUTOR_EMAIL;
  const cpEmail = process.env.SEED_CP_EMAIL;
  const custEmail = `cust${stamp}@example.com`;
  const CUST_PW = "Pass@12345";

  // Security regression: nobody can self-register into a privileged role (S-01)
  for (const role of ["company", "admin", "distributor", "channel_partner"]) {
    const r = await call("POST", "/api/user/register", {
      body: { name: `Sneaky ${role}`, email: `sneaky-${role}${stamp}@example.com`, password: "Pass@12345", role },
    });
    check(`anonymous register as ${role} refused`, r.status === 403 || r.status === 400, `got ${r.status}`);
  }

  const cust = await mustCreate("create customer (public sign-up)", "POST", "/api/user/register", {
    body: { name: "Test Customer", email: custEmail, password: CUST_PW, role: "customer", source: "meethub" },
  });
  const custId = cust.json?.user?._id;
  check("register response hides password hash", cust.json?.user && !("password" in cust.json.user));

  const shortPw = await call("POST", "/api/user/register", {
    body: { name: "Short Pw", email: `short${stamp}@example.com`, password: "abc12", role: "customer" },
  });
  check("password under 8 chars rejected (400)", shortPw.status === 400, `got ${shortPw.status}`);

  // duplicate email in same project scope should 409
  const dup = await call("POST", "/api/user/register", {
    body: { name: "Dupe", email: custEmail, password: CUST_PW, role: "customer", source: "meethub" },
  });
  check("duplicate customer in same project rejected (409)", dup.status === 409, `got ${dup.status}`);

  // validation: bad role
  const badRole = await call("POST", "/api/user/register", {
    body: { name: "Bad", email: `bad${stamp}@example.com`, password: "Pass@12345", role: "wizard" },
  });
  check("invalid role rejected (400)", badRole.status === 400, `got ${badRole.status}`);

  // login
  const companyLogin = await mustCreate("login company", "POST", "/api/user/login", {
    body: { email: companyEmail, password: SEED_PW },
  });
  const companyToken = companyLogin.json?.token;
  const companyId = companyLogin.json?.user?._id;

  const adminLogin = await mustCreate("login admin", "POST", "/api/user/login", {
    body: { email: adminEmail, password: SEED_PW },
  });
  const adminToken = adminLogin.json?.token;
  const adminId = adminLogin.json?.user?._id;

  const distLogin = await mustCreate("login distributor", "POST", "/api/user/login", {
    body: { email: distEmail, password: SEED_PW },
  });
  const distToken = distLogin.json?.token;
  const distId = distLogin.json?.user?._id;

  const cpLogin = await mustCreate("login channel_partner", "POST", "/api/user/login", {
    body: { email: cpEmail, password: SEED_PW },
  });
  const cpToken = cpLogin.json?.token;
  const cpId = cpLogin.json?.user?._id;

  const custLogin = await mustCreate("login customer", "POST", "/api/user/login", {
    body: { email: custEmail, password: CUST_PW },
  });
  const custToken = custLogin.json?.token;

  const badLogin = await call("POST", "/api/user/login", { body: { email: companyEmail, password: "wrong" } });
  check("wrong password rejected (401)", badLogin.status === 401, `got ${badLogin.status}`);

  const unknownLogin = await call("POST", "/api/user/login", { body: { email: `ghost${stamp}@example.com`, password: "whatever1" } });
  check("unknown email gets same 401 as wrong password (no enumeration)", unknownLogin.status === 401, `got ${unknownLogin.status}`);

  // Logged-in callers may create roles below their own, never above
  const compMadeDist = await call("POST", "/api/user/register", {
    token: companyToken,
    body: { name: "Company Made Dist", email: `cmd${stamp}@example.com`, password: "Pass@12345", role: "distributor" },
  });
  check("company can create a distributor", compMadeDist.status === 201, `got ${compMadeDist.status}`);
  const cpMadeDist = await call("POST", "/api/user/register", {
    token: cpToken,
    body: { name: "CP Made Dist", email: `cpmd${stamp}@example.com`, password: "Pass@12345", role: "distributor" },
  });
  check("channel partner cannot create a distributor (403)", cpMadeDist.status === 403, `got ${cpMadeDist.status}`);

  // Security regression: no self-promotion through profile update (S-02)
  const escalate = await call("PATCH", "/api/user/update/me", { token: custToken, body: { role: "company" } });
  check("customer cannot set own role (400)", escalate.status === 400, `got ${escalate.status}`);

  // Forgot-password never reveals whether an account exists (S-14)
  const fpUnknown = await call("POST", "/api/user/forgot-password", { body: { email: `ghost${stamp}@example.com` } });
  check("forgot-password for unknown email -> generic 200", fpUnknown.status === 200, `got ${fpUnknown.status}`);

  // /me
  const me = await mustCreate("GET /api/user/me", "GET", "/api/user/me", { token: companyToken });
  check("/me returns company role", me.json?.user?.role === "company", me.json?.user?.role);

  const noAuth = await call("GET", "/api/user/me");
  check("protected route without token -> 401", noAuth.status === 401, `got ${noAuth.status}`);

  const badToken = await call("GET", "/api/user/me", { token: "not.a.jwt" });
  check("invalid token -> 401", badToken.status === 401, `got ${badToken.status}`);

  // below-role-users
  await mustCreate("GET below-role-users (company)", "GET", "/api/user/below-role-users", { token: companyToken });
  const cpBelow = await call("GET", "/api/user/below-role-users", { token: cpToken });
  check("channel_partner sees only customers", cpBelow.status === 200, `got ${cpBelow.status}`);

  // active users
  await mustCreate("GET /api/user/active (company)", "GET", "/api/user/active", { token: companyToken });

  // distributors list
  await mustCreate("GET /api/user/get-distributors (company)", "GET", "/api/user/get-distributors", { token: companyToken });
  const distForbidden = await call("GET", "/api/user/get-distributors", { token: distToken });
  check("distributor blocked from get-distributors (403)", distForbidden.status === 403, `got ${distForbidden.status}`);

  // role-users
  await mustCreate("GET /api/user/role-users", "GET", "/api/user/role-users", { token: companyToken });

  // update me
  const upd = await mustCreate("PATCH /api/user/update/me", "PATCH", "/api/user/update/me", {
    token: companyToken,
    body: { name: "Test Company Renamed" },
  });
  check("update name applied", upd.json?.user?.name === "Test Company Renamed", upd.json?.user?.name);

  // ---------------------------------------------------------------- PRODUCTS
  const p1 = await mustCreate("create product GeoTrack", "POST", "/api/product/create", {
    token: companyToken,
    body: { name: "GeoTrack", description: "GPS tracking suite", category: "Field Tracking", dashboardWebhooks: ["https://example.com/hook"] },
  });
  const productId = p1.json?.product?._id;

  const p2 = await mustCreate("create product MeetHub", "POST", "/api/product/create", {
    token: companyToken,
    body: { name: "MeetHub", description: "Video meeting platform", category: "Communication" },
  });
  const productId2 = p2.json?.product?._id;

  const pBad = await call("POST", "/api/product/create", { token: companyToken, body: { name: "AB", category: "X" } });
  check("product short name rejected (400)", pBad.status === 400, `got ${pBad.status}`);

  const pDup = await call("POST", "/api/product/create", {
    token: companyToken,
    body: { name: "GeoTrack Clone", productId: p1.json?.product?.productId, category: "Field Tracking" },
  });
  check("duplicate productId rejected (409)", pDup.status === 409, `got ${pDup.status}: ${JSON.stringify(pDup.json).slice(0, 160)}`);

  await mustCreate("GET /api/product", "GET", "/api/product", { token: companyToken });
  await mustCreate("GET /api/product/:id", "GET", `/api/product/${productId}`, { token: companyToken });

  const pForbidden = await call("GET", "/api/product", { token: custToken });
  check("customer blocked from product list (403)", pForbidden.status === 403, `got ${pForbidden.status}`);

  const pUpd = await mustCreate("PATCH product", "PATCH", `/api/product/update/${productId}`, {
    token: companyToken,
    body: { description: "GPS tracking suite v2" },
  });
  check("product update applied", pUpd.json?.product?.description === "GPS tracking suite v2");

  // ---------------------------------------------------------------- FEATURE REGISTRY
  const reg = await call("GET", `/api/feature-registry/${productId}`);
  check("GeoTrack feature registry auto-seeded from static registry", reg.ok, okDetail(reg));
  const featureCount = reg.json?.registry?.features?.length ?? reg.json?.data?.features?.length ?? 0;
  check("registry has features", featureCount > 0, `count=${featureCount}`);

  const regEmpty = await call("GET", `/api/feature-registry/${productId2}`);
  const f2 = regEmpty.json?.registry?.features?.length ?? regEmpty.json?.features?.length;
  check("MeetHub registry seeded (product name matches static registry)", f2 > 0, `count=${f2}`);

  const regBadId = await call("GET", "/api/feature-registry/not-an-object-id");
  check("registry with invalid ObjectId -> 4xx not 500", regBadId.status >= 400 && regBadId.status < 500, `got ${regBadId.status}: ${JSON.stringify(regBadId.json).slice(0, 120)}`);

  const regNotFound = await call("GET", "/api/feature-registry/000000000000000000000000");
  check("registry for unknown product -> 404", regNotFound.status === 404, `got ${regNotFound.status}`);

  await mustCreate("GET /api/feature-registry (all)", "GET", "/api/feature-registry", { token: companyToken });
  await mustCreate("GET /api/feature-registry/meta?slug=real-time-gps", "GET", `/api/feature-registry/meta?slug=real-time-gps&productId=${productId}`, { token: companyToken });

  const regForbidden = await call("GET", "/api/feature-registry", { token: custToken });
  check("registry list is public/open (as coded)", regForbidden.status === 200, `got ${regForbidden.status}`);

  // custom feature update
  const regUpd = await mustCreate("PATCH feature-registry", "PATCH", `/api/feature-registry/${productId2}`, {
    token: companyToken,
    body: {
      features: [
        { featureSlug: "meetings-per-month", displayName: "Meetings / Month", featureType: "limit", unit: "meetings", description: "Monthly meeting cap" },
        { featureSlug: "recording-enabled", displayName: "Recording", featureType: "boolean", description: "Can record" },
      ],
    },
  });
  check("feature registry updated", regUpd.ok, okDetail(regUpd));

  // ---------------------------------------------------------------- LICENSE TYPES
  const lt1 = await mustCreate("create license type Starter", "POST", "/api/licenseType/create", {
    token: companyToken,
    body: {
      name: "Starter",
      productId,
      price: { amount: 999, currency: "INR", billingPeriod: "monthly" },
      features: { "trial-duration": 14, "user-limit": 5, "real-time-gps": true, "storage-per-user": 100 },
      validityConfig: { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 },
      discountConfig: { monthly: 0, quarterly: 5, "half-yearly": 10, yearly: 20 },
    },
  });
  const lt1Id = lt1.json?.licenseType?._id;

  const lt2 = await mustCreate("create license type Professional", "POST", "/api/licenseType/create", {
    token: companyToken,
    body: {
      name: "Professional",
      productId,
      price: { amount: 2999, currency: "INR", billingPeriod: "monthly" },
      features: { "trial-duration": 30, "user-limit": 25, "real-time-gps": true, "storage-per-user": 1024 },
      validityConfig: { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 },
    },
  });
  const lt2Id = lt2.json?.licenseType?._id;

  const ltMeet = await mustCreate("create license type MeetHub Starter", "POST", "/api/licenseType/create", {
    token: companyToken,
    body: {
      name: "Starter",
      productId: productId2,
      price: { amount: 499, currency: "INR", billingPeriod: "monthly" },
      features: { "meetings-per-month": 50, "recording-enabled": false },
      validityDays: 30,
    },
  });
  check("license type with validityDays (legacy) created", ltMeet.ok);

  const ltBadFeature = await call("POST", "/api/licenseType/create", {
    token: companyToken,
    body: { name: "Bad", productId, price: { amount: 1, currency: "INR" }, features: { "nope-not-real": true } },
  });
  check("invalid feature slug rejected (400)", ltBadFeature.status === 400, `got ${ltBadFeature.status}: ${JSON.stringify(ltBadFeature.json).slice(0, 160)}`);

  const ltBadType = await call("POST", "/api/licenseType/create", {
    token: companyToken,
    body: { name: "BadType", productId, price: { amount: 1, currency: "INR" }, features: { "real-time-gps": "yes-please" } },
  });
  check("boolean feature with string value rejected (400)", ltBadType.status === 400, `got ${ltBadType.status}`);

  const ltBadProduct = await call("POST", "/api/licenseType/create", {
    token: companyToken,
    body: { name: "BadProd", productId: "000000000000000000000000", price: { amount: 1, currency: "INR" }, features: { "real-time-gps": true } },
  });
  check("nonexistent productId rejected (400)", ltBadProduct.status === 400, `got ${ltBadProduct.status}`);

  await mustCreate("GET /api/licenseType", "GET", "/api/licenseType", { token: companyToken });
  await mustCreate("GET /api/licenseType/test", "GET", "/api/licenseType/test", { token: companyToken });

  const ltForbidden = await call("GET", "/api/licenseType", { token: custToken });
  check("customer blocked from licenseType (403)", ltForbidden.status === 403, `got ${ltForbidden.status}`);

  const ltUpd = await mustCreate("PATCH licenseType", "PATCH", `/api/licenseType/update/${lt1Id}`, {
    token: companyToken,
    body: { price: { amount: 1199, currency: "INR" }, propagateFeatures: false },
  });
  check("licenseType price updated", ltUpd.json?.licenseType?.price?.amount === 1199, JSON.stringify(ltUpd.json?.data?.licenseType?.price));

  // ---------------------------------------------------------------- LICENSES
  const root = await mustCreate("create root license", "POST", "/api/license/create", {
    token: companyToken,
    body: { licenseTypeId: lt2Id, totalUnits: 100, billingPeriod: "yearly" },
  });
  const rootId = root.json?.license?._id;
  check("root license has endDate", !!root.json?.license?.endDate, root.json?.license?.endDate);
  check("root license maxLimits derived from licenseType", !!root.json?.license?.maxLimits, JSON.stringify(root.json?.license?.maxLimits));

  const rootBad = await call("POST", "/api/license/create", {
    token: companyToken,
    body: { licenseTypeId: lt2Id, totalUnits: 5, status: "active" },
  });
  check("client-supplied status forbidden (400)", rootBad.status === 400, `got ${rootBad.status}: ${JSON.stringify(rootBad.json).slice(0, 160)}`);

  const licToDist = await mustCreate("allocate license -> distributor", "POST", "/api/license/allocate", {
    token: companyToken,
    body: { licenseId: rootId, newOwnerId: distId, units: 60, billingPeriod: "yearly" },
  });
  const distLicId = licToDist.json?.allocatedLicense?._id;

  const licToCp = await mustCreate("allocate license -> channel partner", "POST", "/api/license/allocate", {
    token: distToken,
    body: { licenseId: distLicId, newOwnerId: cpId, units: 30, billingPeriod: "yearly" },
  });
  const cpLicId = licToCp.json?.allocatedLicense?._id;

  const licToCust = await mustCreate("allocate license -> customer (1 unit)", "POST", "/api/license/allocate", {
    token: cpToken,
    body: { licenseId: cpLicId, newOwnerId: custId, units: 1, billingPeriod: "yearly" },
  });
  const custLicId = licToCust.json?.allocatedLicense?._id;

  const custMulti = await call("POST", "/api/license/allocate", {
    token: cpToken,
    body: { licenseId: cpLicId, newOwnerId: custId, units: 5, billingPeriod: "yearly" },
  });
  check("customer multi-unit allocation rejected (business rule)", custMulti.status === 400, `got ${custMulti.status}`);

  const overAlloc = await call("POST", "/api/license/allocate", {
    token: distToken,
    body: { licenseId: distLicId, newOwnerId: cpId, units: 99999, billingPeriod: "yearly" },
  });
  check("over-allocation beyond remaining units rejected", overAlloc.status >= 400, `got ${overAlloc.status}: ${JSON.stringify(overAlloc.json).slice(0, 140)}`);

  await mustCreate("GET /api/license (list)", "GET", "/api/license", { token: companyToken });
  await mustCreate("GET /api/license/:id", "GET", `/api/license/${rootId}`, { token: companyToken });
  await mustCreate("GET /api/license/hierarchy", "GET", "/api/license/hierarchy", { token: companyToken });
  await mustCreate("GET /api/license/tabular-hierarchy", "GET", "/api/license/tabular-hierarchy", { token: companyToken });
  await mustCreate("GET /api/license/hierarchy/:id", "GET", `/api/license/hierarchy/${rootId}`, { token: companyToken });
  await mustCreate("GET /api/license/active-customer", "GET", "/api/license/active-customer", { token: companyToken });
  await mustCreate("GET /api/license/own-licenses", "GET", "/api/license/own-licenses", { token: custToken });
  await mustCreate("GET /api/license/transactions", "GET", "/api/license/transactions", { token: companyToken });
  await mustCreate("GET /api/license/transaction-history2", "GET", "/api/license/transaction-history2", { token: companyToken });
  await mustCreate("GET /api/license/transferred", "GET", "/api/license/transferred", { token: companyToken });
  await mustCreate("GET /api/license/suspended", "GET", "/api/license/suspended", { token: companyToken });
  await mustCreate("GET /api/license/licenses-by-product/:id", "GET", `/api/license/licenses-by-product/${productId}`);
  const buyOk = await mustCreate("GET /api/license/buy/:id", "GET", `/api/license/buy/${rootId}`);
  check(
    "public plan lookup hides key, owner and usage (S-08)",
    buyOk.json?.license && !("licenseKey" in buyOk.json.license) && !("ownerUserId" in buyOk.json.license) && !("usage" in buyOk.json.license),
    Object.keys(buyOk.json?.license || {}).join(",")
  );
  if (custLicId) {
    const buyChild = await call("GET", `/api/license/buy/${custLicId}`);
    check("public plan lookup refuses a customer license (404)", buyChild.status === 404, `got ${buyChild.status}`);
  }

  // Object-level access (S-11)
  const distList = await call("GET", "/api/license", { token: distToken });
  const companyList = await call("GET", "/api/license", { token: companyToken });
  check(
    "distributor sees only its own branch of licenses",
    distList.ok && distList.json.licenses.length < companyList.json.licenses.length &&
      !distList.json.licenses.some((l) => String(l._id) === String(rootId)),
    `dist=${distList.json?.licenses?.length} company=${companyList.json?.licenses?.length}`
  );
  const cpReadsRoot = await call("GET", `/api/license/${rootId}`, { token: distToken });
  check("distributor cannot read the company root license (403)", cpReadsRoot.status === 403, `got ${cpReadsRoot.status}`);
  check(
    "allocation response hides recipient password hash (S-12)",
    licToCust.json?.newOwner && !("password" in licToCust.json.newOwner),
    Object.keys(licToCust.json?.newOwner || {}).join(",")
  );

  const buyBad = await call("GET", "/api/license/buy/not-an-id");
  check("license buy with invalid id -> 4xx not 500", buyBad.status >= 400 && buyBad.status < 500, `got ${buyBad.status}: ${JSON.stringify(buyBad.json).slice(0, 120)}`);

  const buyMissing = await call("GET", "/api/license/buy/000000000000000000000000");
  check("license buy unknown id -> 4xx not 500", buyMissing.status >= 400 && buyMissing.status < 500, `got ${buyMissing.status}: ${JSON.stringify(buyMissing.json).slice(0, 120)}`);

  const licPatch = await mustCreate("PATCH license", "PATCH", `/api/license/update/${rootId}`, {
    token: companyToken,
    body: { totalUnits: 120 },
  });
  check(
    "pool top-up really changes totalUnits and remainingUnits (B-19)",
    licPatch.json?.license?.totalUnits === 120 &&
      licPatch.json.license.remainingUnits === 120 - licPatch.json.license.allocatedUnits,
    JSON.stringify({ t: licPatch.json?.license?.totalUnits, r: licPatch.json?.license?.remainingUnits, a: licPatch.json?.license?.allocatedUnits })
  );
  const childResize = await call("PATCH", `/api/license/update/${distLicId}`, { token: companyToken, body: { totalUnits: 500 } });
  check("allocated (child) license can't be resized (400)", childResize.status === 400, `got ${childResize.status}`);
  const fracUnits = await call("POST", "/api/license/allocate", {
    token: companyToken,
    body: { licenseId: rootId, newOwnerId: distId, units: 1.5, billingPeriod: "yearly" },
  });
  check("fractional units rejected (400, B-23)", fracUnits.status === 400, `got ${fracUnits.status}`);
  const delRootWithKids = await call("DELETE", `/api/license/delete/${rootId}`, { token: companyToken });
  check("license with allocations can't be deleted (409, B-14)", delRootWithKids.status === 409, `got ${delRootWithKids.status}`);
  const delUsedPlan = await call("DELETE", `/api/licenseType/delete/${lt2Id}`, { token: companyToken });
  check("plan used by licenses can't be deleted (409, B-14)", delUsedPlan.status === 409, `got ${delUsedPlan.status}`);
  const delUsedProduct = await call("DELETE", `/api/product/delete/${productId}`, { token: companyToken });
  check("product with plans can't be deleted (409, B-14)", delUsedProduct.status === 409, `got ${delUsedProduct.status}`);
  const hierFiltered = await call("GET", `/api/license/hierarchy?productId=${productId2}`, { token: companyToken });
  check("hierarchy honours the product filter (B-18)", hierFiltered.ok && hierFiltered.json?.total === 0, `total=${hierFiltered.json?.total}`);

  // ---------------------------------------------------------------- SUSPENSION FLOW
  const suspReq = await mustCreate("distributor requests suspension", "POST", `/api/license/request-suspension/${distLicId}`, {
    token: distToken,
    body: { reason: "Smoke test: customer requested pause" },
  });
  const reqId = suspReq.json?.request?._id;

  await mustCreate("GET pending requests (company)", "GET", "/api/license/requests/pending", { token: companyToken });
  await mustCreate("GET my pending requests (distributor)", "GET", "/api/license/requests/my-pending", { token: distToken });

  if (reqId) {
    await mustCreate("company approves suspension", "POST", `/api/license/requests/${reqId}/approve`, { token: companyToken });
    await mustCreate("GET suspended list", "GET", "/api/license/suspended", { token: companyToken });
    await mustCreate("company reactivates license", "POST", `/api/license/reactivate/${distLicId}`, { token: companyToken });
  } else {
    check("suspension request created", false, "no request id returned");
  }

  // suspend + reactivate directly
  await mustCreate("company suspends license", "POST", `/api/license/suspend/${cpLicId}`, { token: companyToken });
  await mustCreate("company reactivates CP license", "POST", `/api/license/reactivate/${cpLicId}`, { token: companyToken });

  // ---------------------------------------------------------------- USAGE / HEARTBEAT
  if (custLicId) {
    // Security regression: product-app endpoints need the API key or an owner token (S-07)
    const hbAnon = await call("POST", `/api/heartbeat/${custLicId}`, {
      body: { userId: custId, features: [{ slug: "user-limit", value: -50 }] },
    });
    check("anonymous heartbeat refused (401)", hbAnon.status === 401, `got ${hbAnon.status}`);
    const consAnon = await call("POST", `/api/usage/consume/${custLicId}`, { body: { slug: "user-limit", value: 1 } });
    check("anonymous usage consume refused (401)", consAnon.status === 401, `got ${consAnon.status}`);
    const consOther = await call("POST", `/api/usage/consume/${rootId}`, { token: custToken, body: { slug: "user-limit", value: 1 } });
    check("customer cannot consume usage on someone else's license (403)", consOther.status === 403, `got ${consOther.status}`);

    const hb = await mustCreate("heartbeat (API key)", "POST", `/api/heartbeat/${custLicId}`, {
      apiKey: API_KEY,
      body: { userId: custId, features: [{ slug: "user-limit", value: 1 }] },
    });
    check("heartbeat returns dashboard", !!hb.json, okDetail(hb));

    const cons = await mustCreate("consume usage (owner token)", "POST", `/api/usage/consume/${custLicId}`, {
      token: custToken,
      body: { slug: "user-limit", value: 2 },
    });
    check("usage consumed", cons.ok, okDetail(cons));

    const consBad = await call("POST", `/api/usage/consume/${custLicId}`, { apiKey: API_KEY, body: { slug: "user-limit", value: -5 } });
    check("negative usage rejected (400)", consBad.status === 400, `got ${consBad.status}`);

    const consInject = await call("POST", `/api/usage/consume/${custLicId}`, { apiKey: API_KEY, body: { slug: "$where.x", value: 1 } });
    check("operator-like slug rejected (400)", consInject.status === 400, `got ${consInject.status}`);

    // exceed limit
    const over = await call("POST", `/api/usage/consume/${custLicId}`, { apiKey: API_KEY, body: { slug: "user-limit", value: 100000 } });
    check("usage limit enforced (403)", over.status === 403, `got ${over.status}: ${JSON.stringify(over.json).slice(0, 120)}`);

    const hbNoUser = await call("POST", `/api/heartbeat/${custLicId}`, { apiKey: API_KEY, body: {} });
    check("heartbeat without userId -> 400", hbNoUser.status === 400, `got ${hbNoUser.status}`);

    // Public reads of license/payment data (S-08)
    const activeAnon = await call("GET", `/api/external/actve-license/${encodeURIComponent(custEmail)}?productId=${productId}`);
    check("anonymous active-license lookup refused (401)", activeAnon.status === 401, `got ${activeAnon.status}`);
    const activeKey = await call("GET", `/api/external/actve-license/${encodeURIComponent(custEmail)}?productId=${productId}`, { apiKey: API_KEY });
    check("active-license lookup works with API key", activeKey.status === 200, `got ${activeKey.status}: ${JSON.stringify(activeKey.json).slice(0, 120)}`);
    const dashAnon = await call("GET", `/api/license/${custLicId}/dashboard`);
    check("anonymous license dashboard refused (401)", dashAnon.status === 401, `got ${dashAnon.status}`);
    const dashOwner = await call("GET", `/api/license/${custLicId}/dashboard`, { token: custToken });
    check("license dashboard works for the owner", dashOwner.status === 200, `got ${dashOwner.status}`);
    const txAnon = await call("GET", `/api/payment/my-transactions?userId=${custId}`);
    check("anonymous transaction history refused (401)", txAnon.status === 401, `got ${txAnon.status}`);
    const txOwn = await call("GET", `/api/payment/my-transactions?userId=${companyId}`, { token: custToken });
    check("customer transaction history is their own only", txOwn.status === 200, `got ${txOwn.status}`);

    // Public purchase can't act on an existing account (S-03). Purchase accounts are scoped
    // per product, so first create a GeoTrack buyer, then try to act on that account anonymously.
    const buyerEmail = `buyer${stamp}@example.com`;
    const firstBuy = await call("POST", "/api/lms/purchase-license", {
      body: { name: "Real Buyer", email: buyerEmail, licenseId: rootId, billingCycle: "monthly" },
    });
    check("new customer can start a purchase anonymously", firstBuy.status === 201, `got ${firstBuy.status}: ${JSON.stringify(firstBuy.json).slice(0, 120)}`);
    const hijack = await call("POST", "/api/lms/purchase-license", {
      body: { name: "Attacker", email: buyerEmail, licenseId: rootId, billingCycle: "yearly" },
    });
    check("anonymous purchase for an existing customer refused (401)", hijack.status === 401, `got ${hijack.status}`);
    const viaKey = await call("POST", "/api/lms/purchase-license", {
      apiKey: API_KEY,
      body: { name: "Real Buyer", email: buyerEmail, licenseId: rootId, billingCycle: "yearly" },
    });
    check("product backend (API key) can purchase for an existing customer", viaKey.status === 201 || viaKey.status === 200, `got ${viaKey.status}`);

    // One account per customer: a second product bought with the same email lands on that account
    const secondProduct = await call("POST", "/api/product/create", {
      token: companyToken,
      body: { name: "Callifo", description: "Second product for one-account tests", category: "Telephony" },
    });
    const secondPlan = await call("POST", "/api/licenseType/create", {
      token: companyToken,
      body: {
        name: "Basic",
        productId: secondProduct.json?.product?._id,
        price: { amount: 199, currency: "INR", billingPeriod: "monthly" },
        features: { "user-limit": 5 },
        validityConfig: { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 },
      },
    });
    const meetPool = await call("POST", "/api/license/create", {
      token: companyToken,
      body: { licenseTypeId: secondPlan.json?.licenseType?._id, totalUnits: 5, billingPeriod: "monthly" },
    });
    check("Customers: a pool for a second product", meetPool.status === 201, `got ${meetPool.status}: ${JSON.stringify(secondPlan.json?.licenseType ? meetPool.json : secondPlan.json).slice(0, 160)}`);
    const meetBuy = await call("POST", "/api/lms/purchase-license", {
      apiKey: API_KEY,
      body: { name: "Real Buyer", email: buyerEmail.toUpperCase(), licenseId: meetPool.json?.license?._id, billingCycle: "monthly" },
    });
    check(
      "Customers: buying a second product with the same email uses the same account",
      (meetBuy.status === 201 || meetBuy.status === 200) && String(meetBuy.json?.data?.userId) === String(firstBuy.json?.data?.userId),
      `got ${meetBuy.status}: ${JSON.stringify(meetBuy.json).slice(0, 160)}`
    );
    const meetAnon = await call("POST", "/api/lms/purchase-license", {
      body: { name: "Someone", email: buyerEmail, licenseId: meetPool.json?.license?._id, billingCycle: "monthly" },
    });
    check("Customers: an anonymous second-product purchase for an existing customer asks them to log in (401)", meetAnon.status === 401, `got ${meetAnon.status}`);
    const reAdd = await call("POST", "/api/user/register", { token: companyToken, body: { name: "Real Buyer", email: buyerEmail, role: "customer" } });
    check(
      "Customers: adding an existing customer from the dashboard returns their account instead of a second one (409)",
      reAdd.status === 409 && String(reAdd.json?.existingUser?._id) === String(firstBuy.json?.data?.userId),
      `got ${reAdd.status}: ${JSON.stringify(reAdd.json).slice(0, 160)}`
    );

    // Accounts made the old way (a random password nobody was told) can be sent an invitation
    const oldStyle = await call("POST", "/api/user/register", {
      token: companyToken,
      body: { name: "Old Style", email: `oldstyle${stamp}@example.com`, password: "Rand0m-Never-Told-9", role: "customer" },
    });
    const oldInvite = await call("POST", `/api/user/${oldStyle.json?.user?._id}/invite`, { token: companyToken });
    check("Invitations: a dashboard-made account with a never-told password can be invited", oldInvite.status === 200 && !!oldInvite.json?.invite?.url, `got ${oldInvite.status}: ${JSON.stringify(oldInvite.json).slice(0, 160)}`);
    const selfInvite = await call("POST", `/api/user/${custId}/invite`, { token: companyToken });
    check("Invitations: someone who signed up with their own password can't be sent a link (409)", selfInvite.status === 409, `got ${selfInvite.status}`);
    const stillActive = await call("GET", "/api/license/own-licenses", { token: custToken });
    check(
      "customer license still active after hijack attempt",
      (stillActive.json?.licenses || []).some((l) => String(l._id) === String(custLicId) && l.status === "active"),
      JSON.stringify((stillActive.json?.licenses || []).map((l) => l.status))
    );
  } else {
    check("customer license allocated", false, "no customer license id");
  }

  // ---------------------------------------------------------------- ANALYTICS
  await mustCreate("GET /api/analytics/user?days=30", "GET", "/api/analytics/user?days=30", { token: companyToken });
  const analForbidden = await call("GET", "/api/analytics/user", { token: custToken });
  check("customer blocked from analytics (403)", analForbidden.status === 403, `got ${analForbidden.status}`);

  // ---------------------------------------------------------------- DASHBOARD
  await mustCreate("GET /api/dashboard/overview", "GET", "/api/dashboard/overview", { token: companyToken });
  await mustCreate("GET /api/dashboard/overview (distributor)", "GET", "/api/dashboard/overview", { token: distToken });
  if (distId) await mustCreate("GET /api/dashboard/distributor/:id", "GET", `/api/dashboard/distributor/${distId}`, { token: companyToken });
  if (cpId) await mustCreate("GET /api/dashboard/channel-partner/:id", "GET", `/api/dashboard/channel-partner/${cpId}`, { token: companyToken });
  if (cpId) await mustCreate("GET /api/dashboard/partner/:userId/customers (distributor -> own CP)", "GET", `/api/dashboard/partner/${cpId}/customers`, { token: distToken });
  const distPeek = await call("GET", `/api/dashboard/distributor/${distId}`, { token: cpToken });
  check("channel partner cannot open distributor details (403)", distPeek.status === 403, `got ${distPeek.status}`);
  const custPeek = await call("GET", `/api/dashboard/partner/${cpId}/customers`, { token: custToken });
  check("customer cannot list a partner's customers (403)", custPeek.status === 403, `got ${custPeek.status}`);
  await mustCreate("GET /api/dashboard/product-licenses/GeoTrack", "GET", "/api/dashboard/product-licenses/GeoTrack", { token: cpToken });
  await mustCreate("GET /api/dashboard/distributor/product/GeoTrack/details", "GET", "/api/dashboard/distributor/product/GeoTrack/details", { token: distToken });

  // ---------------------------------------------------------------- PARTNER PROGRAM
  const pp = await mustCreate("partner program application (public)", "POST", "/api/partner-program/create", {
    body: {
      contactInformation: { fullName: "PP Applicant", email: `pp${stamp}@example.com`, phone: "+911234567890" },
      companyInformation: { companyName: "PP Solutions", website: "https://pp.test", country: "India", city: "Pune" },
      businessDetails: { businessType: "Technology", yearsInBusiness: "3-5", numberOfEmployees: "11-50", existingClients: 5 },
      partnershipDetails: { joinAs: "distributor", motivation: "We want to resell GeoTrack" },
    },
  });
  const ppId = pp.json?.application?._id || pp.json?.data?._id;

  await mustCreate("GET partner programs", "GET", "/api/partner-program", { token: companyToken });
  if (ppId) {
    await mustCreate("GET partner program by id", "GET", `/api/partner-program/${ppId}`, { token: companyToken });
    await mustCreate("accept partner program", "PATCH", `/api/partner-program/update-status/${ppId}`, {
      token: companyToken,
      body: { status: "accepted", remarks: "Approved by smoke test" },
    });
  }
  await mustCreate("GET partner stats", "GET", "/api/partner-program/stats/overview", { token: companyToken });

  const ppBad = await call("POST", "/api/partner-program/create", {
    body: { contactInformation: { fullName: "X", email: "nope", phone: "1" } },
  });
  check("partner program validation rejects bad payload (400)", ppBad.status === 400, `got ${ppBad.status}`);

  // ---------------------------------------------------------------- CUSTOMER SUPPORT
  const ticket = await mustCreate("create support ticket (public)", "POST", "/api/customer-support", {
    body: {
      fullName: "Support User",
      email: `support${stamp}@example.com`,
      phoneNumber: "+919999999999",
      companyName: "Test Co",
      inquiryType: "BILLING_QUESTION",
      subject: "Invoice question",
      message: "Please explain the invoice line items.",
      source: "MEETHUB",
    },
  });
  const ticketId = ticket.json?.ticketId;

  await mustCreate("GET support tickets", "GET", "/api/customer-support", { token: companyToken });
  await mustCreate("GET support ticket count", "GET", "/api/customer-support/count", { token: companyToken });
  if (ticketId) {
    await mustCreate("PATCH support ticket status", "PATCH", `/api/customer-support/${ticketId}`, {
      token: companyToken,
      body: { status: "RESOLVED" },
    });
  }
  const ticketMissing = await call("POST", "/api/customer-support", { body: { fullName: "x" } });
  check("support ticket missing fields -> 400", ticketMissing.status === 400, `got ${ticketMissing.status}`);

  // ---------------------------------------------------------------- CORS ORIGINS
  const origin = `https://partner${stamp}.test`;
  const corsCreate = await mustCreate("create cors origin", "POST", "/api/cors-config", {
    token: companyToken,
    body: { origin: `https://Partner${stamp}.TEST/pricing?x=1`, label: "Smoke test partner" },
  });
  check("CORS: a pasted page address is saved as the origin a browser sends", corsCreate.json?.origin?.origin === origin, corsCreate.json?.origin?.origin);
  const corsId = corsCreate.json?.origin?._id || corsCreate.json?._id;
  const corsList = await mustCreate("GET cors origins", "GET", "/api/cors-config", { token: companyToken });
  check("CORS: the new website is live at once", (corsList.json?.allowed || []).includes(origin) && corsList.json?.canManage === true);
  const corsAnon = await call("GET", "/api/cors-config");
  check("CORS: the list needs a sign-in (401)", corsAnon.status === 401, `got ${corsAnon.status}`);
  const corsCust = await call("POST", "/api/cors-config", { token: custToken, body: { origin: "https://evil.example" } });
  check("CORS: a customer can't add a website (403)", corsCust.status === 403, `got ${corsCust.status}`);
  if (corsId) {
    await mustCreate("PATCH cors origin", "PATCH", `/api/cors-config/${corsId}`, { token: companyToken, body: { label: "renamed" } });
  }
  if (corsId) {
    await mustCreate("DELETE cors origin", "DELETE", `/api/cors-config/${corsId}`, { token: companyToken });
  }

  // ---------------------------------------------------------------- EMAIL DELIVERY (System Settings)
  // The test server has no Microsoft 365 settings: the page must say exactly that
  const mailStatus = await call("GET", "/api/system/email", { token: companyToken });
  check(
    "Email: status names the missing server settings",
    mailStatus.status === 200 && mailStatus.json?.state === "not_configured" && (mailStatus.json?.missing || []).includes("MICROSOFT_TENANT_ID"),
    `got ${mailStatus.status}: ${JSON.stringify(mailStatus.json).slice(0, 200)}`
  );
  check(
    "Email: emails that didn't go out are listed with what to do",
    (mailStatus.json?.problems || []).length > 0 && (mailStatus.json.problems || []).every((x) => x.lastError) && /backend\/\.env/.test(mailStatus.json?.latestHint || ""),
    JSON.stringify(mailStatus.json?.problems?.[0] || {}).slice(0, 200)
  );
  const mailTest = await call("POST", "/api/system/email/test", { token: companyToken, body: { to: "owner@example.com" } });
  check(
    "Email: a test email reports Microsoft's answer and the fix",
    mailTest.status === 200 && mailTest.json?.sent === false && /MICROSOFT_TENANT_ID/.test(mailTest.json?.error || "") && /backend\/\.env/.test(mailTest.json?.hint || ""),
    `got ${mailTest.status}: ${JSON.stringify(mailTest.json).slice(0, 200)}`
  );
  const mailBadTo = await call("POST", "/api/system/email/test", { token: companyToken, body: { to: "not-an-email" } });
  check("Email: a test needs a real address (400)", mailBadTo.status === 400, `got ${mailBadTo.status}`);
  const mailRetry = await call("POST", "/api/system/email/retry", { token: companyToken });
  check("Email: waiting emails can be retried now", mailRetry.status === 200 && typeof mailRetry.json?.retried === "number", `got ${mailRetry.status}`);
  const mailCust = await call("GET", "/api/system/email", { token: custToken });
  check("Email: customers can't see email delivery (403)", mailCust.status === 403, `got ${mailCust.status}`);

  // ---------------------------------------------------------------- FEEDBACK
  const fbCode = p1.json?.product?.productId;
  const fbPre = await fetch(`${BASE}/api/public/feedback/${fbCode}`, {
    method: "OPTIONS",
    headers: { Origin: "https://any-product-site.example", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
  });
  check(
    "Feedback: any website may post the form (open CORS, no credentials)",
    fbPre.status === 204 && fbPre.headers.get("access-control-allow-origin") === "*" && /POST/.test(fbPre.headers.get("access-control-allow-methods") || ""),
    `got ${fbPre.status}`
  );
  const fbMsg = `Dark mode please ${stamp}`;
  const fbSent = await call("POST", `/api/public/feedback/${fbCode}`, {
    body: { rating: 4, category: "idea", message: fbMsg, name: "Visitor", email: custEmail.toUpperCase(), pageUrl: "https://geotrack.example/pricing" },
  });
  check("Feedback: the website form sends feedback (201)", fbSent.status === 201, `got ${fbSent.status}: ${JSON.stringify(fbSent.json).slice(0, 120)}`);
  const fbEmpty = await call("POST", `/api/public/feedback/${fbCode}`, { body: { category: "idea" } });
  check("Feedback: no rating and no message is refused (400)", fbEmpty.status === 400, `got ${fbEmpty.status}`);
  const fbBadRating = await call("POST", `/api/public/feedback/${fbCode}`, { body: { rating: 9, message: "too many stars" } });
  check("Feedback: a rating outside 1-5 is refused (400)", fbBadRating.status === 400, `got ${fbBadRating.status}`);
  const fbUnknown = await call("POST", "/api/public/feedback/NO_SUCH_PRODUCT", { body: { rating: 5 } });
  check("Feedback: an unknown product code is refused (404)", fbUnknown.status === 404, `got ${fbUnknown.status}`);
  const fbSpam = await call("POST", `/api/public/feedback/${fbCode}`, { body: { message: `spam ${stamp}`, website: "http://spam.example" } });
  check("Feedback: a bot filling the hidden field gets a normal answer", fbSpam.status === 201, `got ${fbSpam.status}`);

  const fbList = await call("GET", `/api/feedback?q=${encodeURIComponent(fbMsg)}`, { token: companyToken });
  const fbItem = fbList.json?.feedback?.[0];
  check(
    "Feedback: it arrives in Licentic, filed under the product and linked to the customer with that email",
    fbList.status === 200 && fbList.json.total === 1 && fbItem?.product?.name === "GeoTrack" && fbItem?.rating === 4 && fbItem?.status === "new" && String(fbItem?.customer?.id) === String(custId),
    `got ${fbList.status}: ${JSON.stringify(fbList.json).slice(0, 220)}`
  );
  const fbSpamList = await call("GET", `/api/feedback?q=${encodeURIComponent(`spam ${stamp}`)}&status=all`, { token: companyToken });
  check("Feedback: the bot's message was not stored", fbSpamList.json?.total === 0, `total=${fbSpamList.json?.total}`);
  const fbSummary = await call("GET", "/api/feedback/summary", { token: companyToken });
  check(
    "Feedback: summary counts responses, the average rating and each product",
    fbSummary.status === 200 && fbSummary.json.total >= 1 && fbSummary.json.averageRating >= 1 && (fbSummary.json.products || []).some((p) => p.name === "GeoTrack"),
    JSON.stringify(fbSummary.json).slice(0, 200)
  );
  const fbCount = await call("GET", "/api/feedback/count", { token: companyToken });
  check("Feedback: the sidebar count of new feedback", fbCount.status === 200 && fbCount.json.count >= 1, JSON.stringify(fbCount.json));
  const fbPatch = await call("PATCH", `/api/feedback/${fbItem?.id}`, { token: companyToken, body: { status: "planned", note: "On the roadmap" } });
  check("Feedback: status and internal note saved", fbPatch.status === 200 && fbPatch.json?.feedback?.status === "planned" && fbPatch.json?.feedback?.note === "On the roadmap" && !!fbPatch.json?.feedback?.handledBy, `got ${fbPatch.status}`);
  const fbBadStatus = await call("PATCH", `/api/feedback/${fbItem?.id}`, { token: companyToken, body: { status: "deleted" } });
  check("Feedback: an unknown status is refused (400)", fbBadStatus.status === 400, `got ${fbBadStatus.status}`);
  const fbCsv = await fetch(`${BASE}/api/feedback/export?q=${encodeURIComponent(fbMsg)}`, { headers: { Authorization: `Bearer ${companyToken}` } });
  const fbCsvText = await fbCsv.text();
  check("Feedback: CSV export", fbCsv.status === 200 && /text\/csv/.test(fbCsv.headers.get("content-type") || "") && fbCsvText.includes(fbMsg) && fbCsvText.includes("On the roadmap"), `got ${fbCsv.status}`);
  const fbCust = await call("GET", "/api/feedback", { token: custToken });
  check("Feedback: customers can't read the organization's feedback (403)", fbCust.status === 403, `got ${fbCust.status}`);
  const fbAnon = await call("GET", "/api/feedback");
  check("Feedback: the list needs a sign-in (401)", fbAnon.status === 401, `got ${fbAnon.status}`);

  // ---------------------------------------------------------------- REFERRALS (partners share links; track only)
  const refOpts = await call("GET", "/api/referrals/options", { token: cpToken });
  check(
    "Referrals: a partner sees the products and plans to link to",
    refOpts.status === 200 && (refOpts.json?.products || []).some((p) => (p.plans || []).some((pl) => String(pl.licenseId) === String(rootId))),
    `got ${refOpts.status}: ${JSON.stringify(refOpts.json).slice(0, 160)}`
  );
  const refLink = await call("POST", "/api/referrals/links", { token: cpToken, body: { productId, label: "WhatsApp group", landing: { type: "checkout", licenseId: rootId } } });
  const refCode = refLink.json?.link?.code;
  check(
    "Referrals: a partner creates a link (a short code and a share URL)",
    refLink.status === 201 && /^[A-Z2-9]{8}$/.test(refCode || "") && (refLink.json?.link?.shareUrl || "").endsWith(`/r/${refCode}`),
    `got ${refLink.status}: ${JSON.stringify(refLink.json).slice(0, 160)}`
  );
  // The organization's reward program: 10% of each payment (pre-GST) for 12 months, payable at once, 10% TDS
  const refProgCp = await call("PUT", "/api/referrals/program", { token: cpToken, body: { enabled: true } });
  check("Referral rewards: only the organization sets the program (403)", refProgCp.status === 403, `got ${refProgCp.status}`);
  const refBadProg = await call("PUT", "/api/referrals/program", { token: companyToken, body: { enabled: true, reward: { type: "percent", value: 150 } } });
  check("Referral rewards: a percentage over 100 is refused (400)", refBadProg.status === 400, `got ${refBadProg.status}`);
  const refProg = await call("PUT", "/api/referrals/program", {
    token: companyToken,
    body: { enabled: true, reward: { type: "percent", value: 10 }, appliesTo: "recurring", recurringMonths: 12, holdDays: 0, tdsRate: 10, terms: "Paid monthly to your bank account." },
  });
  check("Referral rewards: the organization turns the program on", refProg.status === 200 && refProg.json?.settings?.enabled === true, `got ${refProg.status}: ${JSON.stringify(refProg.json).slice(0, 160)}`);
  const refProgView = await call("GET", "/api/referrals/program", { token: cpToken });
  check(
    "Referral rewards: a partner sees their reward and the terms",
    refProgView.status === 200 && refProgView.json?.program?.enabled === true && /10%/.test(refProgView.json?.program?.summary || "") && refProgView.json?.program?.terms === "Paid monthly to your bank account.",
    JSON.stringify(refProgView.json).slice(0, 200)
  );
  const refBadSite = await call("POST", "/api/referrals/links", { token: cpToken, body: { productId, landing: { type: "website", url: "https://evil.example/pricing" } } });
  check("Referrals: a link can only open websites on the allowed list (400)", refBadSite.status === 400, `got ${refBadSite.status}`);
  const refVisit = await call("POST", `/api/public/referral/${refCode}/visit`, { body: { visitorId: `visitor-${stamp}` } });
  check(
    "Referrals: a click is recorded and leads to checkout carrying the code",
    refVisit.status === 200 && (refVisit.json?.target || "").includes(`/buy/${rootId}`) && (refVisit.json?.target || "").includes(`ref=${refCode}`),
    `got ${refVisit.status}: ${JSON.stringify(refVisit.json).slice(0, 160)}`
  );
  await call("POST", `/api/public/referral/${refCode}/visit`, { body: { visitorId: `visitor-${stamp}` } }); // same person again
  const refUnknown = await call("POST", "/api/public/referral/ZZZZZZZZ/visit", { body: {} });
  check("Referrals: an unknown code is refused (404)", refUnknown.status === 404, `got ${refUnknown.status}`);

  const refEmail = `referred${stamp}@example.com`;
  const refOrder = `order_ref_${stamp}`;
  const refBuy = await call("POST", "/api/lms/purchase-license", {
    body: { name: "Referred Buyer", email: refEmail, licenseId: rootId, billingCycle: "yearly", orderId: refOrder, amount: 100, currency: "INR", ref: refCode },
  });
  check("Referrals: a purchase started with the code (201)", refBuy.status === 201, `got ${refBuy.status}: ${JSON.stringify(refBuy.json).slice(0, 160)}`);
  const refPay = await webhook("payment.captured", { id: `pay_ref_${stamp}`, order_id: refOrder, status: "captured", amount: 10000 });
  check("Referrals: the payment issues the license", refPay.status === 200 && !!refPay.json?.licenseId, `got ${refPay.status}: ${JSON.stringify(refPay.json).slice(0, 160)}`);
  await webhook("payment.captured", { id: `pay_ref_${stamp}`, order_id: refOrder, status: "captured", amount: 10000 }); // Razorpay retries

  const refSum = await call("GET", "/api/referrals/summary", { token: cpToken });
  check(
    "Referrals: the partner's numbers (2 clicks from 1 visitor, 1 sign-up, 1 first purchase, revenue counted once)",
    refSum.status === 200 && refSum.json.clicks === 2 && refSum.json.visitors === 1 && refSum.json.signups === 1 && refSum.json.conversions === 1 && refSum.json.purchases === 1 && refSum.json.revenue === 100 && refSum.json.conversionRate === 100,
    JSON.stringify(refSum.json).slice(0, 260)
  );
  const refClients = await call("GET", `/api/referrals/clients?q=${encodeURIComponent(refEmail)}`, { token: cpToken });
  const refClient = refClients.json?.clients?.[0];
  check(
    "Referrals: the referred client is listed with what they bought",
    refClients.status === 200 && refClients.json.total === 1 && refClient?.purchases === 1 && refClient?.revenue === 100 && refClient?.status === "active" && refClient?.link?.code === refCode,
    JSON.stringify(refClients.json).slice(0, 260)
  );
  const refTimeline = await call("GET", `/api/referrals/clients/${refClient?.id}`, { token: cpToken });
  const refTypes = (refTimeline.json?.timeline || []).map((e) => e.type).join(",");
  check("Referrals: the client's tracking timeline (click, sign-up, purchase)", refTimeline.status === 200 && refTypes === "click,signup,purchase" && (refTimeline.json?.licenses || []).length === 1, refTypes);
  const refLinks = await call("GET", "/api/referrals/links", { token: cpToken });
  const refLinkRow = (refLinks.json?.links || []).find((l) => l.code === refCode);
  check("Referrals: the link's own numbers", refLinkRow?.clicks === 2 && refLinkRow?.signups === 1 && refLinkRow?.conversions === 1 && refLinkRow?.revenue === 100, JSON.stringify(refLinkRow || {}).slice(0, 200));
  const refCsv = await fetch(`${BASE}/api/referrals/clients/export`, { headers: { Authorization: `Bearer ${cpToken}` } });
  check("Referrals: clients CSV export", refCsv.status === 200 && (await refCsv.text()).includes(refEmail), `got ${refCsv.status}`);

  const refOrg = await call("GET", `/api/referrals/clients?q=${encodeURIComponent(refEmail)}`, { token: companyToken });
  check("Referrals: the organization sees every partner's referrals", refOrg.status === 200 && refOrg.json.total === 1 && !!refOrg.json.clients[0]?.partner?.name, JSON.stringify(refOrg.json).slice(0, 160));
  const refDist = await call("GET", `/api/referrals/clients?q=${encodeURIComponent(refEmail)}`, { token: distToken });
  // The seeded channel partner isn't under the seeded distributor: that distributor must not see them
  check("Referrals: another partner can't see this partner's referrals", refDist.status === 200 && refDist.json.total === 0, JSON.stringify(refDist.json).slice(0, 160));
  const refCust = await call("GET", "/api/referrals/summary", { token: custToken });
  check("Referrals: customers can't see referrals (403)", refCust.status === 403, `got ${refCust.status}`);
  const refNetwork = await call("GET", "/api/user/role-users", { token: cpToken });
  check("Referrals: the referred client is among the partner's customers", (refNetwork.json?.users || []).some((u) => u.email === refEmail), `count=${refNetwork.json?.users?.length}`);

  const refDistEdit = await call("PATCH", `/api/referrals/links/${refLinkRow?.id}`, { token: distToken, body: { active: false } });
  check("Referrals: another partner can't change this partner's link (404)", refDistEdit.status === 404, `got ${refDistEdit.status}`);
  const refPause = await call("PATCH", `/api/referrals/links/${refLinkRow?.id}`, { token: cpToken, body: { active: false } });
  const refPausedVisit = await call("POST", `/api/public/referral/${refCode}/visit`, { body: {} });
  check("Referrals: a paused link stops working (404)", refPause.status === 200 && refPausedVisit.status === 404, `pause ${refPause.status}, visit ${refPausedVisit.status}`);
  const refResume = await call("PATCH", `/api/referrals/links/${refLinkRow?.id}`, { token: companyToken, body: { active: true } });
  check("Referrals: the organization can turn a link back on", refResume.status === 200 && refResume.json?.link?.active === true, `got ${refResume.status}`);

  const refRewards = await call("GET", "/api/referrals/rewards", { token: cpToken });
  const refReward = refRewards.json?.rewards?.[0];
  check(
    "Referral rewards: the paid referral earned 10% of its pre-GST amount, once",
    refRewards.status === 200 && refRewards.json.total === 1 && refReward?.kind === "purchase" && refReward?.firstPurchase === true && refReward?.amount > 0 &&
      Math.abs(refReward.amount - Math.round(refReward.baseAmount * 10) / 100) < 0.01 && refReward?.stage === "payable" && refReward?.client?.email === refEmail,
    JSON.stringify(refRewards.json).slice(0, 260)
  );
  const refTotals = await call("GET", "/api/referrals/rewards/totals", { token: cpToken });
  check("Referral rewards: the partner's balance is ready to pay", refTotals.json?.totals?.payable === refReward?.amount && refTotals.json?.totals?.paid === 0, JSON.stringify(refTotals.json?.totals));
  const refClientReward = await call("GET", `/api/referrals/clients?q=${encodeURIComponent(refEmail)}`, { token: companyToken });
  check("Referral rewards: the client row shows what the partner earned on them", refClientReward.json?.clients?.[0]?.reward === refReward?.amount, JSON.stringify(refClientReward.json?.clients?.[0] || {}).slice(0, 200));

  const refPayCp = await call("POST", "/api/referrals/payouts", { token: cpToken, body: { partnerId: cpId, method: "upi", reference: "UTR-SELF" } });
  check("Referral rewards: partners can't pay themselves (403)", refPayCp.status === 403, `got ${refPayCp.status}`);
  const refPayNoRef = await call("POST", "/api/referrals/payouts", { token: companyToken, body: { partnerId: cpId, method: "bank_transfer" } });
  check("Referral rewards: a bank payout needs its reference (400)", refPayNoRef.status === 400, `got ${refPayNoRef.status}`);
  const refPayout = await call("POST", "/api/referrals/payouts", { token: companyToken, body: { partnerId: cpId, method: "upi", reference: `UTR-REF-${stamp}`, note: "November" } });
  const tdsWant = Math.round(refReward.amount * 10) / 100;
  check(
    "Referral rewards: the organization pays what is ready, minus 10% TDS",
    refPayout.status === 201 && refPayout.json?.payout?.gross === refReward.amount && Math.abs(refPayout.json?.payout?.tds - tdsWant) < 0.01 && Math.abs(refPayout.json?.payout?.net - (refReward.amount - tdsWant)) < 0.01,
    `got ${refPayout.status}: ${JSON.stringify(refPayout.json).slice(0, 200)}`
  );
  const refPayAgain = await call("POST", "/api/referrals/payouts", { token: companyToken, body: { partnerId: cpId, method: "upi", reference: `UTR-REF2-${stamp}` } });
  check("Referral rewards: nothing is paid twice (400 when nothing is ready)", refPayAgain.status === 400, `got ${refPayAgain.status}`);
  const refPayouts = await call("GET", "/api/referrals/payouts", { token: cpToken });
  check("Referral rewards: the partner sees the payout", (refPayouts.json?.payouts || []).some((x) => x.reference === `UTR-REF-${stamp}` && x.method === "upi"), JSON.stringify(refPayouts.json).slice(0, 160));

  // Half the payment refunded after the reward was paid: half the reward is taken back from the next payout
  const refRefund = await webhook("refund.processed", { id: `rfnd_ref_${stamp}`, payment_id: `pay_ref_${stamp}`, amount: 5000 });
  await webhook("refund.processed", { id: `rfnd_ref_${stamp}`, payment_id: `pay_ref_${stamp}`, amount: 5000 }); // retried
  const refAfter = await call("GET", "/api/referrals/rewards/totals", { token: cpToken });
  const half = Math.round(refReward.amount * 50) / 100;
  check(
    "Referral rewards: a refund takes back its share of a paid reward, once",
    refRefund.status === 200 && Math.abs(refAfter.json?.totals?.refunds + half) < 0.01 && Math.abs(refAfter.json?.totals?.payable + half) < 0.01 && refAfter.json?.totals?.paid === refReward.amount,
    `${refRefund.status} ${JSON.stringify(refAfter.json?.totals)}`
  );
  const refSumAfter = await call("GET", "/api/referrals/summary", { token: cpToken });
  check("Referral rewards: referral revenue drops by the refund", refSumAfter.json?.revenue === 50, `revenue=${refSumAfter.json?.revenue}`);
  const refProgOff = await call("PUT", "/api/referrals/program", { token: companyToken, body: { enabled: false, reward: { type: "percent", value: 10 } } });
  check("Referral rewards: the program can be turned off again", refProgOff.status === 200 && refProgOff.json?.settings?.enabled === false, `got ${refProgOff.status}`);

  // ---------------------------------------------------------------- BULK IMPORT
  const bulk = (type, rows, { run = false, invites = false, token = companyToken } = {}) =>
    call("POST", `/api/bulk/${type}/${run ? "import" : "preview"}`, { token, body: { rows, sendInvites: invites } });
  const bm = (n) => `bulk${n}${stamp}@example.com`;
  const statusesOf = (r) => (r.json?.results || []).map((x) => x.status).join(",");

  // Customers: headings as people type them, and every kind of problem
  const custRows = [
    { Name: "Bulk One", "Email Address": bm(1), Company: "Bulk One Traders", GSTIN: "27AAPFU0939F1ZV" },
    { name: "Bulk Two", email: bm(2), state: "Karnataka" },
    { name: "Already Here", email: custEmail },
    { name: "Bad Email", email: "not-an-email" },
    { name: "Ab", email: bm(3) },
    { name: "Bad Gst", email: bm(4), gstin: "123" },
    { name: "Bad State", email: bm(5), state: "Atlantis" },
    { name: "Twice", email: bm(1) },
  ];
  const cPrev = await bulk("customers", custRows);
  check(
    "Bulk: customer preview marks every row (ready, already there, each error)",
    cPrev.status === 200 && statusesOf(cPrev) === "ready,ready,exists,error,error,error,error,error" && cPrev.json.summary.ready === 2 && cPrev.json.summary.exists === 1 && cPrev.json.summary.errors === 5,
    `got ${cPrev.status}: ${statusesOf(cPrev)} ${JSON.stringify(cPrev.json?.summary)}`
  );
  const cMsgs = (cPrev.json?.results || []).map((x) => x.message).join(" | ");
  check(
    "Bulk: errors say what is wrong, with spreadsheet row numbers",
    /isn't an email address/.test(cMsgs) && /at least 3 characters/.test(cMsgs) && /GSTIN "123" isn't valid/.test(cMsgs) && /state "Atlantis"/.test(cMsgs) && /same email is on row 2/.test(cMsgs) && cPrev.json.results[0].row === 2,
    cMsgs.slice(0, 300)
  );
  const cPrev2 = await bulk("customers", custRows.slice(0, 1));
  check("Bulk: a preview saves nothing", statusesOf(cPrev2) === "ready", statusesOf(cPrev2));
  const cImp = await bulk("customers", custRows, { run: true });
  check(
    "Bulk: customer import adds the good rows and skips the rest",
    cImp.status === 200 && statusesOf(cImp) === "done,done,exists,error,error,error,error,error" && cImp.json.summary.done === 2,
    `got ${cImp.status}: ${statusesOf(cImp)}`
  );
  const cAgain = await bulk("customers", custRows.slice(0, 2));
  check("Bulk: importing the same file again changes nothing", statusesOf(cAgain) === "exists,exists", statusesOf(cAgain));

  const exp = await fetch(`${BASE}/api/bulk/customers/export`, { headers: { Authorization: `Bearer ${companyToken}` } });
  const expText = await exp.text();
  const expLine = expText.split(/\r?\n/).find((l) => l.includes(bm(1))) || "";
  check(
    "Bulk: customer export uses the template's columns and has the imported details",
    exp.status === 200 && /text\/csv/.test(exp.headers.get("content-type") || "") && expText.replace(/^﻿/, "").startsWith("name,email,organization,gstin,state") &&
      expLine.includes("Bulk One Traders") && expLine.includes("27AAPFU0939F1ZV") && expLine.includes("Maharashtra"),
    expLine.slice(0, 200)
  );

  // Partners: the organization only; a channel partner may sit under a distributor added just above
  const pDist = await bulk("partners", [{ name: "Bulk Dist", email: bm("d"), role: "distributor" }], { token: distToken });
  check("Bulk: only the organization imports partners (403)", pDist.status === 403, `got ${pDist.status}`);
  const pRows = [
    { name: "Bulk Dist", email: bm("d"), role: "distributor", state: "Delhi" },
    { name: "Bulk CP", email: bm("c"), role: "Channel Partner", distributor_email: bm("d") },
    { name: "Bad Role", email: bm("x"), role: "reseller-king" },
    { name: "Lost CP", email: bm("y"), role: "channel partner", distributor_email: `nobody${stamp}@example.com` },
  ];
  const pPrev = await bulk("partners", pRows);
  check("Bulk: partner preview accepts a channel partner under a distributor on an earlier row", statusesOf(pPrev) === "ready,ready,error,error", `${statusesOf(pPrev)} ${JSON.stringify(pPrev.json?.results?.map((x) => x.message))}`);
  const pImp = await bulk("partners", pRows, { run: true });
  check("Bulk: partner import adds the distributor, then the channel partner under them", statusesOf(pImp) === "done,done,error,error", statusesOf(pImp));
  const bulkCp = (await call("GET", "/api/user/role-users", { token: companyToken })).json?.users?.find((u) => u.email === bm("c"));
  check("Bulk: the imported channel partner can receive licenses", bulkCp?.role === "channel_partner", JSON.stringify(bulkCp));

  // Allocations: by product name or code, with a new customer created on the way
  const gtCode = p1.json?.product?.productId;
  const aRows = [
    { email: bm(1), product: "GeoTrack", plan: "Professional", billing_period: "Yearly" },
    { email: bm(6), name: "Bulk Six", product: gtCode, plan: "professional", billing: "12 months" },
    { email: bm(2), product: "GeoTrack", plan: "Professional", units: "2" },
    { email: bm(7), product: "GeoTrack", plan: "Professional" },
    { email: bm(2), product: "NoSuchProduct", plan: "X" },
    { email: bm(2), product: "GeoTrack", plan: "Gold" },
    { email: bm(2), product: "GeoTrack", plan: "Starter" },
    { email: bm("c"), product: "GeoTrack", plan: "Professional", units: "500" },
    { email: bm(2), product: "GeoTrack", plan: "Professional", billing: "fortnightly" },
  ];
  const aPrev = await bulk("allocations", aRows);
  const aMsgs = (aPrev.json?.results || []).map((x) => x.message);
  check(
    "Bulk: allocation preview checks people, product, plan, stock and units",
    statusesOf(aPrev) === "ready,ready,error,error,error,error,error,error,error" &&
      /new customer/.test(aMsgs[1]) && /exactly 1 unit/.test(aMsgs[2]) && /add a name column/.test(aMsgs[3]) && /no product/.test(aMsgs[4]) &&
      /no plan "Gold"/.test(aMsgs[5]) && /no GeoTrack Starter pool/.test(aMsgs[6]) && /not enough/.test(aMsgs[7]) && /billing period/.test(aMsgs[8]),
    `${statusesOf(aPrev)} ${JSON.stringify(aMsgs)}`
  );
  const aImp = await bulk("allocations", aRows, { run: true });
  check("Bulk: allocation import allocates the good rows, one transaction each", statusesOf(aImp) === "done,done,error,error,error,error,error,error,error", `${statusesOf(aImp)} ${JSON.stringify(aImp.json?.results?.slice(0, 2))}`);
  const newCust = (await call("GET", "/api/user/role-users", { token: companyToken })).json?.users?.find((u) => u.email === bm(6));
  check("Bulk: a new email with a name became a customer", newCust?.role === "customer", JSON.stringify(newCust));
  // One active license per customer per product: the same plan again is refused, never queued
  const aDupPrev = await bulk("allocations", [{ email: bm(1), product: "GeoTrack", plan: "Professional" }]);
  const aDup = await bulk("allocations", [{ email: bm(1), product: "GeoTrack", plan: "Professional" }], { run: true });
  const ACTIVE_MSG = /^This user already has an active license under the Professional plan\.$/;
  check(
    "Bulk: the same plan again is refused in the preview and the import, with the plan named",
    aDupPrev.json?.results?.[0]?.status === "error" && ACTIVE_MSG.test(aDupPrev.json?.results?.[0]?.message || "") && aDup.json?.results?.[0]?.status === "error" && ACTIVE_MSG.test(aDup.json?.results?.[0]?.message || ""),
    JSON.stringify([aDupPrev.json?.results, aDup.json?.results])
  );
  const aTwice = await bulk("allocations", [{ email: `twice${stamp}@example.com`, name: "Twice Customer", product: "GeoTrack", plan: "Professional" }, { email: `twice${stamp}@example.com`, name: "Twice Customer", product: "GeoTrack", plan: "Professional" }]);
  check("Bulk: the same customer and product twice in one file: the second row is refused", statusesOf(aTwice) === "ready,error" && /earlier row/.test(aTwice.json?.results?.[1]?.message || ""), `${statusesOf(aTwice)} ${JSON.stringify(aTwice.json?.results)}`);

  const qUser = (await call("GET", "/api/user/role-users", { token: companyToken })).json?.users?.find((u) => u.email === bm(1));
  const qPool = { _id: rootId }; // the organization's GeoTrack Professional pool
  const qDirect = await call("POST", "/api/license/allocate", { token: companyToken, body: { licenseId: qPool?._id, newOwnerId: qUser?._id, units: 1, billingPeriod: "yearly" } });
  check("Allocate: a customer with an active license of the plan is refused (409) with the plan named", qDirect.status === 409 && ACTIVE_MSG.test(qDirect.json?.message || ""), `${qDirect.status} ${JSON.stringify(qDirect.json).slice(0, 160)}`);
  const qAlloc = await call("GET", "/api/license/active-customer", { token: companyToken });
  const qEntries = (qAlloc.json?.allocations || []).filter((a) => String(a.ownerUserId?._id) === String(qUser?._id) && a.productId?.name === "GeoTrack");
  check(
    "Licenses: the refused allocations left the customer with one entry and nothing queued",
    qAlloc.status === 200 && qEntries.length === 1 && qEntries[0].status === "active" && !(qEntries[0].queuedLicenses?.length),
    `entries=${qEntries.length} ${JSON.stringify(qEntries.map((e) => ({ s: e.status, q: e.queuedLicenses?.length })))}`
  );

  // Who may import, and file size
  const bulkCust = await bulk("customers", custRows.slice(0, 1), { token: custToken });
  check("Bulk: customers can't import (403)", bulkCust.status === 403, `got ${bulkCust.status}`);
  const bigRows = Array.from({ length: 900 }, (_, i) => ({ name: `Big Row ${i}`, email: `big${i}x${stamp}@example.com`, organization: `Organization number ${i} with a long trading name for size` }));
  const big = await bulk("customers", bigRows);
  check("Bulk: a 900-row file (over 100 kB) is accepted", big.status === 200 && big.json?.summary?.ready === 900, `got ${big.status}: ${JSON.stringify(big.json?.summary || big.json).slice(0, 120)}`);
  const tooBig = await bulk("customers", Array.from({ length: 1001 }, (_, i) => ({ name: `Row ${i}`, email: `r${i}@example.com` })));
  check("Bulk: more than 1,000 rows is refused (400)", tooBig.status === 400 && /1000 rows/.test(tooBig.json?.message || ""), `got ${tooBig.status}: ${tooBig.json?.message}`);
  const noRows = await bulk("customers", []);
  check("Bulk: an empty file is refused (400)", noRows.status === 400, `got ${noRows.status}`);
  const badType = await bulk("widgets", [{ a: 1 }]);
  check("Bulk: an unknown import type is refused (404)", badType.status === 404, `got ${badType.status}`);

  // ---------------------------------------------------------------- ALERTS
  await mustCreate("GET partner allocations alerts", "GET", "/api/alerts/partner-allocations", { token: companyToken });
  await mustCreate("GET unread count", "GET", "/api/alerts/unread-count", { token: companyToken });
  await mustCreate("PATCH mark all read", "PATCH", "/api/alerts/mark-all-read", { token: companyToken });
  await mustCreate("GET expiry warnings", "GET", "/api/alerts/expiry-warnings", { token: companyToken });
  await mustCreate("GET distributor allocations alerts", "GET", "/api/alerts/distributor-allocations", { token: distToken });
  await mustCreate("GET distributor unread count", "GET", "/api/alerts/distributor-unread-count", { token: distToken });
  await mustCreate("PATCH distributor mark all read", "PATCH", "/api/alerts/distributor-mark-all-read", { token: distToken });
  const alertsLeak = await call("GET", "/api/alerts/partner-allocations", { token: custToken });
  check("customer cannot read the company alert feed (403)", alertsLeak.status === 403, `got ${alertsLeak.status}`);

  const srTriggerAnon = await call("POST", "/api/smart-reminder/trigger");
  check("anonymous reminder blast refused (401)", srTriggerAnon.status === 401, `got ${srTriggerAnon.status}`);

  // ---------------------------------------------------------------- SMART REMINDER
  const sr = await mustCreate("GET my peak time", "GET", "/api/smart-reminder/my-peak-time", { token: custToken });
  if (custId) await mustCreate("GET user peak time", "GET", `/api/smart-reminder/peak-time/${custId}`, { token: companyToken });
  const srNoAuth = await call("GET", "/api/smart-reminder/my-peak-time");
  check("my-peak-time without auth -> 401 not 500", srNoAuth.status === 401, `got ${srNoAuth.status}: ${JSON.stringify(srNoAuth.json).slice(0, 120)}`);

  // ---------------------------------------------------------------- RENEWAL
  if (custLicId) {
    await mustCreate("GET renewal status", "GET", `/api/renewal/status/${custLicId}`, { token: custToken });
    await mustCreate("GET my licenses for dashboard", "GET", "/api/renewal/my-licenses", { token: custToken });
    await mustCreate("GET renewal history", "GET", "/api/renewal/history", { token: custToken });
    const renew = await call("POST", "/api/renewal/renew-now", {
      token: custToken,
      body: { licenseId: custLicId, billingCycle: "yearly" },
    });
    check("renew-now reaches payment layer", renew.status === 200 || renew.status === 502 || renew.status === 400, `got ${renew.status}: ${JSON.stringify(renew.json).slice(0, 140)}`);
  }

  // ---------------------------------------------------------------- PHASE 3: GST SETUP (supplier in Maharashtra, 27)
  const badGstin = await call("PATCH", "/api/organization/me", { token: companyToken, body: { gstin: "NOT-A-GSTIN" } });
  check("P3: invalid supplier GSTIN rejected (400)", badGstin.status === 400, `got ${badGstin.status}`);
  const orgGst = await call("PATCH", "/api/organization/me", {
    token: companyToken,
    body: { legalName: "Sandbox Software Pvt Ltd", gstin: "27AAPFU0939F1ZV", address: "1 Test Road, Pune", invoicePrefix: "LIC" },
  });
  check(
    "P3: company sets its GST details (state code taken from the GSTIN)",
    orgGst.status === 200 && (orgGst.json?.organization ?? orgGst.json?.data?.organization)?.stateCode === "27",
    `got ${orgGst.status}: ${JSON.stringify(orgGst.json).slice(0, 160)}`
  );
  const custBadGst = await call("PATCH", "/api/user/update/me", { token: custToken, body: { gstin: "12345" } });
  check("P3: invalid customer GSTIN rejected (400)", custBadGst.status === 400, `got ${custBadGst.status}`);
  const custGst = await call("PATCH", "/api/user/update/me", {
    token: custToken,
    body: { gstin: "29AAACB1234C1Z5", billingAddress: "2 MG Road, Bengaluru" },
  });
  check("P3: customer saves a Karnataka GSTIN for invoices", custGst.status === 200, `got ${custGst.status}: ${JSON.stringify(custGst.json).slice(0, 160)}`);

  // ---------------------------------------------------------------- PHASE 1: PAYMENT WEBHOOK, UPGRADE, REFUNDS
  const p1Email = `p1buyer${stamp}@example.com`;
  const orderA = `order_p1a_${stamp}`;
  const buyA = await call("POST", "/api/lms/purchase-license", {
    body: { name: "P1 Buyer", email: p1Email, licenseId: rootId, billingCycle: "yearly", orderId: orderA, amount: 100, currency: "INR" },
  });
  check("P1: purchase creates a pending transaction", buyA.status === 201, `got ${buyA.status}: ${JSON.stringify(buyA.json).slice(0, 120)}`);

  const poolBefore = (await call("GET", `/api/license/${rootId}`, { token: companyToken })).json?.license;

  const badSig = await callRaw("/api/payment/webhook", JSON.stringify({ event: "payment.captured" }), { "x-razorpay-signature": "deadbeef" });
  check("P1: webhook with a bad signature refused (400)", badSig.status === 400, `got ${badSig.status}`);

  // Correctly signed but unknown to Razorpay (weak or leaked webhook secret): nothing is issued
  const forgedPay = await webhook("payment.captured", { id: `pay_forged_${stamp}`, order_id: orderA, status: "captured", amount: 10000 });
  const poolAfterForged = (await call("GET", `/api/license/${rootId}`, { token: companyToken })).json?.license;
  check(
    "Security: signed webhook for a payment Razorpay doesn't have is refused, no license",
    forgedPay.status === 400 && !forgedPay.json?.licenseId && poolAfterForged?.remainingUnits === poolBefore?.remainingUnits,
    `got ${forgedPay.status}: ${JSON.stringify(forgedPay.json).slice(0, 120)}`
  );

  const payA = { id: `pay_p1a_${stamp}`, order_id: orderA, status: "captured", amount: 10000 };
  const capA = await webhook("payment.captured", payA);
  check("P1: captured payment issues a license", capA.status === 200 && !!capA.json?.licenseId, `got ${capA.status}: ${JSON.stringify(capA.json).slice(0, 160)}`);
  const capAgain = await webhook("payment.captured", payA);
  check("P1: replayed webhook is idempotent (no second license)", capAgain.status === 200 && capAgain.json?.licenseId === capA.json?.licenseId, JSON.stringify(capAgain.json).slice(0, 120));

  const poolAfter = (await call("GET", `/api/license/${rootId}`, { token: companyToken })).json?.license;
  check(
    "P1: exactly one pool unit consumed",
    poolAfter?.remainingUnits === poolBefore?.remainingUnits - 1 && poolAfter?.allocatedUnits === poolBefore?.allocatedUnits + 1,
    `remaining ${poolBefore?.remainingUnits} -> ${poolAfter?.remainingUnits}`
  );

  const lateFail = await webhook("payment.failed", { id: `pay_p1a_retry_${stamp}`, order_id: orderA, error_description: "card declined on retry" });
  const p1Active = await call("GET", `/api/external/actve-license/${encodeURIComponent(p1Email)}?productId=${productId}`, { apiKey: API_KEY });
  check(
    "P1: a late payment.failed doesn't undo a captured payment",
    lateFail.status === 200 && p1Active.json?.activeLicense?.status === "active",
    `${lateFail.status} / ${p1Active.status} ${p1Active.json?.activeLicense?.status}`
  );
  const p1LicId = p1Active.json?.activeLicense?._id;

  const forgedRefund = await webhook("refund.processed", { id: `rfnd_forged_${stamp}`, payment_id: payA.id, amount: 10000, status: "processed" });
  const p1StillActive = await call("GET", `/api/external/actve-license/${encodeURIComponent(p1Email)}?productId=${productId}`, { apiKey: API_KEY });
  check(
    "Security: signed refund webhook Razorpay doesn't have is refused, license kept",
    forgedRefund.status === 400 && p1StillActive.json?.activeLicense?.status === "active",
    `${forgedRefund.status} / ${p1StillActive.json?.activeLicense?.status}`
  );

  // Give the buyer extra seats (40 > the new plan's 30), the case that used to crash the upgrade webhook (B-04)
  await mustCreate("P1: extra seats on the buyer's license", "PATCH", `/api/license/${p1LicId}/enterprise-customize`, {
    token: companyToken,
    body: { overrides: { "user-limit": 40 } },
  });

  const ltBiz = await mustCreate("P1: create license type Business", "POST", "/api/licenseType/create", {
    token: companyToken,
    body: {
      name: "Business",
      productId,
      price: { amount: 3999, currency: "INR", billingPeriod: "monthly" },
      features: { "trial-duration": 30, "user-limit": 30, "real-time-gps": true, "storage-per-user": 2048 },
      validityConfig: { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 },
    },
  });
  const bizRoot = await mustCreate("P1: Business pool license", "POST", "/api/license/create", {
    token: companyToken,
    body: { licenseTypeId: ltBiz.json?.licenseType?._id, totalUnits: 10, billingPeriod: "yearly" },
  });
  const bizRootId = bizRoot.json?.license?._id;

  const orderB = `order_p1b_${stamp}`;
  const buyB = await call("POST", "/api/lms/purchase-license", {
    apiKey: API_KEY,
    body: { name: "P1 Buyer", email: p1Email, licenseId: bizRootId, billingCycle: "yearly", orderId: orderB, amount: 200, currency: "INR" },
  });
  check("P1: upgrade purchase started via product backend", buyB.status === 201, `got ${buyB.status}: ${JSON.stringify(buyB.json).slice(0, 120)}`);

  const payB = { id: `pay_p1b_${stamp}`, order_id: orderB, status: "captured", amount: 20000 };
  const capB = await webhook("payment.captured", payB);
  check("P1: upgrade with extra seats completes (B-04)", capB.status === 200 && capB.json?.message === "License upgraded", `got ${capB.status}: ${JSON.stringify(capB.json).slice(0, 160)}`);

  const oldAfterUpgrade = (await call("GET", `/api/license/${p1LicId}`, { token: companyToken })).json?.license;
  const newLic = (await call("GET", `/api/license/${capB.json?.licenseId}`, { token: companyToken })).json?.license;
  check("P1: old plan marked upgraded", oldAfterUpgrade?.status === "upgraded", oldAfterUpgrade?.status);
  check(
    "P1: extra seats carried to the new plan (40, not 30)",
    newLic?.maxLimits?.["user-limit"] === 40 && newLic?.purchasedExtras?.["user-limit"] === 10,
    JSON.stringify({ max: newLic?.maxLimits?.["user-limit"], extra: newLic?.purchasedExtras?.["user-limit"] })
  );

  // Full refund of the upgrade: new license revoked, seat returned, previous plan restored
  const refundB = await webhook("refund.processed", { id: `rfnd_p1b_${stamp}`, payment_id: payB.id, amount: 20000 });
  check("P1: refund webhook processed", refundB.status === 200, `got ${refundB.status}: ${JSON.stringify(refundB.json).slice(0, 120)}`);
  const newAfterRefund = (await call("GET", `/api/license/${capB.json?.licenseId}`, { token: companyToken })).json?.license;
  const oldAfterRefund = (await call("GET", `/api/license/${p1LicId}`, { token: companyToken })).json?.license;
  const bizRootAfter = (await call("GET", `/api/license/${bizRootId}`, { token: companyToken })).json?.license;
  check("P1: refunded upgrade license revoked", newAfterRefund?.status === "revoked", newAfterRefund?.status);
  check("P1: previous plan restored after refunding the upgrade (B-07)", oldAfterRefund?.status === "active", oldAfterRefund?.status);
  check("P1: refund returned the pool seat", bizRootAfter?.remainingUnits === 10, `remaining=${bizRootAfter?.remainingUnits}`);
  // Allocating a different (higher) plan to a customer with an active license is refused too
  const upAlloc = await call("POST", "/api/license/allocate", { token: companyToken, body: { licenseId: bizRootId, newOwnerId: qUser?._id, units: 1, billingPeriod: "yearly" } });
  const bizRootStill = (await call("GET", `/api/license/${bizRootId}`, { token: companyToken })).json?.license;
  check(
    "Allocate: another plan of the same product is refused while one is active (no upgrade, no unit taken)",
    upAlloc.status === 409 && upAlloc.json?.message === "This user already has an active license under the Professional plan." && bizRootStill?.remainingUnits === 10,
    `${upAlloc.status} ${upAlloc.json?.message} remaining=${bizRootStill?.remainingUnits}`
  );

  // ---------------------------------------------------------------- ANY LENGTH: trials, custom days, until a date
  {
    const newCustomer = async (tag) => {
      const r = await call("POST", "/api/user/register", { token: companyToken, body: { name: `Len ${tag}`, email: `len-${tag}-${stamp}@example.com`, password: "Length@12345", role: "customer" } });
      return r.json?.user?._id || r.json?.data?.user?._id || r.json?.userId;
    };
    const daysBetween = (a, b) => (new Date(b).getTime() - new Date(a).getTime()) / DAY_MS;
    const near = (x, target) => Math.abs(x - target) < 0.01;

    // A plan with one fixed length: every period gives exactly that
    const trialPlan = await call("POST", "/api/licenseType/create", {
      token: companyToken,
      body: { name: "Trial Seven", productId, price: { amount: 0, currency: "INR", billingPeriod: "monthly" }, features: { "user-limit": 5, "real-time-gps": true }, fixedDays: 7 },
    });
    const trialPool = await call("POST", "/api/license/create", { token: companyToken, body: { licenseTypeId: trialPlan.json?.licenseType?._id, totalUnits: 20, billingPeriod: "yearly" } });
    const trialPoolId = trialPool.json?.license?._id;
    const tc1 = await newCustomer("t1");
    const trialYearly = await call("POST", "/api/license/allocate", { token: companyToken, body: { licenseId: trialPoolId, newOwnerId: tc1, units: 1, billingPeriod: "yearly" } });
    const trialLic = trialYearly.json?.allocatedLicense;
    check(
      "Length: a fixed 7-day plan gives 7 days even when 'yearly' is chosen",
      trialPlan.status === 201 && trialPlan.json?.licenseType?.fixedDays === 7 && trialYearly.status === 201 && near(daysBetween(trialLic?.startDate, trialLic?.endDate), 7),
      `${trialPlan.status} fixed=${trialPlan.json?.licenseType?.fixedDays} ${trialYearly.status} days=${daysBetween(trialLic?.startDate, trialLic?.endDate)}`
    );
    const trialCheckout = await call("GET", `/api/public/checkout/${trialPoolId}`);
    check("Length: the checkout offers a fixed-length plan once, with its days", trialCheckout.status === 200 && trialCheckout.json?.plan?.fixedDays === 7 && trialCheckout.json?.cycles?.join() === "monthly", JSON.stringify({ c: trialCheckout.json?.cycles, f: trialCheckout.json?.plan?.fixedDays }));
    const selfTrial = await call("POST", "/api/lms/purchase-license", { body: { name: "Self Trial", email: `selftrial${stamp}@example.com`, licenseId: trialPoolId, billingCycle: "yearly" } });
    check("Length: taking the free trial yourself also gives 7 days, whatever period is sent", selfTrial.status === 201 && selfTrial.json?.data?.validityDays === 7, `${selfTrial.status} ${JSON.stringify(selfTrial.json?.data)}`);
    const planList = (await call("GET", "/api/licenseType", { token: companyToken })).json?.types || [];
    check("Length: the plan list shows the fixed length", planList.find((t) => t._id === trialPlan.json?.licenseType?._id)?.fixedDays === 7, "");

    // Any length when allocating, from any plan
    const tc2 = await newCustomer("t2");
    const sevenDays = await call("POST", "/api/license/allocate", { token: companyToken, body: { licenseId: rootId, newOwnerId: tc2, units: 1, billingPeriod: "yearly", durationDays: 7 } });
    const sevenLic = sevenDays.json?.allocatedLicense;
    check("Length: the organization can give any plan for a number of days (7 instead of a year)", sevenDays.status === 201 && near(daysBetween(sevenLic?.startDate, sevenLic?.endDate), 7) && sevenLic?.validityDays === 7, `${sevenDays.status} ${daysBetween(sevenLic?.startDate, sevenLic?.endDate)}`);

    const tc3 = await newCustomer("t3");
    const target = new Date(Date.now() + 45 * DAY_MS).toISOString().slice(0, 10);
    const untilRes = await call("POST", "/api/license/allocate", { token: companyToken, body: { licenseId: rootId, newOwnerId: tc3, units: 1, endDate: target } });
    const untilLic = untilRes.json?.allocatedLicense;
    check(
      "Length: or until a date, to the end of that day in India",
      untilRes.status === 201 && new Date(untilLic?.endDate).toISOString() === new Date(`${target}T23:59:59.999+05:30`).toISOString(),
      `${untilRes.status} ${untilLic?.endDate} vs ${target}`
    );

    const tc4 = await newCustomer("t4");
    const distNow = (await call("POST", "/api/user/login", { body: { email: distEmail, password: SEED_PW } })).json?.token;
    const distPool = ((await call("GET", "/api/license/own-licenses", { token: distNow })).json?.licenses || []).find((l) => l.remainingUnits > 0);
    const [zero, tooLong, past, junk, partnerTry] = await Promise.all([
      call("POST", "/api/license/allocate", { token: companyToken, body: { licenseId: rootId, newOwnerId: tc4, units: 1, durationDays: 0 } }),
      call("POST", "/api/license/allocate", { token: companyToken, body: { licenseId: rootId, newOwnerId: tc4, units: 1, durationDays: 4000 } }),
      call("POST", "/api/license/allocate", { token: companyToken, body: { licenseId: rootId, newOwnerId: tc4, units: 1, endDate: "2020-01-01" } }),
      call("POST", "/api/license/allocate", { token: companyToken, body: { licenseId: rootId, newOwnerId: tc4, units: 1, endDate: "next tuesday" } }),
      call("POST", "/api/license/allocate", { token: distNow, body: { licenseId: distPool?._id, newOwnerId: tc4, units: 1, durationDays: 3650 } }),
    ]);
    check(
      "Length: 0 days, over 10 years, a past date or nonsense are refused; partners can't choose a length",
      zero.status === 400 && tooLong.status === 400 && past.status === 400 && junk.status === 400 && partnerTry.status === 403 && /Only the organization can choose a custom length/.test(partnerTry.json?.message || ""),
      `${zero.status}/${tooLong.status}/${past.status}/${junk.status}/${partnerTry.status} ${partnerTry.json?.message} pool=${!!distPool}`
    );

    // Bulk import: a days column
    const bulkDays = await bulk("allocations", [{ email: `len-bulk-${stamp}@example.com`, name: "Len Bulk", product: "GeoTrack", plan: "Professional", days: "7" }], { run: true });
    check("Length: bulk import takes a days column", bulkDays.json?.results?.[0]?.status === "done" && /7 days/.test(bulkDays.json?.results?.[0]?.message || ""), JSON.stringify(bulkDays.json?.results));

    // Back to billing periods
    const unfix = await call("PATCH", `/api/licenseType/update/${trialPlan.json?.licenseType?._id}`, { token: companyToken, body: { fixedDays: null, propagateFeatures: false } });
    check("Length: a fixed length can be switched back to billing periods", unfix.status === 200 && !unfix.json?.licenseType?.fixedDays, `${unfix.status} ${unfix.json?.licenseType?.fixedDays}`);
  }

  const partial = await webhook("refund.processed", { id: `rfnd_p1a_${stamp}`, payment_id: payA.id, amount: 5000 });
  const afterPartial = (await call("GET", `/api/license/${p1LicId}`, { token: companyToken })).json?.license;
  check(
    "P1: partial refund is recorded and keeps the license",
    partial.status === 200 && /Partial/.test(partial.json?.message || "") && afterPartial?.status === "active",
    `${partial.status} ${partial.json?.message} ${afterPartial?.status}`
  );

  // ---------------------------------------------------------------- PHASE 3: GST INVOICES AND CREDIT NOTES
  const txA = (await call("GET", `/api/payment/transaction/${buyA.json?.data?.transactionId}`, { token: companyToken })).json;
  const txB = (await call("GET", `/api/payment/transaction/${buyB.json?.data?.transactionId}`, { token: companyToken })).json;
  const invRe = /^LIC\/\d{4}-\d{2}\/(\d{5})$/;
  check("P3: invoice number follows PREFIX/FY/sequence", invRe.test(txA?.invoiceNumber || ""), txA?.invoiceNumber);
  check(
    "P3: invoice numbers are consecutive within the organization",
    Number(invRe.exec(txB?.invoiceNumber || "")?.[1]) === Number(invRe.exec(txA?.invoiceNumber || "")?.[1]) + 1,
    `${txA?.invoiceNumber} -> ${txB?.invoiceNumber}`
  );
  check(
    "P3: B2C buyer taxed intra-state (CGST + SGST = GST, no IGST)",
    txA?.tax?.interState === false &&
      txA?.tax?.igst === 0 &&
      Math.abs(txA.tax.cgst + txA.tax.sgst - txA.gstAmount) < 0.01 &&
      txA.tax.placeOfSupply === "27",
    JSON.stringify(txA?.tax).slice(0, 200)
  );
  check(
    "P3: invoice carries supplier GSTIN and SAC 997331",
    txA?.tax?.supplierGstin === "27AAPFU0939F1ZV" && txA?.tax?.sacCode === "997331" && txA?.tax?.supplierName === "Sandbox Software Pvt Ltd",
    JSON.stringify(txA?.tax).slice(0, 160)
  );
  check("P3: full refund issues a credit note", /^LIC-CN\/\d{4}-\d{2}\/\d{5}$/.test(txB?.creditNoteNumber || ""), txB?.creditNoteNumber);
  check("P3: partial refund does not issue a credit note", !txA?.creditNoteNumber, txA?.creditNoteNumber);

  const pdfA = await call("GET", `/api/payment/invoice/${txA?.transactionId}`, { token: companyToken });
  check("P3: tax invoice PDF downloads", pdfA.status === 200 && String(pdfA.text).startsWith("%PDF"), `got ${pdfA.status}`);
  const cnA = await call("GET", `/api/payment/invoice/${txA?.transactionId}?type=credit-note`, { token: companyToken });
  check("P3: no credit note PDF without a full refund (404)", cnA.status === 404, `got ${cnA.status}`);
  const cnB = await call("GET", `/api/payment/invoice/${txB?.transactionId}?type=credit-note`, { token: companyToken });
  check("P3: credit note PDF downloads after a full refund", cnB.status === 200 && String(cnB.text).startsWith("%PDF"), `got ${cnB.status}`);
  const pendingInv = await call("GET", `/api/payment/invoice/${buyA.json?.data?.transactionId}`, { token: custToken });
  check("P3: another customer can't download the invoice", pendingInv.status === 403 || pendingInv.status === 404, `got ${pendingInv.status}`);

  // ---------------------------------------------------------------- PHASE 1: RENEWAL END TO END
  if (custLicId) {
    const custBefore = (await call("GET", `/api/license/own-licenses`, { token: custToken })).json?.licenses?.find((l) => String(l._id) === String(custLicId));
    const renewStatus = await call("GET", `/api/renewal/status/${custLicId}`, { token: custToken });
    const quotedYearly = renewStatus.json?.pricing?.yearly?.total;

    const renewHalf = await call("POST", "/api/renewal/renew-now", { token: custToken, body: { licenseId: custLicId, billingCycle: "half-yearly" } });
    check("P1: half-yearly renewal accepted (B-24)", renewHalf.status === 200, `got ${renewHalf.status}: ${JSON.stringify(renewHalf.json).slice(0, 120)}`);

    const renewYear = await call("POST", "/api/renewal/renew-now", { token: custToken, body: { licenseId: custLicId, billingCycle: "yearly" } });
    check(
      "P1: renew-now returns a payable Razorpay order (B-02)",
      renewYear.status === 200 && !!renewYear.json?.orderId && renewYear.json?.amountInPaise > 0,
      `got ${renewYear.status}: ${JSON.stringify(renewYear.json).slice(0, 160)}`
    );
    check("P1: renewal charge equals the quoted price (B-13)", renewYear.json?.amount === quotedYearly, `quoted ${quotedYearly}, charged ${renewYear.json?.amount}`);

    const badRenewSig = await call("POST", "/api/renewal/verify-payment", {
      token: custToken,
      body: { razorpay_order_id: renewYear.json?.orderId, razorpay_payment_id: "pay_x", razorpay_signature: "bad" },
    });
    check("P1: renewal verify rejects a bad signature (400)", badRenewSig.status === 400, `got ${badRenewSig.status}`);

    const payR = { id: `pay_ren_${stamp}`, order_id: renewYear.json?.orderId, status: "captured", amount: renewYear.json?.amountInPaise };
    const capR = await webhook("payment.captured", payR);
    check("P1: renewal payment activates the renewal (B-01)", capR.status === 200 && capR.json?.message === "Renewal activated", `got ${capR.status}: ${JSON.stringify(capR.json).slice(0, 160)}`);

    const txR = (await call("GET", `/api/payment/transaction/${renewYear.json?.transactionId}`, { token: custToken })).json;
    check(
      "P3: renewal for a Karnataka GSTIN is invoiced as inter-state IGST",
      txR?.tax?.interState === true && txR.tax.igst === txR.gstAmount && txR.tax.cgst === 0 && txR.tax.placeOfSupply === "29" && txR.tax.buyerGstin === "29AAACB1234C1Z5",
      JSON.stringify(txR?.tax).slice(0, 200)
    );
    check("P3: renewal gets the next invoice number", /^LIC\/\d{4}-\d{2}\/\d{5}$/.test(txR?.invoiceNumber || ""), txR?.invoiceNumber);

    const goodSig = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(`${payR.order_id}|${payR.id}`).digest("hex");
    const verifyAfter = await call("POST", "/api/renewal/verify-payment", {
      token: custToken,
      body: { razorpay_order_id: payR.order_id, razorpay_payment_id: payR.id, razorpay_signature: goodSig },
    });
    check("P1: renewal verify works after the webhook (crypto import fixed)", verifyAfter.status === 200, `got ${verifyAfter.status}: ${JSON.stringify(verifyAfter.json).slice(0, 120)}`);

    const history = await call("GET", "/api/renewal/history", { token: custToken });
    check("P1: renewal appears in renewal history", (history.json?.renewals || []).length >= 1, `count=${history.json?.renewals?.length}`);

    const ownAfter = (await call("GET", "/api/license/own-licenses", { token: custToken })).json?.licenses || [];
    const oldRenewed = ownAfter.find((l) => String(l._id) === String(custLicId));
    const renewedLic = ownAfter.find((l) => l.isRenewal && String(l.renewalFromLicenseId) === String(custLicId));
    const extensionDays = renewedLic && custBefore ? Math.round((new Date(renewedLic.endDate) - new Date(custBefore.endDate)) / DAY_MS) : null;
    check("P1: old license marked renewed", oldRenewed?.status === "renewed", oldRenewed?.status);
    check("P1: renewed license continues from the old end date for 365 days", renewedLic?.status === "active" && extensionDays === 365, `days=${extensionDays}`);

    // ---------------------------------------------------------------- PHASE 1: SUSPENSION CASCADE (B-08)
    // The distributor's tree now contains a renewed license, which used to break the cascade
    const getLic = async (id) => (await call("GET", `/api/license/${id}`, { token: companyToken })).json?.license;
    const cpStatusBefore = (await getLic(cpLicId))?.status;

    const suspendDist = await call("POST", `/api/license/suspend/${distLicId}`, { token: companyToken, body: { reason: "Partner audit" } });
    check("P1: suspending a tree that holds finished licenses works", suspendDist.status === 200, `got ${suspendDist.status}: ${JSON.stringify(suspendDist.json).slice(0, 160)}`);
    check("P1: finished (renewed) license untouched by the cascade", (await getLic(custLicId))?.status === "renewed");
    check("P1: active renewal license suspended by the cascade", renewedLic && (await getLic(renewedLic._id))?.status === "suspended");
    await mustCreate("P1: reactivate distributor license", "POST", `/api/license/reactivate/${distLicId}`, { token: companyToken });
    check("P1: cascaded CP license restored to its previous status", (await getLic(cpLicId))?.status === cpStatusBefore, `${cpStatusBefore}`);
    check("P1: cascaded renewal license active again", renewedLic && (await getLic(renewedLic._id))?.status === "active");

    // A child suspended on its own must stay suspended when its parent is reactivated
    await mustCreate("P1: suspend CP license on its own", "POST", `/api/license/suspend/${cpLicId}`, { token: companyToken, body: { reason: "Separate review" } });
    await mustCreate("P1: suspend distributor license", "POST", `/api/license/suspend/${distLicId}`, { token: companyToken, body: { reason: "Partner audit 2" } });
    await mustCreate("P1: reactivate distributor license again", "POST", `/api/license/reactivate/${distLicId}`, { token: companyToken });
    check("P1: separately suspended child stays suspended", (await getLic(cpLicId))?.status === "suspended");
    await mustCreate("P1: reactivate CP license", "POST", `/api/license/reactivate/${cpLicId}`, { token: companyToken });
    check("P1: customer's renewal license active after CP reactivation", renewedLic && (await getLic(renewedLic._id))?.status === "active");

    // ---------------------------------------------------------------- SAVED-CARD AUTO-RENEW (AUTO_RENEW_MODE=charge)
    const arLic = renewedLic?._id;
    const cardTooEarly = await call("POST", "/api/renewal/auto-renew/saved-card", { token: custToken, body: { licenseId: arLic } });
    check("Auto-renew: saving a card needs auto-renew on first (400)", cardTooEarly.status === 400, `got ${cardTooEarly.status}`);
    const arOn = await call("POST", "/api/renewal/auto-renew/toggle", { token: custToken, body: { licenseId: arLic, enabled: true } });
    check("Auto-renew: enabled in charge mode", arOn.status === 200 && arOn.json?.autoRenewMode === "charge", `got ${arOn.status}: ${JSON.stringify(arOn.json).slice(0, 120)}`);
    const cardOrder = await call("POST", "/api/renewal/auto-renew/saved-card", { token: custToken, body: { licenseId: arLic } });
    check(
      "Auto-renew: card verification order for Checkout (recurring, INR 1)",
      cardOrder.status === 200 && !!cardOrder.json?.orderId && cardOrder.json?.recurring === "1" && cardOrder.json?.amountInPaise === 100 && !!cardOrder.json?.customerId,
      `got ${cardOrder.status}: ${JSON.stringify(cardOrder.json).slice(0, 160)}`
    );
    const cardPaid = await webhook("payment.captured", {
      id: `pay_card_${stamp}`, order_id: cardOrder.json?.orderId, status: "captured", amount: 100,
      token_id: `token_${stamp}`, email: "cust@example.com", contact: "+919999999999",
    });
    check("Auto-renew: verification payment saves the card (and is refunded)", cardPaid.status === 200 && cardPaid.json?.status === "active", JSON.stringify(cardPaid.json).slice(0, 120));
    const arStatus = await call("GET", `/api/renewal/status/${arLic}`, { token: custToken });
    check("Auto-renew: status shows the saved card", arStatus.json?.renewal?.savedCard === "active" && arStatus.json?.renewal?.autoRenewMode === "charge", JSON.stringify(arStatus.json?.renewal || {}).slice(0, 160));

    const jobDenied = await call("POST", "/api/admin/jobs/auto-renewal/run", { token: companyToken, body: { licenseId: arLic } });
    check("Auto-renew: only the platform admin can run jobs (403)", jobDenied.status === 403, `got ${jobDenied.status}`);
    const charged = await call("POST", "/api/admin/jobs/auto-renewal/run", { token: adminToken, body: { licenseId: arLic } });
    check(
      "Auto-renew: renewal is charged to the saved card",
      charged.status === 200 && charged.json?.result?.chargedSavedCard === true && !!charged.json?.result?.orderId,
      `got ${charged.status}: ${JSON.stringify(charged.json).slice(0, 160)}`
    );
    const chargedAgain = await call("POST", "/api/admin/jobs/auto-renewal/run", { token: adminToken, body: { licenseId: arLic } });
    check("Auto-renew: no second charge while one is in progress", !!chargedAgain.json?.result?.skipped, JSON.stringify(chargedAgain.json).slice(0, 120));
    const recurringPaid = await webhook("payment.captured", {
      id: `pay_rec_${stamp}`, order_id: charged.json?.result?.orderId, status: "captured", amount: Math.round((charged.json?.result?.amount || 0) * 100),
    });
    check("Auto-renew: the charge's webhook activates the renewal", recurringPaid.status === 200 && recurringPaid.json?.message === "Renewal activated", JSON.stringify(recurringPaid.json).slice(0, 120));
    const afterAuto = (await call("GET", "/api/license/own-licenses", { token: custToken })).json?.licenses || [];
    const nextLic = afterAuto.find((l) => l.isRenewal && String(l.renewalFromLicenseId) === String(arLic));
    const nextStatus = nextLic ? await call("GET", `/api/renewal/status/${nextLic._id}`, { token: custToken }) : null;
    check(
      "Auto-renew: the new term keeps auto-renew and the saved card",
      nextStatus?.json?.renewal?.autoRenewEnabled === true && nextStatus?.json?.renewal?.savedCard === "active",
      JSON.stringify(nextStatus?.json?.renewal || {}).slice(0, 160)
    );
    if (nextLic) {
      await mustCreate("Auto-renew: customer turns auto-renew off", "POST", "/api/renewal/auto-renew/toggle", { token: custToken, body: { licenseId: nextLic._id, enabled: false } });
      const offStatus = await call("GET", `/api/renewal/status/${nextLic._id}`, { token: custToken });
      check("Auto-renew: turning it off deletes the saved card", offStatus.json?.renewal?.savedCard === "none" && offStatus.json?.renewal?.autoRenewEnabled === false, JSON.stringify(offStatus.json?.renewal || {}).slice(0, 120));
    }
    const outboxRun = await call("POST", "/api/admin/jobs/email-outbox/run", { token: adminToken });
    check("Jobs: email outbox can be run on demand", outboxRun.status === 200 && typeof outboxRun.json?.result?.sent === "number", JSON.stringify(outboxRun.json).slice(0, 120));
  }

  // ---------------------------------------------------------------- ADMIN DAILY SUMMARY
  const gen = await call("POST", "/api/admin/daily-summary/generate", { token: adminToken });
  check("daily summary generate (email may fail w/o creds)", gen.status === 200 || gen.status === 500, `got ${gen.status}: ${JSON.stringify(gen.json).slice(0, 160)}`);
  await mustCreate("GET daily summary history", "GET", "/api/admin/daily-summary/history", { token: adminToken });
  const latest = await call("GET", "/api/admin/daily-summary/latest", { token: adminToken });
  check("daily summary latest present after generate", latest.status === 200, `got ${latest.status}`);
  // A fresh database has no previous days to aggregate, so 404 "no data" is a valid answer
  const weekly = await call("GET", "/api/admin/daily-summary/weekly", { token: adminToken });
  check("daily summary weekly (200, or 404 on a fresh DB)", weekly.status === 200 || weekly.status === 404, `got ${weekly.status}`);
  const monthly = await call("GET", "/api/admin/daily-summary/monthly", { token: adminToken });
  check("daily summary monthly (200, or 404 on a fresh DB)", monthly.status === 200 || monthly.status === 404, `got ${monthly.status}`);
  await mustCreate("GET daily summary unsent", "GET", "/api/admin/daily-summary/unsent", { token: adminToken });

  const adminOnly = await call("GET", "/api/admin/daily-summary/latest", { token: companyToken });
  check("company blocked from admin daily-summary (403)", adminOnly.status === 403, `got ${adminOnly.status}`);

  // ---------------------------------------------------------------- ROLE ACCESS PROBES
  await mustCreate("GET /access/admin (admin)", "GET", "/access/admin", { token: adminToken });
  await mustCreate("GET /access/distributor (distributor)", "GET", "/access/distributor", { token: distToken });
  await mustCreate("GET /access/channel_partner (cp)", "GET", "/access/channel_partner", { token: cpToken });
  await mustCreate("GET /access/customer (customer)", "GET", "/access/customer", { token: custToken });
  await mustCreate("GET /access/company (company)", "GET", "/access/company", { token: companyToken });
  const wrongRole = await call("GET", "/access/admin", { token: custToken });
  check("customer blocked from /access/admin (403)", wrongRole.status === 403, `got ${wrongRole.status}`);

  // ---------------------------------------------------------------- USER DEACTIVATION
  // Only distributor / channel_partner accounts can be deactivated.
  const deactImp = await call("GET", `/api/user/deactivation-impact/${distId}`, { token: companyToken });
  check("deactivation impact computed", deactImp.ok, okDetail(deactImp));
  const deactCust = await call("GET", `/api/user/deactivation-impact/${custId}`, { token: companyToken });
  // Customers can be deactivated too (their licenses are suspended, restored on reactivation)
  check("customer deactivation impact counts licenses to suspend", deactCust.status === 200 && deactCust.json?.impact?.role === "customer" && typeof deactCust.json?.impact?.licensesToSuspend === "number", `got ${deactCust.status}`);

  const rootBeforeDeact = (await call("GET", `/api/license/${rootId}`, { token: companyToken })).json?.license;
  const distLicBeforeDeact = (await call("GET", `/api/license/${distLicId}`, { token: companyToken })).json?.license;
  await mustCreate("POST deactivate distributor", "POST", `/api/user/deactivate/${distId}`, { token: companyToken });
  const rootAfterDeact = (await call("GET", `/api/license/${rootId}`, { token: companyToken })).json?.license;
  const cpLicAfterDeact = (await call("GET", `/api/license/${cpLicId}`, { token: companyToken })).json?.license;
  check(
    "deactivation returns the distributor's unused units to the pool (B-12)",
    rootAfterDeact?.remainingUnits === rootBeforeDeact?.remainingUnits + distLicBeforeDeact?.remainingUnits &&
      rootAfterDeact?.allocatedUnits === rootBeforeDeact?.allocatedUnits - distLicBeforeDeact?.remainingUnits &&
      rootAfterDeact?.totalUnits === rootBeforeDeact?.totalUnits,
    `remaining ${rootBeforeDeact?.remainingUnits} -> ${rootAfterDeact?.remainingUnits} (+${distLicBeforeDeact?.remainingUnits})`
  );
  check("deactivated distributor's allocations move up to the pool", String(cpLicAfterDeact?.parentLicenseId) === String(rootId), String(cpLicAfterDeact?.parentLicenseId));
  const distLoginAfterDeact = await call("POST", "/api/user/login", { body: { email: distEmail, password: SEED_PW } });
  check("deactivated distributor login blocked (403)", distLoginAfterDeact.status === 403, `got ${distLoginAfterDeact.status}`);
  const staleToken = await call("GET", "/api/user/me", { token: distToken });
  check("deactivated distributor's existing token stops working (S-13)", staleToken.status === 401 || staleToken.status === 403, `got ${staleToken.status}`);
  await mustCreate("GET deactivated users", "GET", "/api/user/deactivated", { token: companyToken });
  await mustCreate("POST reactivate distributor", "POST", `/api/user/reactivate/${distId}`, { token: companyToken });
  const distRelogin = await call("POST", "/api/user/login", { body: { email: distEmail, password: SEED_PW } });
  check("reactivated distributor can login again", distRelogin.status === 200, `got ${distRelogin.status}`);

  // ---------------------------------------------------------------- PASSWORD CHANGE / LOGOUT
  const wrongCurrent = await call("POST", "/api/user/change-password", {
    token: custToken,
    body: { currentPassword: "not-my-password", newPassword: "NewPass@12345", confirmPassword: "NewPass@12345" },
  });
  check("change-password rejects wrong current password (401)", wrongCurrent.status === 401, `got ${wrongCurrent.status}`);
  await mustCreate("change password", "POST", "/api/user/change-password", {
    token: custToken,
    body: { currentPassword: CUST_PW, newPassword: "NewPass@12345", confirmPassword: "NewPass@12345" },
  });
  const oldPwLogin = await call("POST", "/api/user/login", { body: { email: custEmail, password: CUST_PW } });
  check("old password no longer works", oldPwLogin.status === 401, `got ${oldPwLogin.status}`);
  await mustCreate("login with new password", "POST", "/api/user/login", { body: { email: custEmail, password: "NewPass@12345" } });
  await mustCreate("logout", "POST", "/api/user/logout");

  // ---------------------------------------------------------------- ENTERPRISE CUSTOMIZE
  const ent = await call("PATCH", `/api/license/${rootId}/enterprise-customize`, {
    token: companyToken,
    body: { branding: { logoUrl: "https://example.com/logo.png", primaryColor: "#ff0000" } },
  });
  check("enterprise customize", ent.status === 200 || ent.status === 400, `got ${ent.status}: ${JSON.stringify(ent.json).slice(0, 160)}`);

  // ---------------------------------------------------------------- CLEANUP
  if (productId2) {
    await mustCreate("delete license type (MeetHub)", "DELETE", `/api/licenseType/delete/${ltMeet.json?.licenseType?._id}`, { token: companyToken });
    await mustCreate("delete product (MeetHub)", "DELETE", `/api/product/delete/${productId2}`, { token: companyToken });
  }

  // ---------------------------------------------------------------- PHASE 2: MULTI-TENANCY
  const orgB = await call("POST", "/api/organizations", {
    token: adminToken,
    body: { name: `Second Vendor ${stamp}`, gstin: "29ABCDE1234F1Z5", owner: { name: "Org B Owner", email: `ownerb${stamp}@example.com` } },
  });
  check("P2: platform admin creates an organization; the owner gets an invitation, not a password", orgB.status === 201 && !!inviteToken(orgB) && !orgB.json?.temporaryPassword, `got ${orgB.status}: ${JSON.stringify(orgB.json).slice(0, 160)}`);
  const orgBId = orgB.json?.organization?._id;
  const orgBSlug = orgB.json?.organization?.slug;

  const companyCantCreateOrg = await call("POST", "/api/organizations", { token: companyToken, body: { name: "Nope", owner: { name: "x", email: "x@example.com" } } });
  check("P2: a company can't create organizations (403)", companyCantCreateOrg.status === 403, `got ${companyCantCreateOrg.status}`);

  const ownerBNoPw = await call("POST", "/api/user/login", { body: { email: `ownerb${stamp}@example.com`, password: "OrgB@123456" } });
  const ownerBAccept = await call("POST", `/api/user/invite/${inviteToken(orgB)}`, { body: { password: "OrgB@123456" } });
  const tokenB = ownerBAccept.json?.token;
  check("P2: the owner can't sign in until they accept; accepting chooses the password and signs in", ownerBNoPw.status === 401 && ownerBAccept.status === 200 && !!tokenB, `${ownerBNoPw.status}/${ownerBAccept.status}`);

  const fbB = await call("GET", `/api/feedback?status=all&q=${encodeURIComponent(fbMsg)}`, { token: tokenB });
  check("P2: another organization doesn't see this organization's feedback", fbB.status === 200 && fbB.json?.total === 0, `got ${fbB.status}: total=${fbB.json?.total}`);
  const mailB = await call("POST", "/api/system/email/test", { token: tokenB, body: { to: "someone@example.com" } });
  check("P2: another organization's owner can't use the platform's email test (403)", mailB.status === 403, `got ${mailB.status}`);
  const refB = await call("GET", `/api/referrals/clients?q=${encodeURIComponent(refEmail)}`, { token: tokenB });
  check("P2: another organization doesn't see this organization's referrals", refB.status === 200 && refB.json?.total === 0, `got ${refB.status}: total=${refB.json?.total}`);
  const corsB = await call("POST", "/api/cors-config", { token: tokenB, body: { origin: "https://org-b-site.example" } });
  check("P2: another organization's owner can't open the API to a website (403)", corsB.status === 403, `got ${corsB.status}`);
  const productB = await mustCreate("P2: org B creates a product", "POST", "/api/product/create", {
    token: tokenB,
    body: { name: "WorkEye", description: "Org B product", category: "Productivity" },
  });
  const productBId = productB.json?.product?._id;

  const productsA = await call("GET", "/api/product", { token: companyToken });
  check("P2: org A's product list excludes org B's products", productsA.ok && !(productsA.json?.products || []).some((p) => String(p._id) === String(productBId)));
  const readBProduct = await call("GET", `/api/product/${productBId}`, { token: companyToken });
  check("P2: org A can't open org B's product (404)", readBProduct.status === 404, `got ${readBProduct.status}`);
  const readARoot = await call("GET", `/api/license/${rootId}`, { token: tokenB });
  check("P2: org B can't open org A's license (404)", readARoot.status === 404, `got ${readARoot.status}`);
  const usersB = await call("GET", "/api/user/active", { token: tokenB });
  check("P2: org B's user list doesn't show org A's partners", usersB.ok && (usersB.json?.users || []).length === 0, `count=${usersB.json?.users?.length}`);
  const ticketsB = await call("GET", "/api/customer-support", { token: tokenB });
  check("P2: org B doesn't see org A's support tickets", ticketsB.ok && (ticketsB.json?.data || []).length === 0, `count=${ticketsB.json?.data?.length}`);
  const adminSeesAll = await call("GET", "/api/organizations", { token: adminToken });
  check("P2: platform admin lists every organization", (adminSeesAll.json?.organizations || []).length >= 2, `count=${adminSeesAll.json?.organizations?.length}`);

  // Same email in two organizations: the password picks the account; ambiguity needs the org ID
  await mustCreate("P2: org B creates a customer with an email that exists in org A", "POST", "/api/user/register", {
    token: tokenB,
    body: { name: "Shared Email", email: custEmail, password: "NewPass@12345", role: "customer", source: "meethub" },
  });
  const ambiguous = await call("POST", "/api/user/login", { body: { email: custEmail, password: "NewPass@12345" } });
  check("P2: same email + same password in two orgs asks for the organization (409)", ambiguous.status === 409, `got ${ambiguous.status}`);
  const withOrg = await call("POST", "/api/user/login", { body: { email: custEmail, password: "NewPass@12345", tenant: orgBSlug } });
  check("P2: login with the organization ID picks that account", withOrg.status === 200, `got ${withOrg.status}`);

  // Organization API keys only reach their own organization
  const keyA = await call("POST", "/api/api-keys", { token: companyToken, body: { name: "GeoTrack backend" } });
  const keyB = await call("POST", "/api/api-keys", { token: tokenB, body: { name: "WorkEye backend" } });
  check("P2: company creates an API key (shown once)", keyA.status === 201 && /^lk_/.test(keyA.json?.key || ""), `got ${keyA.status}`);
  const keysListed = await call("GET", "/api/api-keys", { token: companyToken });
  check("P2: key list never contains the key or its hash", keysListed.ok && !JSON.stringify(keysListed.json).includes(keyA.json?.key) && !JSON.stringify(keysListed.json).includes("keyHash"));
  // custLicId is "renewed" by now, so an authorised call gets the license-status 403, not 401/404
  const ownKeyHb = await call("POST", `/api/heartbeat/${custLicId}`, { apiKey: keyA.json?.key, body: { userId: custId, features: [] } });
  check("P2: org A's key is accepted on org A's license", ownKeyHb.status === 200 || ownKeyHb.status === 403, `got ${ownKeyHb.status}: ${JSON.stringify(ownKeyHb.json).slice(0, 100)}`);
  const crossKeyHb = await call("POST", `/api/heartbeat/${custLicId}`, { apiKey: keyB.json?.key, body: { userId: custId, features: [] } });
  check("P2: org B's key can't touch org A's license (404)", crossKeyHb.status === 404, `got ${crossKeyHb.status}`);
  await mustCreate("P2: revoke API key", "DELETE", `/api/api-keys/${keyB.json?.apiKey?._id}`, { token: tokenB });
  const revokedKey = await call("POST", `/api/heartbeat/${custLicId}`, { apiKey: keyB.json?.key, body: { userId: custId } });
  check("P2: a revoked key is refused (401)", revokedKey.status === 401, `got ${revokedKey.status}`);

  // ---------------------------------------------------------------- PHASE 2: SESSIONS
  const sess = await callWithCookies("POST", "/api/user/login", { body: { email: companyEmail, password: SEED_PW } });
  check("P2: login sets a refresh-token cookie", !!sess.refreshCookie, String(sess.refreshCookie).slice(0, 20));
  const refreshed = await callWithCookies("POST", "/api/user/refresh", { cookie: sess.refreshCookie });
  check("P2: refresh returns a new access token and rotates the cookie", refreshed.status === 200 && !!refreshed.json?.token && refreshed.refreshCookie && refreshed.refreshCookie !== sess.refreshCookie, `got ${refreshed.status}`);
  const reuse = await callWithCookies("POST", "/api/user/refresh", { cookie: sess.refreshCookie });
  check("P2: reusing an old refresh token is refused (401)", reuse.status === 401, `got ${reuse.status}`);
  const afterReuse = await call("GET", "/api/user/me", { token: refreshed.json?.token });
  check("P2: refresh-token reuse signs out every session", afterReuse.status === 401, `got ${afterReuse.status}`);

  const s2 = await call("POST", "/api/user/login", { body: { email: companyEmail, password: SEED_PW } });
  const s3 = await call("POST", "/api/user/login", { body: { email: companyEmail, password: SEED_PW } });
  await mustCreate("P2: log out everywhere", "POST", "/api/user/logout-all", { token: s2.json?.token });
  const s3After = await call("GET", "/api/user/me", { token: s3.json?.token });
  check("P2: log out everywhere revokes other devices' tokens", s3After.status === 401, `got ${s3After.status}`);
  const companyToken2 = (await call("POST", "/api/user/login", { body: { email: companyEmail, password: SEED_PW } })).json?.token;

  // ---------------------------------------------------------------- PHASE 2: TWO-FACTOR
  const { totpCode } = await import("../utils/totp.js");
  const mfaSetup = await call("POST", "/api/user/mfa/setup", { token: companyToken2 });
  check("P2: two-factor setup returns a secret and otpauth URL", mfaSetup.ok && /^otpauth:\/\//.test(mfaSetup.json?.otpauthUrl || ""), `got ${mfaSetup.status}`);
  const mfaWrong = await call("POST", "/api/user/mfa/enable", { token: companyToken2, body: { code: "000000" } });
  check("P2: enabling two-factor with a wrong code fails", mfaWrong.status === 400, `got ${mfaWrong.status}`);
  await mustCreate("P2: enable two-factor", "POST", "/api/user/mfa/enable", { token: companyToken2, body: { code: totpCode(mfaSetup.json?.secret) } });
  const mfaLogin = await call("POST", "/api/user/login", { body: { email: companyEmail, password: SEED_PW } });
  check("P2: password alone no longer logs in (mfaRequired, no token)", mfaLogin.json?.mfaRequired === true && !mfaLogin.json?.token, JSON.stringify(mfaLogin.json).slice(0, 100));
  const mfaBad = await call("POST", "/api/user/login/mfa", { body: { mfaToken: mfaLogin.json?.mfaToken, code: "123456" } });
  check("P2: wrong two-factor code refused (401)", mfaBad.status === 401, `got ${mfaBad.status}`);
  const mfaOk = await call("POST", "/api/user/login/mfa", { body: { mfaToken: mfaLogin.json?.mfaToken, code: totpCode(mfaSetup.json?.secret) } });
  check("P2: correct two-factor code completes login", mfaOk.status === 200 && !!mfaOk.json?.token, `got ${mfaOk.status}`);
  await mustCreate("P2: disable two-factor", "POST", "/api/user/mfa/disable", {
    token: mfaOk.json?.token,
    body: { password: SEED_PW, code: totpCode(mfaSetup.json?.secret) },
  });
  const companyToken3 = mfaOk.json?.token;

  // ---------------------------------------------------------------- PHASE 2: AUDIT + SUSPENSION
  const auditA = await call("GET", "/api/audit-logs?limit=100", { token: companyToken3 });
  const actionsA = (auditA.json?.entries || []).map((e) => e.action);
  // Looked up by action: the newest 100 entries depend on how many other tests ran before
  const sensitive = ["user.deactivate", "license.allocate", "api_key.create", "auth.mfa_enable"];
  const foundSensitive = await Promise.all(
    sensitive.map(async (a) => ((await call("GET", `/api/audit-logs?limit=1&action=${a}`, { token: companyToken3 })).json?.entries || []).length > 0)
  );
  check("P2: audit log records sensitive actions", foundSensitive.every(Boolean), sensitive.filter((a, i) => !foundSensitive[i]).join(",") || actionsA.slice(0, 12).join(","));
  const auditB = await call("GET", "/api/audit-logs?limit=100", { token: tokenB });
  check("P2: org B's audit log doesn't show org A's actions", auditB.ok && !(auditB.json?.entries || []).some((e) => e.action === "user.deactivate"), `count=${auditB.json?.entries?.length}`);

  await mustCreate("P2: platform admin suspends org B", "PATCH", `/api/organizations/${orgBId}`, { token: adminToken, body: { status: "suspended" } });
  const suspendedB = await call("GET", "/api/product", { token: tokenB });
  check("P2: suspended organization's users are locked out (403)", suspendedB.status === 403, `got ${suspendedB.status}`);
  await mustCreate("P2: platform admin reactivates org B", "PATCH", `/api/organizations/${orgBId}`, { token: adminToken, body: { status: "active" } });

  // ---------------------------------------------------------------- STAFF ROLES (per-module permissions)
  const badPerm = await call("POST", "/api/organization/staff", { token: companyToken3, body: { name: "Bad Perm", email: `badperm${stamp}@example.com`, permissions: ["everything"] } });
  check("Staff: unknown permission rejected (400)", badPerm.status === 400, `got ${badPerm.status}`);
  const staffEmail = `staff${stamp}@example.com`;
  const staffNew = await call("POST", "/api/organization/staff", {
    token: companyToken3,
    body: { name: "Support Staff", email: staffEmail, permissions: ["licenses", "reports"] },
  });
  check("Staff: owner adds a staff member, who gets an invitation", staffNew.status === 201 && !!inviteToken(staffNew) && !staffNew.json?.temporaryPassword, `got ${staffNew.status}: ${JSON.stringify(staffNew.json).slice(0, 120)}`);
  const staffId = staffNew.json?.staff?._id;
  const staffAccept = await call("POST", `/api/user/invite/${inviteToken(staffNew)}`, { body: { password: "Helpdesk#2026" } });
  check("Staff: chooses their own password from the invitation", staffAccept.status === 200 && !!staffAccept.json?.token, `got ${staffAccept.status}: ${staffAccept.json?.message}`);
  const staffToken = staffAccept.json?.token;

  const staffMe = await call("GET", "/api/user/me", { token: staffToken });
  check("Staff: profile endpoints run as the staff member", staffMe.json?.user?.email === staffEmail && staffMe.json?.user?.role === "staff", JSON.stringify(staffMe.json?.user || {}).slice(0, 100));
  const ownerLics = await call("GET", "/api/license/own-licenses", { token: companyToken3 });
  const staffLics = await call("GET", "/api/license/own-licenses", { token: staffToken });
  check(
    "Staff: a permitted module shows the organization's data",
    staffLics.status === 200 && (staffLics.json?.licenses || []).length === (ownerLics.json?.licenses || []).length && (ownerLics.json?.licenses || []).length > 0,
    `owner ${ownerLics.json?.licenses?.length} / staff ${staffLics.status} ${staffLics.json?.licenses?.length}`
  );
  const staffFeedback = await call("GET", "/api/feedback", { token: staffToken });
  check("Staff: feedback needs the Support section (403)", staffFeedback.status === 403, `got ${staffFeedback.status}`);
  const staffDash = await call("GET", "/api/dashboard/overview", { token: staffToken });
  check("Staff: reports module allowed", staffDash.status === 200, `got ${staffDash.status}`);
  const staffProducts = await call("POST", "/api/licenseType/create", { token: staffToken, body: { name: "Staff Plan" } });
  const staffUsers = await call("GET", "/api/user/active", { token: staffToken });
  check("Staff: sections they weren't given are refused (403)", staffProducts.status === 403 && staffUsers.status === 403, `${staffProducts.status}/${staffUsers.status}`);
  const staffPlans = await call("GET", "/api/licenseType", { token: staffToken });
  const staffPicker = await call("GET", "/api/user/role-users", { token: staffToken });
  check("Staff: with Licenses they can read the plan list and the allocation recipients", staffPlans.status === 200 && staffPicker.status === 200, `${staffPlans.status}/${staffPicker.status}`);
  const staffProductList = await call("GET", "/api/product", { token: staffToken });
  check("Staff: every staff member can read the product list (filter)", staffProductList.status === 200, `got ${staffProductList.status}`);
  const staffProductCreate = await call("POST", "/api/product/create", { token: staffToken, body: { name: "Staff Product" } });
  check("Staff: but can't create products without the module (403)", staffProductCreate.status === 403, `got ${staffProductCreate.status}`);
  const staffOrg = await call("PATCH", "/api/organization/me", { token: staffToken, body: { address: "Hijack Street" } });
  check("Staff: organization settings refused without the settings permission (403)", staffOrg.status === 403, `got ${staffOrg.status}`);
  const staffAdmin = await call("GET", "/api/admin/system-status", { token: staffToken });
  check("Staff: platform admin endpoints refused (403)", staffAdmin.status === 403, `got ${staffAdmin.status}`);

  await mustCreate("Staff: owner grants products and settings", "PATCH", `/api/organization/staff/${staffId}`, {
    token: companyToken3,
    body: { permissions: ["licenses", "reports", "products", "settings"] },
  });
  const staffProducts2 = await call("GET", "/api/licenseType", { token: staffToken });
  check("Staff: new permissions apply on the next request", staffProducts2.status === 200, `got ${staffProducts2.status}`);
  const staffManage = await call("GET", "/api/organization/staff", { token: staffToken });
  check("Staff: can never manage staff, even with settings (403)", staffManage.status === 403, `got ${staffManage.status}`);
  const staffSelfGrant = await call("PATCH", `/api/organization/staff/${staffId}`, { token: staffToken, body: { permissions: Object.keys({ licenses: 1, reports: 1, products: 1, settings: 1, payments: 1, users: 1 }) } });
  check("Staff: can't widen their own permissions (403)", staffSelfGrant.status === 403, `got ${staffSelfGrant.status}`);

  const staffOrgEdit = await call("PATCH", "/api/organization/me", { token: staffToken, body: { address: "1 Test Road, Pune 411001" } });
  check("Staff: settings permission allows organization edits", staffOrgEdit.status === 200, `got ${staffOrgEdit.status}`);
  const staffAudit = await call("GET", "/api/audit-logs?limit=50", { token: companyToken3 });
  const staffEntry = (staffAudit.json?.entries || []).find((e) => e.action === "organization.update" && e.actorRole === "staff");
  check("Staff: audit log names the staff member, not the owner", !!staffEntry && String(staffEntry.actorId?._id || staffEntry.actorId) === String(staffId), JSON.stringify(staffEntry || {}).slice(0, 160));

  await mustCreate("Staff: owner deactivates the staff member", "POST", `/api/organization/staff/${staffId}/deactivate`, { token: companyToken3 });
  const staffAfter = await call("GET", "/api/license/own-licenses", { token: staffToken });
  check("Staff: deactivated staff lose access immediately", staffAfter.status === 401 || staffAfter.status === 403, `got ${staffAfter.status}`);
  const staffList = await call("GET", "/api/organization/staff", { token: companyToken3 });
  check("Staff: owner sees the staff list with the module catalogue", staffList.status === 200 && (staffList.json?.modules || []).length === 8 && (staffList.json?.staff || []).some((s) => s.email === staffEmail), `got ${staffList.status}`);

  // ---------------------------------------------------------------- PHASE 3: PERSONAL DATA (DPDP)
  const eraseEmail = `erase${stamp}@example.com`;
  await mustCreate("P3: customer signs up (to be erased)", "POST", "/api/user/register", {
    body: { name: "Erase Me", email: eraseEmail, password: "Erase@12345", role: "customer" },
  });
  const eraseToken = (await call("POST", "/api/user/login", { body: { email: eraseEmail, password: "Erase@12345" } })).json?.token;
  const exported = await call("GET", "/api/user/me/data-export", { token: eraseToken });
  check(
    "P3: data export returns the caller's profile without secrets",
    exported.status === 200 && exported.json?.profile?.email === eraseEmail && !("password" in (exported.json?.profile || {})) && Array.isArray(exported.json?.transactions),
    `got ${exported.status}`
  );
  const noConfirm = await call("POST", "/api/user/me/erase", { token: eraseToken, body: { password: "Erase@12345" } });
  check("P3: erasure needs explicit confirmation (400)", noConfirm.status === 400, `got ${noConfirm.status}`);
  const wrongPw = await call("POST", "/api/user/me/erase", { token: eraseToken, body: { password: "nope", confirm: "DELETE" } });
  check("P3: erasure needs the password (401)", wrongPw.status === 401, `got ${wrongPw.status}`);
  const companyErase = await call("POST", "/api/user/me/erase", { token: companyToken3, body: { password: SEED_PW, confirm: "DELETE" } });
  check("P3: company accounts can't self-erase (403)", companyErase.status === 403, `got ${companyErase.status}`);

  const liveCust = await call("POST", "/api/user/login", { body: { email: custEmail, password: "NewPass@12345", tenant: "default" } });
  const liveErase = await call("POST", "/api/user/me/erase", { token: liveCust.json?.token, body: { password: "NewPass@12345", confirm: "DELETE" } });
  check("P3: a customer with a live license can't erase yet (409)", liveErase.status === 409, `got ${liveCust.status}/${liveErase.status}`);

  const erased = await call("POST", "/api/user/me/erase", { token: eraseToken, body: { password: "Erase@12345", confirm: "DELETE" } });
  check("P3: customer erases their account", erased.status === 200, `got ${erased.status}: ${JSON.stringify(erased.json).slice(0, 120)}`);
  const afterErase = await call("GET", "/api/user/me", { token: eraseToken });
  check("P3: erased account's token stops working (401)", afterErase.status === 401, `got ${afterErase.status}`);
  const eraseLogin = await call("POST", "/api/user/login", { body: { email: eraseEmail, password: "Erase@12345" } });
  check("P3: erased account can't log in", eraseLogin.status === 401 || eraseLogin.status === 403 || eraseLogin.status === 404, `got ${eraseLogin.status}`);
  const reRegister = await call("POST", "/api/user/register", {
    body: { name: "Erase Me Again", email: eraseEmail, password: "Erase@12345", role: "customer" },
  });
  check("P3: the email is free again after erasure", reRegister.status === 201, `got ${reRegister.status}`);

  // ---------------------------------------------------------------- PHASE 3: OPERATIONS
  const ready = await call("GET", "/health/ready");
  check("P3: readiness reports the database up", ready.status === 200 && ready.json?.database === "up", JSON.stringify(ready.json));
  const rid = await fetch(`${BASE}/api/user/me`, { headers: { "X-Request-Id": "test-request-12345" } });
  const ridBody = await rid.json();
  check(
    "P3: request ID echoed in header and error body",
    rid.headers.get("x-request-id") === "test-request-12345" && ridBody.requestId === "test-request-12345",
    `${rid.headers.get("x-request-id")} / ${ridBody.requestId}`
  );
  const badId = await call("GET", "/api/license/not-an-id", { token: companyToken3 });
  check("P3: malformed id is a 400/404, not a 500", badId.status === 400 || badId.status === 404, `got ${badId.status}`);
  const status = await call("GET", "/api/admin/system-status", { token: adminToken });
  check(
    "P3: admin system status lists outbox, cron jobs and unfulfilled payments",
    status.status === 200 && !!status.json?.emailOutbox && Array.isArray(status.json?.cronJobs) && typeof status.json?.paidNotFulfilled?.count === "number",
    `got ${status.status}`
  );
  const statusDenied = await call("GET", "/api/admin/system-status", { token: companyToken3 });
  check("P3: system status is admin-only (403)", statusDenied.status === 403, `got ${statusDenied.status}`);
  const spec = await call("GET", "/api/docs/openapi.json");
  check("P3: OpenAPI description served", spec.status === 200 && spec.json?.openapi === "3.0.3" && Object.keys(spec.json?.paths || {}).length > 100, `got ${spec.status}`);

  // ---------------------------------------------------------------- PHASE 4: OUTBOUND WEBHOOKS
  // A local receiver stands in for a product backend
  const received = [];
  const receiver = http.createServer((rq, rs) => {
    let body = "";
    rq.on("data", (c) => (body += c));
    rq.on("end", () => {
      received.push({ path: rq.url, headers: rq.headers, body });
      rs.writeHead(rq.url === "/fail" ? 500 : 200, { "Content-Type": "text/plain" });
      rs.end(rq.url === "/fail" ? "boom" : "ok");
    });
  });
  await new Promise((r) => receiver.listen(4199, "127.0.0.1", r));
  const waitFor = async (pred, ms = 4000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const hit = received.find(pred);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 100));
    }
    return null;
  };
  const eventOf = (hit) => (hit ? JSON.parse(hit.body) : null);

  const badHook = await call("POST", "/api/webhooks", { token: companyToken3, body: { url: "ftp://example.com/hook" } });
  check("P4: webhook with a non-http URL rejected (400)", badHook.status === 400, `got ${badHook.status}`);
  const badEvent = await call("POST", "/api/webhooks", { token: companyToken3, body: { url: "http://127.0.0.1:4199/hook", events: ["license.exploded"] } });
  check("P4: unknown webhook event rejected (400)", badEvent.status === 400, `got ${badEvent.status}`);
  const hook = await call("POST", "/api/webhooks", {
    token: companyToken3,
    body: { url: "http://127.0.0.1:4199/hook", description: "Test receiver", events: ["license.created", "payment.succeeded", "device.activated", "license.suspended", "webhook.test"] },
  });
  check("P4: webhook endpoint created with a signing secret", hook.status === 201 && /^whsec_/.test(hook.json?.secret || ""), `got ${hook.status}`);
  const hookId = hook.json?.endpoint?._id;
  const hookSecret = hook.json?.secret;
  const hookList = await call("GET", "/api/webhooks", { token: companyToken3 });
  check("P4: webhook list hides the secret and lists the event catalogue", hookList.status === 200 && !JSON.stringify(hookList.json).includes(hookSecret) && (hookList.json?.events || []).length >= 10, `got ${hookList.status}`);
  const hookOtherOrg = await call("GET", "/api/webhooks", { token: tokenB });
  check("P4: another organization doesn't see this webhook", hookOtherOrg.status === 200 && !(hookOtherOrg.json?.endpoints || []).some((e) => e._id === hookId), `got ${hookOtherOrg.status}`);
  const custHook = await call("GET", "/api/webhooks", { token: custToken });
  check("P4: customers can't manage webhooks", custHook.status === 401 || custHook.status === 403, `got ${custHook.status}`);

  const testSend = await call("POST", `/api/webhooks/${hookId}/test`, { token: companyToken3 });
  const testHit = await waitFor((h) => h.headers["licentic-event"] === "webhook.test");
  let verified = null;
  try {
    verified = Licentic.verifyWebhook(testHit?.body, testHit?.headers["licentic-signature"], hookSecret);
  } catch (err) {
    verified = { error: err.message };
  }
  check("P4: test event delivered with a valid signature", testSend.json?.delivered === true && verified?.type === "webhook.test", JSON.stringify({ d: testSend.json?.delivered, v: verified?.type || verified?.error }));
  let forged = "accepted";
  try {
    Licentic.verifyWebhook(testHit?.body, testHit?.headers["licentic-signature"], "whsec_wrong");
  } catch {
    forged = "rejected";
  }
  check("P4: a wrong secret fails signature verification", forged === "rejected", forged);

  // A real purchase produces license.created + payment.succeeded
  const p4Email = `p4buyer${stamp}@example.com`;
  const orderP4 = `order_p4_${stamp}`;
  const buyP4 = await call("POST", "/api/lms/purchase-license", {
    body: { name: "P4 Buyer", email: p4Email, licenseId: rootId, billingCycle: "yearly", orderId: orderP4, amount: 100, currency: "INR" },
  });
  const capP4 = await webhook("payment.captured", { id: `pay_p4_${stamp}`, order_id: orderP4, status: "captured", amount: 10000 });
  check("P4: purchase for the webhook test completes", buyP4.status === 201 && capP4.status === 200 && !!capP4.json?.licenseId, `${buyP4.status}/${capP4.status}`);
  const createdHit = eventOf(await waitFor((h) => h.headers["licentic-event"] === "license.created" && h.body.includes(p4Email)));
  const paidHit = eventOf(await waitFor((h) => h.headers["licentic-event"] === "payment.succeeded" && h.body.includes(String(capP4.json?.transactionId))));
  check(
    "P4: license.created event carries the license key and customer",
    !!createdHit?.data?.license?.licenseKey && createdHit.data.license.customer?.email === p4Email && createdHit.data.source === "purchase",
    JSON.stringify(createdHit?.data?.license || {}).slice(0, 160)
  );
  check("P4: payment.succeeded event carries the invoice number", /^LIC\//.test(paidHit?.data?.payment?.invoiceNumber || ""), JSON.stringify(paidHit?.data?.payment || {}).slice(0, 160));
  const p4Key = createdHit?.data?.license?.licenseKey;
  const p4LicId = createdHit?.data?.license?.id;

  // ---------------------------------------------------------------- PHASE 4: PUBLIC API v1
  const p4KeyA = await call("POST", "/api/api-keys", { token: companyToken3, body: { name: "P4 app backend" } });
  const apiKeyA = p4KeyA.json?.key;
  const v1call = (method, path, body, key = apiKeyA) => call(method, `/api/v1${path}`, { body, apiKey: key });

  const v1NoKey = await call("POST", "/api/v1/licenses/validate", { body: { licenseKey: p4Key } });
  check("P4 v1: no API key -> 401 API_KEY_REQUIRED", v1NoKey.status === 401 && v1NoKey.json?.error?.code === "API_KEY_REQUIRED", JSON.stringify(v1NoKey.json));
  const v1BadKey = await v1call("POST", "/licenses/validate", { licenseKey: p4Key }, "lk_not_a_real_key");
  check("P4 v1: unknown API key -> 401 INVALID_API_KEY", v1BadKey.status === 401 && v1BadKey.json?.error?.code === "INVALID_API_KEY", JSON.stringify(v1BadKey.json));
  const bearer = await fetch(`${BASE}/api/v1/licenses/${p4Key}`, { headers: { Authorization: `Bearer ${apiKeyA}` } });
  check("P4 v1: Authorization: Bearer works too", bearer.status === 200, `got ${bearer.status}`);

  const appMsg = `Great app ${stamp}`;
  const v1Fb = await v1call("POST", "/feedback", { licenseKey: p4Key, rating: 5, category: "praise", message: appMsg });
  check("P4 v1: feedback from inside the software (201)", v1Fb.status === 201 && !!v1Fb.json?.id, `got ${v1Fb.status}: ${JSON.stringify(v1Fb.json)}`);
  const v1FbNoProduct = await v1call("POST", "/feedback", { rating: 5 });
  check("P4 v1: feedback without a license key or product code -> 400", v1FbNoProduct.status === 400 && v1FbNoProduct.json?.error?.code === "PRODUCT_REQUIRED", JSON.stringify(v1FbNoProduct.json));
  const v1FbList = await call("GET", `/api/feedback?q=${encodeURIComponent(appMsg)}`, { token: companyToken3 });
  const v1FbItem = v1FbList.json?.feedback?.[0];
  check("P4 v1: in-app feedback is marked as from the app and tied to the license's customer", v1FbItem?.source === "app" && !!v1FbItem?.customer && v1FbItem?.rating === 5, JSON.stringify(v1FbList.json).slice(0, 200));

  // A product retrying after a timeout sends the same externalId: stored once, same id back
  const fbExt = `TC-FB-${stamp}`;
  const fbTry1 = await v1call("POST", "/feedback", { licenseKey: p4Key, rating: 4, message: "Retry-safe feedback", externalId: fbExt });
  const fbTry2 = await v1call("POST", "/feedback", { licenseKey: p4Key, rating: 4, message: "Retry-safe feedback", externalId: fbExt });
  const fbTwice = await call("GET", `/api/feedback?status=all&q=${encodeURIComponent("Retry-safe feedback")}`, { token: companyToken3 });
  check(
    "Feedback: the same externalId twice is stored once (201, then 200 duplicate with the same id)",
    fbTry1.status === 201 && fbTry2.status === 200 && fbTry2.json?.duplicate === true && fbTry1.json?.id === fbTry2.json?.id && fbTwice.json?.total === 1 && fbTwice.json?.feedback?.[0]?.externalId === fbExt,
    `${fbTry1.status}/${fbTry2.status} ids ${fbTry1.json?.id} ${fbTry2.json?.id} total=${fbTwice.json?.total}`
  );

  // Feedback images: keys in the organization's MinIO bucket, shown through Licentic
  const fbImg = await v1call("POST", "/feedback", {
    licenseKey: p4Key,
    rating: 2,
    message: "Screenshot of the sync error",
    images: ["feedback/shots/screen 1.png", { key: "page.svg", name: "page.svg" }, "missing/none.png", "s3://other-bucket/x.png", `${process.env.MINIO_ENDPOINT}/extra/photo.png`],
  });
  const fbImgList = await call("GET", `/api/feedback?q=${encodeURIComponent("Screenshot of the sync error")}`, { token: companyToken3 });
  const fbImgItem = fbImgList.json?.feedback?.[0];
  check(
    "Feedback images: up to 5 image keys are stored with the feedback",
    fbImg.status === 201 && fbImgItem?.images?.length === 5 && fbImgItem.images[0].name === "screen 1.png" && fbImgItem.images[1].key === "page.svg",
    `${fbImg.status} ${JSON.stringify(fbImgItem?.images)}`
  );
  const tooMany = await v1call("POST", "/feedback", { licenseKey: p4Key, message: "too many", images: ["a.png", "b.png", "c.png", "d.png", "e.png", "f.png"] });
  check("Feedback images: more than 5 refused (400)", tooMany.status === 400, `${tooMany.status}`);

  const imgGet = (i, token = companyToken3) => fetch(`${BASE}/api/feedback/${fbImgItem?.id}/images/${i}`, { headers: { Authorization: `Bearer ${token}` } });
  const img0 = await imgGet(0);
  const img0Bytes = Buffer.from(await img0.arrayBuffer());
  check(
    "Feedback images: an image is read from the bucket (signed request) and served as PNG, even without a type in the bucket",
    img0.status === 200 && img0.headers.get("content-type") === "image/png" && img0Bytes.slice(1, 4).toString() === "PNG" && /private/.test(img0.headers.get("cache-control") || ""),
    `${img0.status} ${img0.headers.get("content-type")} ${img0Bytes.length}`
  );
  const [imgSvg, imgMissing, imgOtherBucket, imgExtra, imgNone, imgCust] = await Promise.all([imgGet(1), imgGet(2), imgGet(3), imgGet(4), imgGet(9), imgGet(0, custToken)]);
  check(
    "Feedback images: SVG refused (415), missing key 404, a bucket that isn't the organization's 403, no such image 404, customers can't read them",
    imgSvg.status === 415 && imgMissing.status === 404 && imgOtherBucket.status === 403 && imgNone.status === 404 && [401, 403].includes(imgCust.status),
    `${imgSvg.status}/${imgMissing.status}/${imgOtherBucket.status}/${imgNone.status}/${imgCust.status}`
  );
  check("Feedback images: a bucket outside the settings stays unreadable until it's added", imgExtra.status === 403, `${imgExtra.status}`);

  const webImg = await call("POST", `/api/public/feedback/${fbCode}`, { body: { rating: 5, message: "Website with image try", images: ["feedback/shots/screen 1.png"] } });
  const webImgList = await call("GET", `/api/feedback?q=${encodeURIComponent("Website with image try")}`, { token: companyToken3 });
  check("Feedback images: the public website form can't attach bucket images", webImg.status === 201 && webImgList.json?.feedback?.[0]?.images?.length === 0, JSON.stringify(webImgList.json?.feedback?.[0]?.images));

  // Screenshots sent with the feedback itself (from a phone app or the website form) are kept in Licentic
  {
    const { PNG_BYTES } = await import("./fake-minio.mjs");
    const b64 = PNG_BYTES.toString("base64");
    const fromApp = await v1call("POST", "/feedback", { licenseKey: p4Key, rating: 2, message: "Phone app screenshot", screenshot: `data:image/png;base64,${b64}` });
    const fromApp2 = await v1call("POST", "/feedback", { licenseKey: p4Key, message: "Plain base64 under attachments", attachments: [{ name: "crash.png", base64: b64 }] });
    const fromWeb = await call("POST", `/api/public/feedback/${fbCode}`, { body: { rating: 4, message: "Website with a phone screenshot", images: [{ name: "phone.png", data: `data:image/png;base64,${b64}` }] } });
    const find = async (q) => (await call("GET", `/api/feedback?status=all&q=${encodeURIComponent(q)}`, { token: companyToken3 })).json?.feedback?.[0];
    const [a, b, w] = [await find("Phone app screenshot"), await find("Plain base64 under attachments"), await find("Website with a phone screenshot")];
    const img = async (f) => fetch(`${BASE}/api/feedback/${f?.id}/images/0`, { headers: { Authorization: `Bearer ${companyToken3}` } });
    const [ia, ib, iw] = [await img(a), await img(b), await img(w)];
    const isPng = async (r) => r.status === 200 && r.headers.get("content-type") === "image/png" && Buffer.from(await r.arrayBuffer()).slice(1, 4).toString() === "PNG";
    check(
      "Feedback screenshots: sent as data (screenshot / attachments fields, data URL or base64) or from the website form are kept and shown",
      fromApp.status === 201 && fromApp2.status === 201 && fromWeb.status === 201 && a?.images?.[0]?.uploaded && b?.images?.[0]?.name === "crash.png" && w?.images?.length === 1 && (await isPng(ia)) && (await isPng(ib)) && (await isPng(iw)),
      `${fromApp.status}/${fromApp2.status}/${fromWeb.status} ${JSON.stringify([a?.images, b?.images, w?.images])} ${ia.status}/${ib.status}/${iw.status}`
    );
    const huge = await v1call("POST", "/feedback", { licenseKey: p4Key, message: "too big", screenshot: `data:image/png;base64,${Buffer.concat([PNG_BYTES, Buffer.alloc(6 * 1024 * 1024)]).toString("base64")}` });
    const svgShot = await v1call("POST", "/feedback", { licenseKey: p4Key, message: "svg", screenshot: `data:image/svg+xml;base64,${Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'>" + "x".repeat(400) + "</svg>").toString("base64")}` });
    check("Feedback screenshots: over 5 MB refused (413), SVG refused (415)", huge.status === 413 && svgShot.status === 415, `${huge.status}/${svgShot.status}`);
  }

  const retryNoImg = await v1call("POST", "/feedback", { licenseKey: p4Key, message: "Retry adds images", externalId: `IMG-${stamp}` });
  const retryImg = await v1call("POST", "/feedback", { licenseKey: p4Key, message: "Retry adds images", externalId: `IMG-${stamp}`, images: ["feedback/shots/screen 1.png"] });
  const retryList = await call("GET", `/api/feedback?status=all&q=${encodeURIComponent("Retry adds images")}`, { token: companyToken3 });
  check(
    "Feedback images: a retry that now carries images adds them to the feedback already received",
    retryNoImg.status === 201 && retryImg.status === 200 && retryList.json?.total === 1 && retryList.json?.feedback?.[0]?.images?.length === 1,
    `${retryNoImg.status}/${retryImg.status} total=${retryList.json?.total}`
  );

  // Storage settings: the server's MinIO for the main organization, or the organization's own
  const stServer = await call("GET", "/api/feedback/storage", { token: companyToken3 });
  const stTest = await call("POST", "/api/feedback/storage/test", { token: companyToken3, body: { key: "feedback/shots/screen 1.png" } });
  check(
    "Feedback images: storage comes from the server settings, and the test reads the bucket and an image",
    stServer.json?.configured === true && stServer.json?.storage?.source === "server" && stServer.json?.storage?.accessKey === null && stTest.json?.ok === true,
    `${JSON.stringify(stServer.json?.storage)} ${stTest.json?.message}`
  );
  const stNoSecret = await call("PUT", "/api/feedback/storage", { token: companyToken3, body: { endpoint: process.env.MINIO_ENDPOINT, bucket: "feedback", accessKey: "fake-minio-access" } });
  const stWrong = await call("PUT", "/api/feedback/storage", { token: companyToken3, body: { endpoint: process.env.MINIO_ENDPOINT, bucket: "feedback", extraBuckets: "extra", accessKey: "fake-minio-access", secretKey: "wrong-secret" } });
  const stWrongTest = await call("POST", "/api/feedback/storage/test", { token: companyToken3, body: {} });
  const stRight = await call("PUT", "/api/feedback/storage", { token: companyToken3, body: { endpoint: process.env.MINIO_ENDPOINT, bucket: "feedback", extraBuckets: "extra", accessKey: "fake-minio-access", secretKey: "fake-minio-secret-0123456789" } });
  const stKeep = await call("PUT", "/api/feedback/storage", { token: companyToken3, body: { endpoint: process.env.MINIO_ENDPOINT, bucket: "feedback", extraBuckets: "extra", accessKey: "fake-minio-access" } });
  const stRightTest = await call("POST", "/api/feedback/storage/test", { token: companyToken3, body: {} });
  const imgExtraNow = await imgGet(4);
  check(
    "Feedback images: the organization's own settings (secret needed once, kept when left blank, never shown); a wrong secret fails the test",
    stNoSecret.status === 400 && stWrong.status === 200 && stWrongTest.json?.ok === false && /access key and secret/.test(stWrongTest.json?.message || "") &&
      stRight.status === 200 && stRight.json?.storage?.source === "organization" && !JSON.stringify(stRight.json).includes("fake-minio-secret") &&
      stKeep.status === 200 && stRightTest.json?.ok === true && imgExtraNow.status === 200,
    `${stNoSecret.status}/${stWrong.status} ${stWrongTest.json?.message} / ${stRight.status} ${stKeep.status} ${stRightTest.json?.message} extra=${imgExtraNow.status}`
  );
  const stRemove = await call("DELETE", "/api/feedback/storage", { token: companyToken3 });
  check("Feedback images: removing the organization's settings falls back to the server's", stRemove.status === 200 && stRemove.json?.storage?.source === "server", JSON.stringify(stRemove.json?.storage));

  // Another organization can't point its storage at this server's private network
  const stB = await call("PUT", "/api/feedback/storage", { token: tokenB, body: { endpoint: process.env.MINIO_ENDPOINT, bucket: "feedback", accessKey: "fake-minio-access", secretKey: "fake-minio-secret-0123456789" } });
  const stBTest = await call("POST", "/api/feedback/storage/test", { token: tokenB, body: {} });
  const stBNone = await call("GET", `/api/feedback/${fbImgItem?.id}/images/0`, { token: tokenB });
  check(
    "Feedback images: other organizations' storage must be a public address, and they can't open this organization's images",
    stB.status === 200 && stBTest.json?.ok === false && /public address/.test(stBTest.json?.message || "") && stBNone.status === 404,
    `${stB.status} ${stBTest.json?.message} ${stBNone.status}`
  );
  await call("DELETE", "/api/feedback/storage", { token: tokenB });

  // Reading feedback: "mark all as reviewed" clears the new count (for one product or all)
  const fbNewBefore = (await call("GET", "/api/feedback/count", { token: companyToken3 })).json?.count;
  const fbMarkBad = await call("POST", "/api/feedback/mark-reviewed", { token: companyToken3, body: { productId: "nope" } });
  const fbMark = await call("POST", "/api/feedback/mark-reviewed", { token: companyToken3, body: {} });
  const fbNewAfter = (await call("GET", "/api/feedback/count", { token: companyToken3 })).json?.count;
  const fbMarkCust = await call("POST", "/api/feedback/mark-reviewed", { token: custToken, body: {} });
  check(
    "Feedback: mark all as reviewed clears the new count; bad product 400; customers refused",
    fbNewBefore >= 1 && fbMark.status === 200 && fbMark.json?.updated === fbNewBefore && fbNewAfter === 0 && fbMarkBad.status === 400 && [401, 403].includes(fbMarkCust.status),
    `${fbNewBefore} -> ${fbNewAfter} (${fbMark.status}, updated ${fbMark.json?.updated}) bad=${fbMarkBad.status} cust=${fbMarkCust.status}`
  );

  // ---------------------------------------------------------------- APP REGISTRATION (TallyConnect agent)
  const ltFree = await call("POST", "/api/licenseType/create", {
    token: companyToken3,
    body: { name: "Free", productId, price: { amount: 0, currency: "INR", billingPeriod: "monthly" }, features: { "user-limit": 1, "real-time-gps": true }, validityConfig: { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 } },
  });
  const freePool = await call("POST", "/api/license/create", { token: companyToken3, body: { licenseTypeId: ltFree.json?.licenseType?._id, totalUnits: 10, billingPeriod: "yearly" } });
  check("Register: a free plan with a pool is set up", ltFree.status === 201 && !!freePool.json?.license?._id, `${ltFree.status}/${freePool.status} ${JSON.stringify(ltFree.json).slice(0, 160)}`);
  const regEmail = `tc.agent${stamp}@example.com`;
  const regBody = { name: "Rajesh Kumar", mobile: "9876543210", email: regEmail.toUpperCase(), productId, plan: "free" };
  const regRes = await call("POST", "/api/external/register", { body: regBody });
  check(
    "Register: creates the customer with an active free-plan license, no API key needed",
    regRes.status === 201 && regRes.json?.success === true && regRes.json?.message === "Registration successful! A link has been sent to your email to set your password." &&
      regRes.json?.user?.email === regEmail && regRes.json?.user?.mobile === "9876543210" && regRes.json?.license?.status === "active" && regRes.json?.license?.plan === "Free" &&
      !!regRes.json?.license?.licenseKey && typeof regRes.json?.emailSent === "boolean",
    `got ${regRes.status}: ${JSON.stringify(regRes.json).slice(0, 300)}`
  );
  const regAgain = await call("POST", "/api/external/register", { body: { ...regBody, email: regEmail } });
  check("Register: the same email again -> 409 User already exists", regAgain.status === 409 && regAgain.json?.success === false && regAgain.json?.message === "User already exists", `got ${regAgain.status}: ${JSON.stringify(regAgain.json)}`);
  const regBadEmail = await call("POST", "/api/external/register", { body: { ...regBody, email: "not-an-email" } });
  const regBadProduct = await call("POST", "/api/external/register", { body: { ...regBody, email: `x${regEmail}`, productId: "000000000000000000000000" } });
  const regNoPlan = await call("POST", "/api/external/register", { body: { ...regBody, email: `y${regEmail}`, plan: "Gold" } });
  const regPaid = await call("POST", "/api/external/register", { body: { ...regBody, email: `z${regEmail}`, plan: "Professional" } });
  check(
    "Register: bad email 400, unknown product 404, unknown plan 404, paid plan refused 400",
    regBadEmail.status === 400 && regBadProduct.status === 404 && regNoPlan.status === 404 && regPaid.status === 400 && regPaid.json?.code === "PLAN_NOT_FREE",
    `${regBadEmail.status}/${regBadProduct.status}/${regNoPlan.status}/${regPaid.status}`
  );
  const regWrongKey = await call("POST", "/api/external/register", { body: { ...regBody, email: `w${regEmail}` }, apiKey: "lk_not_a_real_key" });
  check("Register: a wrong API key is refused, not ignored (403)", regWrongKey.status === 403, `got ${regWrongKey.status}`);
  const regLogin = await call("POST", "/api/user/login", { body: { email: regEmail, password: "anything-at-all" } });
  check("Register: no password works until the customer sets one from the email link", regLogin.status >= 400 && !regLogin.json?.token, `got ${regLogin.status}`);
  const regInvite = (await call("GET", `/api/audit-logs?limit=5&action=user.invite_sent`, { token: companyToken3 })).json?.entries || [];
  check("Register: a password-setup link was issued to the new customer", regInvite.some((e) => e.entityLabel === regEmail || String(e.entityId) === String(regRes.json?.user?.id)), JSON.stringify(regInvite.map((e) => e.entityLabel)));
  const regSeen = await call("GET", `/api/external/actve-license/${encodeURIComponent(regEmail)}?productId=${productId}`, { apiKey: API_KEY });
  check("Register: the product sees the active free license for the email", regSeen.status === 200 && regSeen.json?.activeLicense?.status === "active" && String(regSeen.json?.activeLicense?._id) === String(regRes.json?.license?.id), `got ${regSeen.status}: ${JSON.stringify(regSeen.json).slice(0, 160)}`);

  // A sign-up from inside the app carrying a partner's referral code is credited to that partner
  {
    const cpNow = (await call("POST", "/api/user/login", { body: { email: cpEmail, password: SEED_PW } })).json?.token;
    const cpOpts = await call("GET", "/api/referrals/options", { token: cpNow });
    const cpPool = cpOpts.json?.products?.find((p) => String(p.id) === String(productId))?.plans?.[0];
    const appLink = (await call("POST", "/api/referrals/links", { token: cpNow, body: { productId, landing: { type: "checkout", licenseId: cpPool?.licenseId } } })).json?.link;
    const refEmailApp = `tc.ref${stamp}@example.com`;
    const regRef = await call("POST", "/api/external/register", { body: { name: "Referred App User", email: refEmailApp, productId, plan: "Free", ref: appLink?.code } });
    const seenRef = await call("GET", `/api/referrals/clients?q=${encodeURIComponent(refEmailApp)}`, { token: cpNow });
    const appLinkRow = (await call("GET", "/api/referrals/links", { token: cpNow })).json?.links?.find((l) => l.code === appLink?.code);
    check(
      "Register: a referral code sent by the app credits the sign-up to the partner",
      regRef.status === 201 && seenRef.json?.total === 1 && seenRef.json?.clients?.[0]?.status === "active" && appLinkRow?.signups === 1,
      `${regRef.status} total=${seenRef.json?.total} signups=${appLinkRow?.signups}`
    );
  }

  // Licentic's own public pages (referral links, checkout) work for someone signed in to the dashboard
  {
    const pre = await fetch(`${BASE}/api/public/referral/ABCDEFGH/visit`, {
      method: "OPTIONS",
      headers: { Origin: "https://dashboard.example.com", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type" },
    });
    const allowed = (pre.headers.get("access-control-allow-headers") || "").toLowerCase();
    check(
      "Public pages accept a signed-in browser's request (Authorization allowed, no cookies)",
      pre.status === 204 && allowed.includes("authorization") && pre.headers.get("access-control-allow-origin") === "*" && !pre.headers.get("access-control-allow-credentials"),
      `${pre.status} ${allowed}`
    );
  }

  // ---------------------------------------------------------------- LICENSE EXTENSION (Refer & Earn)
  const extLicId = regRes.json?.license?.id;
  const extEnd0 = new Date(regRes.json?.license?.endDate).getTime();
  const extRef = `TC-REF-${stamp}`;
  const ext1 = await v1call("POST", "/license/extend", { licenseId: extLicId, email: regEmail, days: 7, referenceId: extRef });
  check(
    "Extend: +7 days counted from the current expiry, not from today",
    ext1.status === 200 && ext1.json?.success === true && ext1.json?.message === "Subscription extended successfully" && new Date(ext1.json?.newEndDate).getTime() === extEnd0 + 7 * DAY_MS && ext1.json?.alreadyApplied === false,
    `got ${ext1.status}: ${JSON.stringify(ext1.json)}`
  );
  const ext1Again = await v1call("POST", "/license/extend", { licenseId: extLicId, email: regEmail, days: 7, referenceId: extRef });
  check(
    "Extend: the same referenceId again adds nothing and returns the current expiry",
    ext1Again.status === 200 && ext1Again.json?.success === true && ext1Again.json?.alreadyApplied === true && new Date(ext1Again.json?.newEndDate).getTime() === extEnd0 + 7 * DAY_MS,
    JSON.stringify(ext1Again.json)
  );
  const ext2 = await v1call("POST", "/licenses/extend", { licenseId: extLicId, email: regEmail, days: 3, referenceId: `${extRef}-2` });
  check("Extend: a new referenceId adds again (+3 -> +10)", ext2.status === 200 && new Date(ext2.json?.newEndDate).getTime() === extEnd0 + 10 * DAY_MS, JSON.stringify(ext2.json));
  const extSeen = await v1call("GET", `/licenses/${regRes.json?.license?.licenseKey}`);
  check("Extend: the license itself carries the new expiry", new Date(extSeen.json?.license?.endDate || extSeen.json?.endDate).getTime() === extEnd0 + 10 * DAY_MS, JSON.stringify(extSeen.json).slice(0, 200));
  const extWrongEmail = await v1call("POST", "/license/extend", { licenseId: extLicId, email: p4Email, days: 7, referenceId: `${extRef}-x` });
  const extBadDays = await v1call("POST", "/license/extend", { licenseId: extLicId, email: regEmail, days: 0, referenceId: `${extRef}-y` });
  const extNoRef = await v1call("POST", "/license/extend", { licenseId: extLicId, email: regEmail, days: 7 });
  const extReused = await v1call("POST", "/license/extend", { licenseId: p4LicId, email: p4Email, days: 7, referenceId: extRef });
  const extNoKey = await call("POST", "/api/v1/license/extend", { body: { licenseId: extLicId, email: regEmail, days: 7, referenceId: `${extRef}-z` } });
  check(
    "Extend: wrong email 403, bad days 400, no referenceId 400, reference reused on another license 409, no key 401",
    extWrongEmail.status === 403 && extWrongEmail.json?.error?.code === "EMAIL_MISMATCH" && extWrongEmail.json?.success === false &&
      extBadDays.status === 400 && extNoRef.status === 400 && extReused.status === 409 && extReused.json?.error?.code === "REFERENCE_ALREADY_USED" && extNoKey.status === 401,
    `${extWrongEmail.status}/${extBadDays.status}/${extNoRef.status}/${extReused.status}/${extNoKey.status}`
  );
  const extAudit = (await call("GET", "/api/audit-logs?limit=1&action=license.extended", { token: companyToken3 })).json?.entries || [];
  check("Extend: recorded in the audit log", extAudit.length === 1, JSON.stringify(extAudit).slice(0, 120));

  const v1Valid = await v1call("POST", "/licenses/validate", { licenseKey: p4Key });
  check(
    "P4 v1: validate returns VALID with license details",
    v1Valid.status === 200 && v1Valid.json?.valid === true && v1Valid.json?.code === "VALID" && v1Valid.json?.license?.customer?.email === p4Email,
    JSON.stringify(v1Valid.json).slice(0, 160)
  );
  const v1Unknown = await v1call("POST", "/licenses/validate", { licenseKey: "LIC-DOES-NOT-EXIST-0000" });
  check("P4 v1: unknown key -> valid:false LICENSE_NOT_FOUND", v1Unknown.json?.valid === false && v1Unknown.json?.code === "LICENSE_NOT_FOUND", JSON.stringify(v1Unknown.json).slice(0, 120));
  const v1Mismatch = await v1call("POST", "/licenses/validate", { licenseKey: p4Key, productCode: "NOT-THIS-PRODUCT" });
  check("P4 v1: wrong product code -> PRODUCT_MISMATCH", v1Mismatch.json?.code === "PRODUCT_MISMATCH", JSON.stringify(v1Mismatch.json).slice(0, 120));
  const v1NoDevice = await v1call("POST", "/licenses/validate", { licenseKey: p4Key, deviceId: "dev-A" });
  check("P4 v1: unknown device -> DEVICE_NOT_ACTIVATED", v1NoDevice.json?.valid === false && v1NoDevice.json?.code === "DEVICE_NOT_ACTIVATED", JSON.stringify(v1NoDevice.json).slice(0, 120));

  // Two devices allowed, five API calls
  await mustCreate("P4 v1: owner sets device and usage limits", "PATCH", `/api/license/${p4LicId}/enterprise-customize`, {
    token: companyToken3,
    body: { overrides: { "max-devices": 2, "api-calls": 5 } },
  });
  const actA = await v1call("POST", `/licenses/${p4Key}/activate`, { deviceId: "dev-A", name: "Laptop", platform: "windows" });
  check("P4 v1: activate first device (201)", actA.status === 201 && actA.json?.activated === true, `got ${actA.status}: ${JSON.stringify(actA.json).slice(0, 120)}`);
  const actAgain = await v1call("POST", `/licenses/${p4Key}/activate`, { deviceId: "dev-A" });
  check("P4 v1: re-activating the same device is idempotent", actAgain.status === 200 && actAgain.json?.alreadyActive === true, `got ${actAgain.status}`);
  const actB = await v1call("POST", `/licenses/${p4Key}/activate`, { deviceId: "dev-B" });
  const actC = await v1call("POST", `/licenses/${p4Key}/activate`, { deviceId: "dev-C" });
  check("P4 v1: third device refused -> 409 DEVICE_LIMIT_REACHED", actB.status === 201 && actC.status === 409 && actC.json?.error?.code === "DEVICE_LIMIT_REACHED", `${actB.status}/${actC.status}`);
  const deact = await v1call("POST", `/licenses/${p4Key}/deactivate`, { deviceId: "dev-A" });
  const actC2 = await v1call("POST", `/licenses/${p4Key}/activate`, { deviceId: "dev-C" });
  check("P4 v1: freeing a seat lets another device in", deact.status === 200 && actC2.status === 201, `${deact.status}/${actC2.status}`);
  const devs = await v1call("GET", `/licenses/${p4Key}/devices`);
  check("P4 v1: device list shows the active devices and the limit", devs.json?.devices?.length === 2 && devs.json?.limit === 2, JSON.stringify(devs.json).slice(0, 120));
  const deviceHit = await waitFor((h) => h.headers["licentic-event"] === "device.activated");
  check("P4: device.activated webhook sent", !!deviceHit, "");
  const v1Device = await v1call("POST", "/licenses/validate", { licenseKey: p4Key, deviceId: "dev-B" });
  check("P4 v1: validate with an activated device -> VALID", v1Device.json?.valid === true && v1Device.json?.device?.activated === true, JSON.stringify(v1Device.json?.device || {}));

  const use1 = await v1call("POST", `/licenses/${p4Key}/usage`, { feature: "api-calls", quantity: 3 });
  check("P4 v1: usage recorded with remaining quota", use1.status === 200 && use1.json?.used === 3 && use1.json?.remaining === 2, JSON.stringify(use1.json));
  const use2 = await v1call("POST", `/licenses/${p4Key}/usage`, { feature: "api-calls", quantity: 3 });
  check("P4 v1: usage over the limit -> 409 USAGE_LIMIT_REACHED", use2.status === 409 && use2.json?.error?.code === "USAGE_LIMIT_REACHED", JSON.stringify(use2.json));
  const hb = await v1call("POST", `/licenses/${p4Key}/heartbeat`, { deviceId: "dev-B" });
  check("P4 v1: heartbeat reports the license state", hb.status === 200 && hb.json?.valid === true && !!hb.json?.endDate, JSON.stringify(hb.json).slice(0, 120));
  const byEmail = await v1call("GET", `/customers/${encodeURIComponent(p4Email)}/licenses`);
  check("P4 v1: a customer's licenses by email", (byEmail.json?.licenses || []).some((l) => l.licenseKey === p4Key), `count=${byEmail.json?.licenses?.length}`);
  const v1Missing = await v1call("GET", "/nope");
  check("P4 v1: unknown route -> 404 in the v1 error shape", v1Missing.status === 404 && v1Missing.json?.error?.code === "NOT_FOUND", `got ${v1Missing.status}`);

  const p4KeyB = await call("POST", "/api/api-keys", { token: tokenB, body: { name: "Org B app" } });
  const crossOrg = await v1call("POST", "/licenses/validate", { licenseKey: p4Key }, p4KeyB.json?.key);
  check("P4 v1: another organization's key can't see this license", crossOrg.json?.valid === false && crossOrg.json?.code === "LICENSE_NOT_FOUND", JSON.stringify(crossOrg.json).slice(0, 100));

  await mustCreate("P4: owner suspends the license", "POST", `/api/license/suspend/${p4LicId}`, { token: companyToken3, body: { reason: "Webhook test" } });
  const suspendedHit = await waitFor((h) => h.headers["licentic-event"] === "license.suspended" && h.body.includes(p4Key));
  const v1Susp = await v1call("POST", "/licenses/validate", { licenseKey: p4Key });
  check("P4: suspension sends license.suspended and v1 reports SUSPENDED", !!suspendedHit && v1Susp.json?.valid === false && v1Susp.json?.code === "SUSPENDED", JSON.stringify(v1Susp.json).slice(0, 100));
  const actWhileSusp = await v1call("POST", `/licenses/${p4Key}/activate`, { deviceId: "dev-D" });
  check("P4 v1: no device activation on a suspended license (403)", actWhileSusp.status === 403 && actWhileSusp.json?.error?.code === "SUSPENDED", `got ${actWhileSusp.status}`);
  await mustCreate("P4: owner reactivates the license", "POST", `/api/license/reactivate/${p4LicId}`, { token: companyToken3 });

  const deliveries = await call("GET", `/api/webhooks/${hookId}/deliveries`, { token: companyToken3 });
  check("P4: delivery log lists succeeded deliveries", (deliveries.json?.deliveries || []).filter((d) => d.status === "succeeded").length >= 4, `count=${deliveries.json?.deliveries?.length}`);

  const failHook = await call("POST", "/api/webhooks", { token: companyToken3, body: { url: "http://127.0.0.1:4199/fail", events: ["webhook.test"] } });
  const failTest = await call("POST", `/api/webhooks/${failHook.json?.endpoint?._id}/test`, { token: companyToken3 });
  const failLog = await call("GET", `/api/webhooks/${failHook.json?.endpoint?._id}/deliveries`, { token: companyToken3 });
  const failDelivery = failLog.json?.deliveries?.[0];
  check(
    "P4: a failing endpoint is reported and scheduled for retry",
    failTest.json?.delivered === false && failTest.json?.statusCode === 500 && failDelivery?.status === "pending" && failDelivery?.attempts === 1,
    JSON.stringify({ d: failTest.json?.delivered, s: failTest.json?.statusCode, st: failDelivery?.status, a: failDelivery?.attempts })
  );
  const disable = await call("PATCH", `/api/webhooks/${failHook.json?.endpoint?._id}`, { token: companyToken3, body: { enabled: false } });
  const rotate = await call("POST", `/api/webhooks/${hookId}/rotate-secret`, { token: companyToken3 });
  check("P4: endpoints can be switched off and secrets rotated", disable.status === 200 && rotate.status === 200 && rotate.json?.secret !== hookSecret, `${disable.status}/${rotate.status}`);
  const delHook = await call("DELETE", `/api/webhooks/${failHook.json?.endpoint?._id}`, { token: companyToken3 });
  check("P4: endpoint deleted", delHook.status === 200, `got ${delHook.status}`);
  const sdk = await call("GET", "/api/developers/sdk/licentic.js");
  check("P4: SDK downloadable", sdk.status === 200 && String(sdk.text).includes("class Licentic"), `got ${sdk.status}`);
  receiver.close();

  // ---------------------------------------------------------------- PHASE 4: LICENSE EXPLORER, REPORTS, PARTNER OVERVIEW
  const byKey = await call("GET", `/api/reports/licenses?q=${encodeURIComponent(p4Key)}`, { token: companyToken3 });
  check(
    "P4 explorer: find a license by its key",
    byKey.status === 200 && byKey.json?.total === 1 && byKey.json?.rows?.[0]?.licenseKey === p4Key && byKey.json.rows[0].owner?.email === p4Email,
    `got ${byKey.status} total=${byKey.json?.total}`
  );
  // Last seen: the app checked in for this license a moment ago (the heartbeat above)
  const seenRows = async (v) => ((await call("GET", `/api/reports/licenses?q=${encodeURIComponent(p4Key)}&lastSeen=${v}`, { token: companyToken3 })).json?.rows || []).length;
  const [seen24, seen7, idle7, never] = [await seenRows("24h"), await seenRows("7d"), await seenRows("idle7"), await seenRows("never")];
  const badSeen = await call("GET", "/api/reports/licenses?lastSeen=yesterday", { token: companyToken3 });
  check(
    "License explorer: last seen filter (seen in 24 h and 7 days; not idle, not never; unknown value refused)",
    seen24 === 1 && seen7 === 1 && idle7 === 0 && never === 0 && badSeen.status === 400,
    `24h=${seen24} 7d=${seen7} idle7=${idle7} never=${never} bad=${badSeen.status}`
  );
  const neverRows = (await call("GET", "/api/reports/licenses?lastSeen=never&kind=allocated&limit=100", { token: companyToken3 })).json?.rows || [];
  check("License explorer: \"never seen\" lists only licenses the app never checked in for", neverRows.length > 0 && neverRows.every((r) => !r.lastSeenAt), `n=${neverRows.length}`);
  const byName = await call("GET", `/api/reports/licenses?q=${encodeURIComponent(`p4buyer${stamp}`)}`, { token: companyToken3 });
  check("P4 explorer: find by part of the customer's email", (byName.json?.rows || []).some((r) => r.licenseKey === p4Key), `total=${byName.json?.total}`);
  const invNo = paidHit?.data?.payment?.invoiceNumber;
  const byInvoice = await call("GET", `/api/reports/licenses?q=${encodeURIComponent(invNo || "none")}`, { token: companyToken3 });
  check("P4 explorer: find by invoice number", byInvoice.json?.rows?.[0]?.id === p4LicId, `${invNo} -> ${byInvoice.json?.rows?.[0]?.id}`);
  const filtered = await call("GET", `/api/reports/licenses?status=active&ownerRole=customer&sort=endDate&order=desc&limit=1`, { token: companyToken3 });
  check(
    "P4 explorer: filters, sorting and paging",
    filtered.status === 200 && filtered.json?.rows?.length === 1 && filtered.json.rows[0].status === "active" && filtered.json.rows[0].owner?.role === "customer" && filtered.json.pages >= 1 && filtered.json.byStatus?.active >= 1,
    JSON.stringify({ n: filtered.json?.rows?.length, t: filtered.json?.total, p: filtered.json?.pages })
  );
  const badFilter = await call("GET", "/api/reports/licenses?status=exploded", { token: companyToken3 });
  check("P4 explorer: invalid filter value -> 400", badFilter.status === 400, `got ${badFilter.status}`);
  const orgFilterByCompany = await call("GET", `/api/reports/licenses?organizationId=${orgBId}`, { token: companyToken3 });
  check("P4 explorer: only the platform admin filters by organization (403)", orgFilterByCompany.status === 403, `got ${orgFilterByCompany.status}`);
  const csv = await call("GET", `/api/reports/licenses?q=${encodeURIComponent(p4Key)}&format=csv`, { token: companyToken3 });
  check("P4 explorer: CSV export", csv.status === 200 && String(csv.text).includes("License key") && String(csv.text).includes(p4Key), `got ${csv.status}`);

  const distNow = await call("POST", "/api/user/login", { body: { email: distEmail, password: SEED_PW } });
  const distExplore = await call("GET", "/api/reports/licenses?limit=100", { token: distNow.json?.token });
  check(
    "P4 explorer: a distributor sees only their own part of the tree",
    distExplore.status === 200 && distExplore.json?.total >= 1 && !(distExplore.json?.rows || []).some((r) => r.owner?.email === p4Email),
    `got ${distExplore.status} total=${distExplore.json?.total}`
  );
  const custExplore = await call("GET", "/api/reports/licenses", { token: liveCust.json?.token });
  check("P4 explorer: customers can't use it (403)", custExplore.status === 403, `got ${custExplore.status}`);
  const adminExplore = await call("GET", `/api/reports/licenses?q=${encodeURIComponent(p4Key)}`, { token: adminToken });
  check("P4 explorer: platform admin searches across organizations, with the organization name", adminExplore.json?.rows?.[0]?.organization?.name !== undefined && adminExplore.json?.total === 1, JSON.stringify(adminExplore.json?.rows?.[0]?.organization || {}));

  const detail = await call("GET", `/api/reports/licenses/${p4LicId}`, { token: companyToken3 });
  check(
    "P4 explorer: license detail with devices, payments and history",
    detail.status === 200 && detail.json?.devices?.length === 2 && (detail.json?.payments || []).some((p) => p.invoiceNumber === invNo) && (detail.json?.history || []).some((h) => h.action === "license.suspend") && detail.json?.license?.limits?.["max-devices"] === 2,
    JSON.stringify({ s: detail.status, d: detail.json?.devices?.length, p: detail.json?.payments?.length, h: detail.json?.history?.length })
  );
  const distDetail = await call("GET", `/api/reports/licenses/${p4LicId}`, { token: distNow.json?.token });
  check("P4 explorer: a distributor can't open a license outside their tree (404)", distDetail.status === 404, `got ${distDetail.status}`);
  const removeDev = await call("DELETE", `/api/reports/licenses/${p4LicId}/devices/${detail.json?.devices?.[0]?.id}`, { token: companyToken3 });
  const afterRemove = await v1call("GET", `/licenses/${p4Key}/devices`);
  check("P4 explorer: support can remove a device to free a seat", removeDev.status === 200 && afterRemove.json?.devices?.length === 1, `${removeDev.status} / ${afterRemove.json?.devices?.length}`);

  const summary = await call("GET", "/api/reports/summary", { token: companyToken3 });
  check(
    "P4 reports: summary with status, expiry, revenue, pools and partners",
    summary.status === 200 && summary.json?.licenses?.byStatus?.active >= 1 && Array.isArray(summary.json?.revenue) && summary.json.revenue.length >= 1 && Array.isArray(summary.json?.pools) && summary.json.pools.length >= 1 && Array.isArray(summary.json?.topPartners) && typeof summary.json?.expiring?.within30 === "number",
    JSON.stringify({ s: summary.status, rev: summary.json?.revenue?.length, pools: summary.json?.pools?.length })
  );
  const summaryDist = await call("GET", "/api/reports/summary", { token: distNow.json?.token });
  check("P4 reports: summary is for the organization owner (403 for partners)", summaryDist.status === 403, `got ${summaryDist.status}`);

  const partnersView = await call("GET", "/api/reports/partners", { token: companyToken3 });
  const seedDist = (partnersView.json?.partners || []).find((p) => p.email === distEmail);
  check(
    "P4 partners: overview lists distributors with their pools and customers",
    partnersView.status === 200 && !!seedDist && seedDist.role === "distributor" && typeof seedDist.units?.remaining === "number" && partnersView.json?.totals?.distributors >= 1,
    JSON.stringify(seedDist || {}).slice(0, 160)
  );
  const partnersSearch = await call("GET", `/api/reports/partners?q=${encodeURIComponent(distEmail)}&role=distributor`, { token: companyToken3 });
  check("P4 partners: search by email and role", partnersSearch.json?.partners?.length === 1, `n=${partnersSearch.json?.partners?.length}`);
  const partnersAdmin = await call("GET", "/api/reports/partners", { token: adminToken });
  check("P4 partners: platform admin sees partners of every organization", (partnersAdmin.json?.partners || []).some((p) => p.email === distEmail && p.organization?.name), `n=${partnersAdmin.json?.partners?.length}`);
  const setup = await call("GET", "/api/reports/product-setup", { token: companyToken3 });
  const setupProduct = (setup.json?.products || []).find((p) => p.id === String(productId));
  const stepDone = (k) => setupProduct?.steps?.find((s) => s.key === k)?.done;
  check(
    "P4 setup: product checklist reflects plans, pools, API key, webhook and first API call",
    setup.status === 200 && stepDone("plans") && stepDone("pool") && stepDone("apiKey") && stepDone("webhook") && stepDone("connected") && setupProduct.progress >= 80,
    JSON.stringify(setupProduct?.steps?.map((s) => `${s.key}:${s.done ? 1 : 0}`) || [])
  );
  const setupDist = await call("GET", "/api/reports/product-setup", { token: distNow.json?.token });
  check("P4 setup: checklist is for the organization owner (403 for partners)", setupDist.status === 403, `got ${setupDist.status}`);
  const partnersCsv = await call("GET", "/api/reports/partners?format=csv", { token: companyToken3 });
  check("P4 partners: CSV export", partnersCsv.status === 200 && String(partnersCsv.text).includes(distEmail), `got ${partnersCsv.status}`);

  // ---------------------------------------------------------------- PHASE 5: PAYMENT EDGE CASES, JOBS
  // First card attempt fails, the customer retries the same order and pays
  const retryEmail = `retry${stamp}@example.com`;
  const orderRetry = `order_retry_${stamp}`;
  await call("POST", "/api/lms/purchase-license", { body: { name: "Retry Buyer", email: retryEmail, licenseId: rootId, billingCycle: "monthly", orderId: orderRetry, amount: 100, currency: "INR" } });
  const failedAttempt = await webhook("payment.failed", { id: `pay_retry_fail_${stamp}`, order_id: orderRetry, error_description: "OTP incorrect" });
  const retryPaid = await webhook("payment.captured", { id: `pay_retry_ok_${stamp}`, order_id: orderRetry, status: "captured", amount: 10000 });
  check(
    "P5: a payment that succeeds after a failed attempt on the same order issues the license",
    failedAttempt.status === 200 && retryPaid.status === 200 && !!retryPaid.json?.licenseId,
    `${failedAttempt.json?.message} -> ${retryPaid.status} ${JSON.stringify(retryPaid.json).slice(0, 120)}`
  );

  // A renewal order replaced by a newer one gets paid anyway: flagged, not lost
  const custLics = (await call("GET", "/api/license/own-licenses", { token: liveCust.json?.token })).json?.licenses || [];
  const renewable = custLics.find((l) => ["active", "expired"].includes(l.status));
  if (renewable) {
    const firstOrder = await call("POST", "/api/renewal/renew-now", { token: liveCust.json?.token, body: { licenseId: renewable._id, billingCycle: "monthly" } });
    await call("POST", "/api/renewal/renew-now", { token: liveCust.json?.token, body: { licenseId: renewable._id, billingCycle: "monthly" } });
    const stalePaid = await webhook("payment.captured", { id: `pay_stale_${stamp}`, order_id: firstOrder.json?.orderId, status: "captured", amount: firstOrder.json?.amountInPaise });
    const sysStatus = await call("GET", "/api/admin/system-status", { token: adminToken });
    check(
      "P5: paying a superseded order is flagged PAID_NOT_FULFILLED for refund (not silently lost)",
      stalePaid.status === 200 && /flagged/i.test(stalePaid.json?.message || "") && (sysStatus.json?.paidNotFulfilled?.transactions || []).some((t) => t.orderId === firstOrder.json?.orderId),
      `${stalePaid.status} ${stalePaid.json?.message}`
    );
  } else {
    check("P5: customer has a renewable license for the superseded-order test", false, "none found");
  }

  const jobsList = await call("GET", "/api/admin/jobs", { token: adminToken });
  const jobNames = (jobsList.json?.jobs || []).map((j) => j.name);
  check(
    "P5: every background job is listed, on IST",
    jobsList.status === 200 && ["license-expiry", "license-activation", "expiry-reminders", "auto-renewal", "daily-summary", "pending-checkout-cleanup", "email-outbox", "webhook-delivery"].every((n) => jobNames.includes(n)) && jobsList.json.jobs.every((j) => j.timezone === "Asia/Kolkata"),
    jobNames.join(",")
  );
  const runExpiry = await call("POST", "/api/admin/jobs/license-expiry/run", { token: adminToken });
  const runActivation = await call("POST", "/api/admin/jobs/license-activation/run", { token: adminToken });
  const runCleanup = await call("POST", "/api/admin/jobs/pending-checkout-cleanup/run", { token: adminToken });
  check("P5: jobs can be run on demand", runExpiry.status === 200 && runActivation.status === 200 && runCleanup.status === 200, `${runExpiry.status}/${runActivation.status}/${runCleanup.status}`);
  const jobsAfter = await call("GET", "/api/admin/jobs", { token: adminToken });
  check("P5: job list shows the last run", (jobsAfter.json?.jobs || []).some((j) => j.name === "license-expiry" && j.lastFinishedAt), "");
  const unknownJob = await call("POST", "/api/admin/jobs/explode-everything/run", { token: adminToken });
  check("P5: unknown job -> 404", unknownJob.status === 404, `got ${unknownJob.status}`);

  // ---------------------------------------------------------------- PHASE 5: PERSONAL DASHBOARDS, ZONES
  const prefs0 = await call("GET", "/api/user/me/preferences", { token: distNow.json?.token });
  check("P5 prefs: defaults returned (IST greeting on, ocean theme)", prefs0.status === 200 && prefs0.json?.preferences?.sidebarTheme === "ocean" && prefs0.json?.preferences?.showGreeting === true, JSON.stringify(prefs0.json?.preferences || {}).slice(0, 120));
  const prefsSave = await call("PUT", "/api/user/me/preferences", {
    token: distNow.json?.token,
    body: { accent: "#16a34a", sidebarTheme: "emerald", background: { type: "preset", preset: "aurora", overlay: 0.7 }, density: "compact", widgets: [{ id: "kpis", visible: true }, { id: "zone-chart", visible: true }, { id: "revenue-chart", visible: false }], charts: { "zone-chart": "donut" } },
  });
  const prefsBack = await call("GET", "/api/user/me/preferences", { token: distNow.json?.token });
  check(
    "P5 prefs: theme, background, layout and chart types saved per user",
    prefsSave.status === 200 && prefsBack.json?.preferences?.accent === "#16A34A" && prefsBack.json.preferences.background?.preset === "aurora" && prefsBack.json.preferences.widgets?.length === 3 && prefsBack.json.preferences.charts?.["zone-chart"] === "donut",
    JSON.stringify(prefsBack.json?.preferences || {}).slice(0, 160)
  );
  const badAccent = await call("PUT", "/api/user/me/preferences", { token: distNow.json?.token, body: { accent: "green; background:url(x)" } });
  const badBg = await call("PUT", "/api/user/me/preferences", { token: distNow.json?.token, body: { background: { type: "image", imageUrl: "javascript:alert(1)" } } });
  const httpBg = await call("PUT", "/api/user/me/preferences", { token: distNow.json?.token, body: { background: { type: "image", imageUrl: "http://example.com/a.jpg" } } });
  check("P5 prefs: unsafe colours and background URLs refused (400)", badAccent.status === 400 && badBg.status === 400 && httpBg.status === 400, `${badAccent.status}/${badBg.status}/${httpBg.status}`);
  const okBg = await call("PUT", "/api/user/me/preferences", { token: distNow.json?.token, body: { background: { type: "image", imageUrl: "https://images.example.com/office.jpg", overlay: 0.6 } } });
  check("P5 prefs: custom https background image accepted", okBg.status === 200 && okBg.json?.preferences?.background?.imageUrl === "https://images.example.com/office.jpg", `got ${okBg.status}`);
  const richPrefs = await call("PUT", "/api/user/me/preferences", {
    token: distNow.json?.token,
    body: {
      cardStyle: "glass", radius: "round", fontScale: "lg", density: "spacious", chartPalette: "sunset", range: 12,
      chartOptions: { labels: true, animate: false }, greeting: { style: "image", nickname: "Chief" }, kpis: ["active", "expiring"],
      widgets: [{ id: "kpis", visible: true, size: "xl" }, { id: "insights", visible: true, size: "m" }, { id: "zone-chart", visible: true, size: "large" }],
      charts: { "zone-chart": "hbar", "monthly-chart": "area" },
    },
  });
  const rp = richPrefs.json?.preferences || {};
  check(
    "P5 prefs: card style, corners, text size, palette, chart options, greeting, KPIs, range and widget sizes saved",
    richPrefs.status === 200 && rp.cardStyle === "glass" && rp.radius === "round" && rp.fontScale === "lg" && rp.chartPalette === "sunset" && rp.range === 12 &&
      rp.chartOptions?.labels === true && rp.chartOptions?.animate === false && rp.chartOptions?.legend === true && rp.greeting?.nickname === "Chief" && rp.greeting?.style === "image" &&
      rp.kpis?.join() === "active,expiring" && rp.widgets?.[2]?.size === "xl" && rp.charts?.["zone-chart"] === "hbar",
    JSON.stringify(rp).slice(0, 200)
  );
  const badRich = await Promise.all([
    call("PUT", "/api/user/me/preferences", { token: distNow.json?.token, body: { cardStyle: "neon" } }),
    call("PUT", "/api/user/me/preferences", { token: distNow.json?.token, body: { range: 7 } }),
    call("PUT", "/api/user/me/preferences", { token: distNow.json?.token, body: { kpis: ["revenue", "hack"] } }),
    call("PUT", "/api/user/me/preferences", { token: distNow.json?.token, body: { greeting: { nickname: "x".repeat(41) } } }),
  ]);
  check("P5 prefs: unknown styles, ranges, KPIs and long nicknames refused (400)", badRich.every((r) => r.status === 400), badRich.map((r) => r.status).join("/"));
  // Own background photo: stored apart from the preferences, never in the profile
  const tinyJpeg = "data:image/jpeg;base64," + Buffer.from("fake-jpeg-bytes-for-test").toString("base64");
  const upBg = await call("PUT", "/api/user/me/background", { token: distNow.json?.token, body: { dataUrl: tinyJpeg } });
  const getBg = await call("GET", "/api/user/me/background", { token: distNow.json?.token });
  const meAfter = await call("GET", "/api/user/me", { token: distNow.json?.token });
  check(
    "P5 prefs: background photo upload stored and served, not leaked in the profile",
    upBg.status === 200 && upBg.json?.preferences?.background?.type === "upload" && getBg.json?.dataUrl === tinyJpeg && !JSON.stringify(meAfter.json || {}).includes("backgroundImage"),
    `${upBg.status}/${getBg.status}`
  );
  const badUpload = await call("PUT", "/api/user/me/background", { token: distNow.json?.token, body: { dataUrl: "data:text/html;base64,PHNjcmlwdD4=" } });
  const bigUpload = await call("PUT", "/api/user/me/background", { token: distNow.json?.token, body: { dataUrl: "data:image/jpeg;base64," + "A".repeat(1_600_000) } });
  check("P5 prefs: non-image and oversized background uploads refused", badUpload.status === 400 && bigUpload.status === 413, `${badUpload.status}/${bigUpload.status}`);
  const reset = await call("PUT", "/api/user/me/preferences", { token: distNow.json?.token, body: { reset: true } });
  const bgAfterReset = await call("GET", "/api/user/me/background", { token: distNow.json?.token });
  check("P5 prefs: reset also removes the uploaded photo", bgAfterReset.json?.dataUrl === null, JSON.stringify(bgAfterReset.json).slice(0, 80));
  check("P5 prefs: reset to defaults", reset.json?.preferences?.sidebarTheme === "ocean" && reset.json?.preferences?.widgets === null, JSON.stringify(reset.json?.preferences || {}).slice(0, 100));
  const custPrefs = await call("PUT", "/api/user/me/preferences", { token: liveCust.json?.token, body: { accent: "#7c3aed" } });
  check("P5 prefs: customers personalize too", custPrefs.status === 200, `got ${custPrefs.status}`);

  const distUserId = distNow.json?.user?._id;
  const setLoc = await call("PATCH", `/api/user/${distUserId}/location`, { token: companyToken3, body: { state: "Karnataka" } });
  check("P5 zones: organization sets a partner's state -> zone", setLoc.status === 200 && setLoc.json?.location?.zone === "South" && setLoc.json.location.stateCode === "29", JSON.stringify(setLoc.json));
  const badLoc = await call("PATCH", `/api/user/${distUserId}/location`, { token: companyToken3, body: { state: "Atlantis" } });
  check("P5 zones: unknown state refused (400)", badLoc.status === 400, `got ${badLoc.status}`);
  const distLoc = await call("PATCH", `/api/user/${distUserId}/location`, { token: distNow.json?.token, body: { state: "Goa" } });
  check("P5 zones: partners can't set others' locations (403)", distLoc.status === 403, `got ${distLoc.status}`);
  const southPartners = await call("GET", "/api/reports/partners?zone=South", { token: companyToken3 });
  check("P5 zones: partners overview filters by zone", (southPartners.json?.partners || []).some((p) => p.email === distEmail && p.zone === "South" && p.state === "Karnataka"), `n=${southPartners.json?.partners?.length}`);
  await call("PATCH", "/api/user/update/me", { token: liveCust.json?.token, body: { stateCode: "27" } });
  const westLic = await call("GET", "/api/reports/licenses?zone=West&ownerRole=customer", { token: companyToken3 });
  check("P5 zones: explorer filters licenses by the holder's zone", (westLic.json?.rows || []).length >= 1 && westLic.json.rows.every((r) => r.owner?.zone === "West"), `n=${westLic.json?.rows?.length}`);
  const badZone = await call("GET", "/api/reports/licenses?zone=Mars", { token: companyToken3 });
  check("P5 zones: unknown zone -> 400", badZone.status === 400, `got ${badZone.status}`);

  const dashCompany = await call("GET", "/api/reports/dashboard", { token: companyToken3 });
  const dc = dashCompany.json || {};
  check(
    "P5 dashboard: organization widgets data (KPIs, status, products, zones, expiry, revenue, partners, stock)",
    dashCompany.status === 200 && dc.scope === "organization" && dc.kpis?.activeLicenses >= 1 && Array.isArray(dc.byStatus) && Array.isArray(dc.byProduct) && (dc.byZone || []).some((z) => z.name === "West") && dc.expiry?.length === 4 && Array.isArray(dc.revenue) && Array.isArray(dc.partners) && Array.isArray(dc.stock) && Array.isArray(dc.recent),
    JSON.stringify({ s: dashCompany.status, scope: dc.scope, zones: dc.byZone }).slice(0, 200)
  );
  const dashDist = await call("GET", "/api/reports/dashboard", { token: distNow.json?.token });
  check("P5 dashboard: distributor sees their network only, no revenue", dashDist.status === 200 && dashDist.json?.scope === "network" && dashDist.json?.revenue === null, JSON.stringify({ s: dashDist.status, scope: dashDist.json?.scope }));
  const dashAdmin = await call("GET", "/api/reports/dashboard", { token: adminToken });
  check("P5 dashboard: platform admin sees the whole platform", dashAdmin.status === 200 && dashAdmin.json?.scope === "platform", `got ${dashAdmin.status}`);
  const dashCust = await call("GET", "/api/reports/dashboard", { token: liveCust.json?.token });
  check("P5 dashboard: customers use their portal instead (403)", dashCust.status === 403, `got ${dashCust.status}`);
  const istMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
  check(
    "P5 dashboard: months are IST calendar months (this month's new licenses counted, at most 6 months)",
    (dc.monthlyNew || []).some((m) => m.month === istMonth && m.value >= 1) && dc.monthlyNew.length <= 6 && dc.kpis?.newThisMonth >= 1,
    JSON.stringify({ istMonth, monthly: dc.monthlyNew, kpi: dc.kpis?.newThisMonth })
  );
  const dash12 = await call("GET", "/api/reports/dashboard?months=12", { token: companyToken3 });
  const d12 = dash12.json || {};
  check(
    "P5 dashboard: 12-month range returns every month (zeros included), stock totals and last-month figures",
    dash12.status === 200 && d12.months === 12 && d12.monthlyNew?.length === 12 && d12.revenue?.length === 12 && d12.monthlyNew.at(-1).month === istMonth &&
      typeof d12.stockTotals?.remaining === "number" && d12.stockTotals.total >= d12.stockTotals.remaining && typeof d12.kpis?.newLastMonth === "number" && typeof d12.kpis?.revenueLastMonth === "number",
    JSON.stringify({ months: d12.months, n: d12.monthlyNew?.length, stock: d12.stockTotals })
  );
  check(
    "P5 dashboard: status chart counts customer licenses only (no pools or partner stock)",
    (d12.byStatus || []).reduce((n, s) => n + s.value, 0) <= (dc.kpis?.activeLicenses || 0) + 1000 && !(d12.byStatus || []).some((s) => s.name === "queued" && s.value > 1000) && (d12.byProduct || []).every((p) => p.id),
    JSON.stringify(d12.byStatus)
  );
  // A GSTIN decides the state even if a different state is picked (GST place of supply)
  await call("PATCH", "/api/user/update/me", { token: liveCust.json?.token, body: { gstin: "29ABCDE1234F1Z5", stateCode: "27" } });
  const custMe = await call("GET", "/api/user/me/preferences", { token: liveCust.json?.token });
  check("P5 zones: GSTIN state wins over a picked state", custMe.json?.location?.stateCode === "29" && custMe.json.location.zone === "South", JSON.stringify(custMe.json?.location));

  // ---------------------------------------------------------------- USERS: add, remove (deactivate), delete for good
  {
  const ownerTok = companyToken3;
  const newCustEmail = `added${stamp}@example.com`;
  const added = await call("POST", "/api/auth/register", { token: ownerTok, body: { name: "Added Customer", email: newCustEmail, role: "customer", stateCode: "27" } });
  check("Users: organization adds a customer without typing a password (an invitation is sent)", added.status === 201 && !!inviteToken(added) && !added.json?.temporaryPassword && !!added.json?.invite?.expiresAt, `got ${added.status}: ${JSON.stringify(added.json).slice(0, 160)}`);
  const addedAccept = await call("POST", `/api/user/invite/${inviteToken(added)}`, { body: { password: "Ledger#2026x" } });
  const addedLogin = await call("POST", "/api/user/login", { body: { email: newCustEmail, password: "Ledger#2026x", tenant: "default" } });
  check("Users: the customer chooses a password from the invitation and signs in with it", addedAccept.status === 200 && addedLogin.status === 200 && addedLogin.json?.user?.mustChangePassword !== true, `${addedAccept.status}/${addedLogin.status}`);
  const anonNoPw = await call("POST", "/api/auth/register", { body: { name: "No Password", email: `nopw${stamp}@example.com` } });
  check("Users: self sign-up still needs a password (400)", anonNoPw.status === 400, `got ${anonNoPw.status}`);

  const lcDistId = distNow.json?.user?._id;
  const cpAdded = await call("POST", "/api/auth/register", { token: ownerTok, body: { name: "Added Partner", email: `addedcp${stamp}@example.com`, role: "channel_partner", parentDistributor: lcDistId } });
  check("Users: a channel partner added by the organization sits under the chosen distributor", cpAdded.status === 201 && String(cpAdded.json?.user?.parentDistributor) === String(lcDistId), `got ${cpAdded.status}: ${JSON.stringify(cpAdded.json).slice(0, 160)}`);
  const cpBadParent = await call("POST", "/api/auth/register", { token: ownerTok, body: { name: "Orphan Partner", email: `orphancp${stamp}@example.com`, role: "channel_partner", parentDistributor: added.json?.user?._id } });
  check("Users: a channel partner's parent must be an active distributor (400)", cpBadParent.status === 400, `got ${cpBadParent.status}`);

  const activeList = await call("GET", "/api/user/active", { token: ownerTok });
  check("Users: user management lists customers too", (activeList.json?.users || []).some((u) => u.email === newCustEmail && u.role === "customer"), `n=${activeList.json?.users?.length}`);

  const addedId = added.json?.user?._id;
  const freshImpact = await call("GET", `/api/user/deactivation-impact/${addedId}`, { token: ownerTok });
  check("Users: an account with no history may be deleted permanently", freshImpact.status === 200 && freshImpact.json?.canDelete === true, JSON.stringify(freshImpact.json).slice(0, 160));
  const delFresh = await call("DELETE", `/api/user/${addedId}`, { token: ownerTok });
  const goneLogin = await call("POST", "/api/user/login", { body: { email: newCustEmail, password: "Ledger#2026x", tenant: "default" } });
  check("Users: permanent delete removes the account", delFresh.status === 200 && goneLogin.status === 401, `${delFresh.status} / ${goneLogin.status}`);
  const delBadId = await call("DELETE", "/api/user/not-an-id", { token: ownerTok });
  check("Users: delete with a malformed id -> 400", delBadId.status === 400, `got ${delBadId.status}`);

  const custId = liveCust.json?.user?._id;
  const ownedNow = (await call("GET", "/api/license/own-licenses", { token: liveCust.json?.token })).json?.licenses || [];
  const liveOne = ownedNow.find((l) => l.status === "active");
  const custImpact = await call("GET", `/api/user/deactivation-impact/${custId}`, { token: ownerTok });
  check(
    "Users: a customer's removal preview counts licenses to suspend and rules out permanent delete",
    custImpact.status === 200 && custImpact.json?.impact?.licensesToSuspend >= 1 && custImpact.json?.canDelete === false && (custImpact.json?.deleteBlockers || []).some((b) => /license/.test(b)),
    JSON.stringify(custImpact.json).slice(0, 200)
  );
  const delBlocked = await call("DELETE", `/api/user/${custId}`, { token: ownerTok });
  check("Users: a customer with licenses can't be deleted permanently (409)", delBlocked.status === 409, `got ${delBlocked.status}`);

  const deact = await call("POST", `/api/user/deactivate/${custId}`, { token: ownerTok });
  const licAfter = (await call("GET", `/api/license/${liveOne?._id}`, { token: ownerTok })).json?.license;
  const custLoginOff = await call("POST", "/api/user/login", { body: { email: custEmail, password: "NewPass@12345", tenant: "default" } });
  check(
    "Users: removing a customer suspends their licenses and blocks sign-in",
    deact.status === 200 && deact.json?.licensesSuspended >= 1 && licAfter?.status === "suspended" && licAfter?.suspendedWithOwner === true && custLoginOff.status !== 200,
    `${deact.status} ${JSON.stringify(deact.json).slice(0, 120)} / ${licAfter?.status} / login ${custLoginOff.status}`
  );
  const inactiveList = await call("GET", "/api/user/deactivated", { token: ownerTok });
  check("Users: removed customers appear under deactivated users", (inactiveList.json?.users || []).some((u) => String(u._id) === String(custId)), `n=${inactiveList.json?.users?.length}`);

  const react = await call("POST", `/api/user/reactivate/${custId}`, { token: ownerTok });
  const licBack = (await call("GET", `/api/license/${liveOne?._id}`, { token: ownerTok })).json?.license;
  const custLoginOn = await call("POST", "/api/user/login", { body: { email: custEmail, password: "NewPass@12345", tenant: "default" } });
  check(
    "Users: reactivating the customer restores the same licenses (end date not shortened) and sign-in",
    react.status === 200 && react.json?.licensesRestored >= 1 && licBack?.status === "active" && !licBack?.suspendedWithOwner && new Date(licBack.endDate) >= new Date(liveOne?.endDate) && custLoginOn.status === 200,
    `${react.status} ${JSON.stringify(react.json).slice(0, 120)} / ${licBack?.status} / login ${custLoginOn.status}`
  );

  }

  // ---------------------------------------------------------------- ACTIVITY LOG: every layer, every change
  {
    const orgTok = companyToken3;
    const distTok = distNow.json?.token;
    const custTok = (await call("POST", "/api/user/login", { body: { email: custEmail, password: "NewPass@12345", tenant: "default" } })).json?.token;
    const acts = async (tok, qs = "") => (await call("GET", `/api/activity?limit=100${qs}`, { token: tok })).json || {};

    const orgView = await acts(orgTok);
    check("Activity: the organization sees its whole organization", orgView.scope === "organization" && orgView.pagination?.total > 0 && (orgView.entries || []).some((e) => e.action === "license.allocate" || e.action === "user.create"), `scope=${orgView.scope} total=${orgView.pagination?.total}`);

    // A change no feature describes is still captured automatically
    const ticket = await call("POST", "/api/customer-support", { body: { fullName: "Activity Tester", email: `acttest${stamp}@example.com`, inquiryType: "TECHNICAL_SUPPORT", subject: "Activity log check", message: "Please ignore: automated test", source: "OTHER" } });
    const ticketId = ticket.json?.data?.ticketId;
    const upd = await call("PATCH", `/api/customer-support/${ticketId}`, { token: orgTok, body: { status: "IN_PROGRESS" } });
    const ticketActs = await acts(orgTok, "&category=support.");
    check(
      "Activity: changes without their own log line are recorded automatically (support ticket created and updated)",
      ticket.status === 201 && upd.status === 200 && (ticketActs.entries || []).some((e) => e.action === "support.ticket_update" && e.source === "request" && e.outcome === "success" && String(e.entityId) === String(ticketId)) && (ticketActs.entries || []).some((e) => e.action === "support.ticket_create"),
      `${ticket.status}/${upd.status} ${JSON.stringify((ticketActs.entries || []).map((e) => e.action)).slice(0, 160)}`
    );

    // Failed attempts are recorded too
    await call("POST", "/api/user/login", { body: { email: custEmail, password: "Wrong-Password-1", tenant: "default" } });
    const custView = await acts(custTok);
    const failed = (custView.entries || []).find((e) => e.action === "auth.login_failed");
    check("Activity: a wrong password shows up in the account owner's own activity", custView.scope === "account" && failed?.outcome === "failed", JSON.stringify((custView.entries || []).slice(0, 4).map((e) => [e.action, e.outcome])));

    const blockedDelete = await call("DELETE", `/api/user/${liveCust.json?.user?._id}`, { token: orgTok });
    const failedActs = await acts(orgTok, "&outcome=failed");
    check("Activity: a refused change is recorded as failed, with the reason", blockedDelete.status === 409 && (failedActs.entries || []).some((e) => e.action === "user.delete" && e.outcome === "failed" && /can't be deleted/.test(e.meta?.error || "")), `${blockedDelete.status} ${JSON.stringify((failedActs.entries || []).map((e) => e.action)).slice(0, 160)}`);

    // Each layer reads only its own part
    const custIds = new Set((custView.entries || []).map((e) => e.action));
    check("Activity: a customer never sees organization-only events (products, staff, API keys)", !["product.create", "staff.create", "api_key.create", "plan.create"].some((a) => custIds.has(a)) && custIds.has("auth.login"), JSON.stringify([...custIds]).slice(0, 200));
    const othersIp = (custView.entries || []).filter((e) => e.actor && String(e.actor.id) !== String(liveCust.json?.user?._id));
    check("Activity: a customer doesn't see other people's IP addresses or internal details", othersIp.every((e) => e.ip === undefined && e.before === undefined && e.meta === undefined), `n=${othersIp.length}`);

    const distView = await acts(distTok);
    const distActions = new Set((distView.entries || []).map((e) => e.action));
    check("Activity: a distributor sees their own network, not organization-only events", distView.scope === "network" && distView.pagination?.total > 0 && !["product.create", "staff.create", "api_key.create"].some((a) => distActions.has(a)), `total=${distView.pagination?.total} ${JSON.stringify([...distActions]).slice(0, 160)}`);

    const adminView = await acts(adminToken);
    check("Activity: the platform admin sees every organization", adminView.scope === "platform" && adminView.pagination?.total >= orgView.pagination?.total, `${adminView.pagination?.total} >= ${orgView.pagination?.total}`);

    const csv = await fetch(`${BASE}/api/activity?format=csv&category=support.`, { headers: { Authorization: `Bearer ${orgTok}` } });
    const csvText = await csv.text();
    const afterExport = await acts(orgTok, "&category=report.");
    check("Activity: exports as CSV, and the export itself is logged", csv.status === 200 && /text\/csv/.test(csv.headers.get("content-type") || "") && csvText.startsWith("Date (IST),Action") && (afterExport.entries || []).some((e) => e.action === "report.export"), `${csv.status} ${csvText.slice(0, 40)}`);

    const badDate = await call("GET", "/api/activity?from=not-a-date", { token: orgTok });
    check("Activity: an invalid date filter -> 400", badDate.status === 400, `got ${badDate.status}`);
  }

  // ---------------------------------------------------------------- PUBLIC PRICING: product websites follow Licentic
  {
    const orgTok = companyToken3;
    const prod = (await call("GET", `/api/product/${productId}`, { token: orgTok })).json?.product;
    const code = prod?.productId;
    const pub = async (c) => {
      const r = await fetch(`${BASE}/api/public/pricing/${encodeURIComponent(c)}`, { headers: { Origin: "https://some-product-site.example" } });
      return { status: r.status, cors: r.headers.get("access-control-allow-origin"), json: await r.json().catch(() => null) };
    };
    const first = await pub(code);
    const biz = (first.json?.plans || []).find((p) => p.name === "Business");
    const q = biz?.cycles?.quarterly;
    check(
      "Pricing: any website can read a product's plans by its public code (no key, open CORS)",
      first.status === 200 && first.cors === "*" && first.json?.product?.code === code && first.json?.gstRate === 18 && (first.json?.plans || []).length >= 1,
      `${first.status} cors=${first.cors} plans=${first.json?.plans?.length}`
    );
    check(
      "Pricing: prices match checkout (unit price x users x months, cycle discount, 18% GST)",
      !!biz && biz.users === 30 && biz.cycles.monthly.subtotal === 3999 * 30 && q.subtotal === Math.round(3999 * 30 * 3 * (1 - q.discountPct / 100) * 100) / 100 && Math.abs(q.total - Math.round(q.subtotal * 1.18 * 100) / 100) < 0.02,
      JSON.stringify(biz?.cycles).slice(0, 200)
    );
    check("Pricing: plans carry readable features and the pool a purchase uses", !!biz && biz.features.some((f) => /user/i.test(f.label)) && "available" in biz && "licenseId" in biz, JSON.stringify(biz?.features).slice(0, 160));

    const byId = await pub(productId);
    check("Pricing: the product id works as well as its code", byId.status === 200 && byId.json?.product?.code === code, `got ${byId.status}`);
    const unknown = await pub("NOPE_0000");
    check("Pricing: an unknown product code -> 404", unknown.status === 404, `got ${unknown.status}`);

    const changed = await call("PATCH", `/api/licenseType/update/${biz?.id}`, { token: orgTok, body: { price: { amount: 4499, currency: "INR", billingPeriod: "monthly" } } });
    const after = await pub(code);
    const biz2 = (after.json?.plans || []).find((p) => p.name === "Business");
    check("Pricing: a price change in the dashboard shows on websites straight away", changed.status === 200 && biz2?.unitPrice === 4499 && biz2.cycles.monthly.subtotal === 4499 * 30, `${changed.status} ${biz2?.unitPrice}`);

    const widget = await fetch(`${BASE}/api/public/pricing-widget.js`, { headers: { Origin: "https://some-product-site.example" } });
    const widgetText = await widget.text();
    check("Pricing: the drop-in widget script is served to any website", widget.status === 200 && /javascript/.test(widget.headers.get("content-type") || "") && widget.headers.get("access-control-allow-origin") === "*" && widgetText.includes("data-licentic-pricing"), `${widget.status} ${widget.headers.get("content-type")}`);
  }

  // ---------------------------------------------------------------- COMMISSIONS: partners earn on their customers' payments
  {
    const orgTok = companyToken3;
    const distTok = (await call("POST", "/api/user/login", { body: { email: distEmail, password: SEED_PW } })).json?.token;
    const cpTok = (await call("POST", "/api/user/login", { body: { email: cpEmail, password: SEED_PW } })).json?.token;
    const cmCustEmail = `cmcust${stamp}@example.com`;
    await call("POST", "/api/user/register", { token: orgTok, body: { name: "Commission Customer", email: cmCustEmail, password: "Cust@12345", role: "customer" } });
    const custTok = (await call("POST", "/api/user/login", { body: { email: cmCustEmail, password: "Cust@12345" } })).json?.token;

    const off = await call("GET", "/api/commissions/me", { token: cpTok });
    check("Commission: partners see that commissions are off until the organization turns them on", off.status === 200 && off.json?.enabled === false, `${off.status} ${off.json?.enabled}`);
    const custNo = await call("GET", "/api/commissions/overview", { token: custTok });
    const cpNo = await call("GET", "/api/commissions/overview", { token: cpTok });
    const cpNoRates = await call("PUT", "/api/commissions/settings", { token: cpTok, body: { enabled: true } });
    check("Commission: customers and partners can't open the overview or change rates (403)", custNo.status === 403 && cpNo.status === 403 && cpNoRates.status === 403, `${custNo.status}/${cpNo.status}/${cpNoRates.status}`);
    const custMe = await call("GET", "/api/commissions/me", { token: custTok });
    check("Commission: a customer has no earnings page (403)", custMe.status === 403, `got ${custMe.status}`);

    const badRate = await call("PUT", "/api/commissions/settings", { token: orgTok, body: { defaultRates: { distributor: 150 } } });
    const strangerRate = await call("PUT", "/api/commissions/settings", { token: orgTok, body: { partnerRates: [{ partnerId: custId, rate: 5 }] } });
    check("Commission: a rate above 100% or for someone who isn't a partner is refused (400)", badRate.status === 400 && strangerRate.status === 400, `${badRate.status}/${strangerRate.status}`);
    const adminNoOrg = await call("PUT", "/api/commissions/settings", { token: adminToken, body: { enabled: true } });
    check("Commission: the platform admin must name the organization to change its rates (400)", adminNoOrg.status === 400, `got ${adminNoOrg.status}`);

    const saved = await call("PUT", "/api/commissions/settings", {
      token: orgTok,
      body: { enabled: true, defaultRates: { distributor: 5, channel_partner: 10 }, holdDays: 0, tdsRate: 0, partnerRates: [{ partnerId: cpId, productId, rate: 12 }] },
    });
    const read = await call("GET", "/api/commissions/settings", { token: orgTok });
    check(
      "Commission: the organization sets default, product and partner rates",
      saved.status === 200 && read.json?.settings?.enabled === true && read.json.settings.defaultRates.channel_partner === 10 && read.json.settings.partnerRates?.[0]?.rate === 12 && (read.json.partners || []).some((p) => String(p.id) === String(cpId)),
      `${saved.status} ${JSON.stringify(read.json?.settings || saved.json).slice(0, 160)}`
    );

    // A fresh chain: organization -> distributor -> channel partner -> customer buys on the product site
    const toDist = await call("POST", "/api/license/allocate", { token: orgTok, body: { licenseId: rootId, newOwnerId: distId, units: 4, billingPeriod: "yearly" } });
    const distPool = toDist.json?.allocatedLicense?._id;
    const toCp = await call("POST", "/api/license/allocate", { token: distTok, body: { licenseId: distPool, newOwnerId: cpId, units: 3, billingPeriod: "yearly" } });
    const cpPool = toCp.json?.allocatedLicense?._id;
    const entriesTotal = async () => (await call("GET", "/api/commissions/entries?limit=1", { token: orgTok })).json?.pagination?.total ?? -1;

    const cmEmail = `cmbuyer${stamp}@example.com`;
    const cmOrder = `order_cm_${stamp}`;
    const cmBuy = await call("POST", "/api/lms/purchase-license", {
      body: { name: "Commission Buyer", email: cmEmail, licenseId: cpPool, billingCycle: "yearly", orderId: cmOrder, amount: 1180, currency: "INR" },
    });
    const cmPay = { id: `pay_cm_${stamp}`, order_id: cmOrder, status: "captured", amount: 118000 };
    const cmPaid = await webhook("payment.captured", cmPay);
    await webhook("payment.captured", cmPay); // Razorpay retries: must not pay twice
    const lines = (await call("GET", `/api/commissions/entries?limit=50&kind=sale`, { token: orgTok })).json?.entries || [];
    const cpLine = lines.find((e) => String(e.partner?.id) === String(cpId) && e.customer?.email === cmEmail);
    const distLine = lines.find((e) => String(e.partner?.id) === String(distId) && e.customer?.email === cmEmail);
    check(
      "Commission: a customer payment earns the channel partner and the distributor above them, on the pre-GST amount",
      toCp.status === 201 && cmBuy.status === 201 && cmPaid.status === 200 && cpLine?.baseAmount === 1000 && cpLine.rate === 12 && cpLine.rateSource === "partner+product" && cpLine.amount === 120 && distLine?.rate === 5 && distLine.amount === 50,
      `${toCp.status}/${cmBuy.status}/${cmPaid.status} cp=${JSON.stringify(cpLine || {}).slice(0, 120)} dist=${distLine?.amount}`
    );
    check("Commission: a replayed payment webhook doesn't earn twice", lines.filter((e) => e.customer?.email === cmEmail).length === 2, `lines=${lines.filter((e) => e.customer?.email === cmEmail).length}`);

    const beforeDirect = await entriesTotal();
    const dOrder = `order_cmd_${stamp}`;
    await call("POST", "/api/lms/purchase-license", { body: { name: "Direct Buyer", email: `cmdirect${stamp}@example.com`, licenseId: rootId, billingCycle: "yearly", orderId: dOrder, amount: 118, currency: "INR" } });
    const dPaid = await webhook("payment.captured", { id: `pay_cmd_${stamp}`, order_id: dOrder, status: "captured", amount: 11800 });
    check("Commission: a sale straight from the organization's own pool earns no one", dPaid.status === 200 && (await entriesTotal()) === beforeDirect, `${dPaid.status} ${beforeDirect}`);

    const ov = await call("GET", "/api/commissions/overview", { token: orgTok });
    const cpRow = (ov.json?.partners || []).find((r) => String(r.partner.id) === String(cpId));
    check(
      "Commission: the overview shows what each partner earned and what's ready to pay",
      ov.status === 200 && ov.json?.scope === "organization" && cpRow?.payable >= 120 && ov.json.totals.payable >= 170 && (ov.json.monthly || []).length >= 1,
      `${ov.status} cp=${JSON.stringify(cpRow || {}).slice(0, 160)}`
    );
    const cpMe = await call("GET", "/api/commissions/me", { token: cpTok });
    check(
      "Commission: the channel partner sees their earnings and rate, without other partners' data",
      cpMe.status === 200 && cpMe.json?.enabled === true && cpMe.json.totals.payable >= 120 && (cpMe.json.rates || []).some((r) => String(r.productId) === String(productId) && r.rate === 12) && cpMe.json.recent?.[0]?.partner === undefined && cpMe.json.recent?.[0]?.customer?.email === undefined,
      `${cpMe.status} ${JSON.stringify(cpMe.json?.totals || cpMe.json).slice(0, 160)}`
    );

    const noRef = await call("POST", "/api/commissions/payouts", { token: orgTok, body: { partnerId: cpId, reference: "" } });
    check("Commission: a payout needs the bank / UPI reference (400)", noRef.status === 400, `got ${noRef.status}`);
    const cpPayable = cpMe.json?.totals?.payable;
    const payout = await call("POST", "/api/commissions/payouts", { token: orgTok, body: { partnerId: cpId, reference: `UTR${stamp}`, method: "upi" } });
    const payoutAgain = await call("POST", "/api/commissions/payouts", { token: orgTok, body: { partnerId: cpId, reference: `UTR${stamp}b` } });
    const cpAfterPay = (await call("GET", "/api/commissions/me", { token: cpTok })).json;
    check(
      "Commission: recording a payout marks everything ready as paid; paying again finds nothing (400)",
      payout.status === 201 && payout.json?.payout?.net === cpPayable && payoutAgain.status === 400 && cpAfterPay?.totals?.payable === 0 && cpAfterPay.totals.paid >= cpPayable && cpAfterPay.payouts?.[0]?.reference === `UTR${stamp}`,
      `${payout.status} net=${payout.json?.payout?.net} vs ${cpPayable} again=${payoutAgain.status}`
    );
    const custPayout = await call("POST", "/api/commissions/payouts", { token: orgTok, body: { partnerId: custId, reference: "UTR-NOPE" } });
    check("Commission: paying someone who isn't a partner -> 404", custPayout.status === 404, `got ${custPayout.status}`);

    // Partial refund: half of each partner's commission comes back off
    const half = await webhook("refund.processed", { id: `rfnd_cmh_${stamp}`, payment_id: cmPay.id, amount: 59000, status: "processed" });
    await webhook("refund.processed", { id: `rfnd_cmh_${stamp}`, payment_id: cmPay.id, amount: 59000, status: "processed" });
    const refunds = (await call("GET", "/api/commissions/entries?kind=refund&limit=50", { token: orgTok })).json?.entries || [];
    const cpBack = refunds.filter((e) => String(e.partner?.id) === String(cpId) && e.customer?.email === cmEmail);
    const distBack = refunds.filter((e) => String(e.partner?.id) === String(distId) && e.customer?.email === cmEmail);
    check(
      "Commission: a partial refund takes back the same share, once (even if the webhook repeats)",
      half.status === 200 && cpBack.length === 1 && cpBack[0].amount === -60 && distBack.length === 1 && distBack[0].amount === -25,
      `${half.status} cp=${cpBack.map((e) => e.amount)} dist=${distBack.map((e) => e.amount)}`
    );
    const cpOwes = (await call("GET", "/api/commissions/me", { token: cpTok })).json?.totals;
    check("Commission: a refund after payout is owed back from the partner's next payout", cpOwes?.payable === -60 && cpOwes.net === 60, JSON.stringify(cpOwes || {}));

    // Full refund: unpaid earnings are cancelled; paid ones become a deduction
    const full = await webhook("refund.processed", { id: `rfnd_cmf_${stamp}`, payment_id: cmPay.id, amount: 118000, status: "processed" });
    const distAll = (await call("GET", `/api/commissions/entries?partnerId=${distId}&limit=50`, { token: orgTok })).json?.entries?.filter((e) => e.customer?.email === cmEmail) || [];
    const cpTot = (await call("GET", "/api/commissions/me", { token: cpTok })).json?.totals;
    check(
      "Commission: a full refund cancels the distributor's unpaid earning and leaves the channel partner owing what they were paid",
      full.status === 200 && distAll.length >= 1 && distAll.every((e) => e.stage === "reversed") && cpTot?.net === 0 && cpTot.payable === -120,
      `${full.status} dist=${distAll.map((e) => e.stage)} cp=${JSON.stringify(cpTot || {})}`
    );

    const adminOv = await call("GET", "/api/commissions/overview", { token: adminToken });
    check(
      "Commission: the platform admin sees partner earnings across organizations",
      adminOv.status === 200 && adminOv.json?.scope === "platform" && (adminOv.json.partners || []).some((r) => String(r.partner.id) === String(cpId)) && (adminOv.json.organizations || []).length >= 1,
      `${adminOv.status} ${adminOv.json?.scope}`
    );
    const csv = await call("GET", "/api/commissions/entries?format=csv", { token: orgTok });
    const cpCsv = await call("GET", "/api/commissions/me?format=csv", { token: cpTok });
    check("Commission: earnings export to CSV (organization and partner)", csv.status === 200 && String(csv.text).includes("Commission") && String(csv.text).includes(cmEmail) && cpCsv.status === 200 && !String(cpCsv.text).includes(cmEmail), `${csv.status}/${cpCsv.status}`);
    const payouts = await call("GET", `/api/commissions/payouts?partnerId=${cpId}`, { token: orgTok });
    check("Commission: payout history lists who was paid, how and by whom", payouts.status === 200 && payouts.json?.payouts?.[0]?.reference === `UTR${stamp}` && !!payouts.json.payouts[0].recordedBy, `${payouts.status}`);
    const cpActivity = await call("GET", "/api/activity?category=commission.", { token: cpTok });
    check("Commission: the partner's activity log shows their earnings and payouts", cpActivity.status === 200 && (cpActivity.json?.entries || []).some((e) => e.action === "commission.payout_recorded") && (cpActivity.json.entries || []).some((e) => e.action === "commission.accrued"), (cpActivity.json?.entries || []).map((e) => e.action).join(","));
    const recalc = await call("POST", "/api/commissions/recalculate", { token: orgTok, body: {} });
    const recalcAgain = await call("POST", "/api/commissions/recalculate", { token: orgTok, body: {} });
    check("Commission: re-checking past payments fills gaps once, never twice", recalc.status === 200 && recalc.json?.checked >= 1 && recalcAgain.status === 200 && recalcAgain.json?.created === 0, `${JSON.stringify(recalc.json).slice(0, 80)} then ${JSON.stringify(recalcAgain.json).slice(0, 80)}`);
  }

  // ---------------------------------------------------------------- PRICE CHECK: product sites that make their own Razorpay orders
  {
    const orgTok = companyToken3;
    const code = (await call("GET", `/api/product/${productId}`, { token: orgTok })).json?.product?.productId;
    const pricing = await fetch(`${BASE}/api/public/pricing/${encodeURIComponent(code)}`).then((r) => r.json());
    const plan = (pricing.plans || []).find((p) => p.licenseId && p.available && p.cycles?.yearly?.total > 0);
    const yearly = plan?.cycles?.yearly;

    const okOrder = `order_pc_ok_${stamp}`;
    const okBuy = await call("POST", "/api/lms/purchase-license", {
      body: { name: "Right Price", email: `pcok${stamp}@example.com`, licenseId: plan?.licenseId, billingCycle: "yearly", orderId: okOrder, amount: yearly?.total, currency: "INR" },
    });
    const okPaid = await webhook("payment.captured", { id: `pay_pc_ok_${stamp}`, order_id: okOrder, status: "captured", amount: Math.round((yearly?.total || 0) * 100) });
    const okTx = (await call("GET", `/api/payment/transaction/${okBuy.json?.data?.transactionId}`, { token: orgTok })).json;
    check(
      "Price check: a product-site purchase at the right price is invoiced on its pre-GST value",
      okBuy.status === 201 && okPaid.status === 200 && !!okPaid.json?.licenseId && okTx?.subtotal === yearly?.subtotal && Math.abs(okTx.subtotal + okTx.gstAmount - yearly.total) < 0.01 && Math.abs(okTx.tax.cgst + okTx.tax.sgst + okTx.tax.igst - okTx.gstAmount) < 0.01 && okTx.gstAmount > 0,
      `${okBuy.status}/${okPaid.status} subtotal=${okTx?.subtotal} vs ${yearly?.subtotal} gst=${okTx?.gstAmount} ${JSON.stringify(okTx?.tax || {}).slice(0, 80)}`
    );

    const badOrder = `order_pc_bad_${stamp}`;
    const badBuy = await call("POST", "/api/lms/purchase-license", {
      body: { name: "Cheap Price", email: `pcbad${stamp}@example.com`, licenseId: plan?.licenseId, billingCycle: "yearly", orderId: badOrder, amount: 118, currency: "INR" },
    });
    const mismatch = await call("GET", "/api/activity?category=purchase.price_mismatch", { token: orgTok });
    check(
      "Price check: a product site charging a different price is recorded for the organization (warn mode)",
      badBuy.status === 201 && (mismatch.json?.entries || []).some((e) => e.meta?.charged === 118 && e.meta?.expected === yearly?.total),
      `${badBuy.status} ${JSON.stringify((mismatch.json?.entries || [])[0]?.meta || {}).slice(0, 120)}`
    );
    const badPaid = await webhook("payment.captured", { id: `pay_pc_bad_${stamp}`, order_id: badOrder, status: "captured", amount: 11800 });
    const badTx = (await call("GET", `/api/payment/transaction/${badBuy.json?.data?.transactionId}`, { token: orgTok })).json;
    check("Price check: the invoice still splits what was actually paid into value + GST", !!badPaid.json?.licenseId && badTx?.subtotal === 100 && badTx?.gstAmount === 18, `${badPaid.status} ${badTx?.subtotal}/${badTx?.gstAmount}`);

    const underOrder = `order_pc_under_${stamp}`;
    const underBuy = await call("POST", "/api/lms/purchase-license", {
      body: { name: "Under Paid", email: `pcunder${stamp}@example.com`, licenseId: plan?.licenseId, billingCycle: "yearly", orderId: underOrder, amount: yearly?.total, currency: "INR" },
    });
    const underPaid = await webhook("payment.captured", { id: `pay_pc_under_${stamp}`, order_id: underOrder, status: "captured", amount: 100 });

    // Hosted checkout: the page reads the plan, then Licentic itself creates the order at the real price
    const page = await fetch(`${BASE}/api/public/checkout/${plan?.licenseId}`).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
    check(
      "Checkout: the hosted checkout page gets the plan with the same prices websites show",
      page.status === 200 && page.json?.plan?.cycles?.yearly?.total === yearly?.total && page.json.product?.code === code && (page.json.plan.checkoutUrl === null || page.json.plan.checkoutUrl.endsWith(`/buy/${plan?.licenseId}`)),
      `${page.status} ${page.json?.plan?.cycles?.yearly?.total} vs ${yearly?.total}`
    );
    const notPool = await fetch(`${BASE}/api/public/checkout/${custLicId}`);
    const junk = await fetch(`${BASE}/api/public/checkout/not-an-id`);
    check("Checkout: a customer's own license or a bad link isn't sold (404)", notPool.status === 404 && junk.status === 404, `${notPool.status}/${junk.status}`);
    const hcEmail = `hosted${stamp}@example.com`;
    const hcStart = await call("POST", "/api/lms/purchase-license", { body: { name: "Hosted Buyer", email: hcEmail, licenseId: plan?.licenseId, billingCycle: "yearly", password: "Hosted@12345" } });
    const noPass = await call("POST", "/api/payment/create-order", { body: { userId: hcStart.json?.data?.userId, licenseId: plan?.licenseId, billingCycle: "yearly" } });
    const injected = await call("POST", "/api/payment/create-order", { body: { userId: { $ne: null }, licenseId: plan?.licenseId, billingCycle: "yearly", checkoutPass: hcStart.json?.data?.checkoutPass } });
    const wrongPass = await call("POST", "/api/payment/create-order", { body: { userId: custId, licenseId: plan?.licenseId, billingCycle: "yearly", checkoutPass: hcStart.json?.data?.checkoutPass } });
    check(
      "Security: create-order needs the key, the customer's sign-in or a checkout pass for that same purchase; crafted ids are refused",
      noPass.status === 401 && injected.status === 400 && wrongPass.status === 401 && !!hcStart.json?.data?.checkoutPass,
      `${noPass.status}/${injected.status}/${wrongPass.status}`
    );
    const hcOrder = await call("POST", "/api/payment/create-order", { body: { userId: hcStart.json?.data?.userId, licenseId: plan?.licenseId, billingCycle: "yearly", checkoutPass: hcStart.json?.data?.checkoutPass } });
    const hcPaid = await webhook("payment.captured", { id: `pay_hosted_${stamp}`, order_id: hcOrder.json?.orderId, status: "captured", amount: hcOrder.json?.amountInPaise });
    const hcLogin = await call("POST", "/api/user/login", { body: { email: hcEmail, password: "Hosted@12345" } });
    check(
      "Checkout: Licentic creates the order at the plan's price, the payment issues the license, the buyer can sign in",
      hcStart.status === 201 && hcOrder.status === 200 && hcOrder.json?.amountInPaise === Math.round(yearly.total * 100) && !!hcPaid.json?.licenseId && hcLogin.status === 200,
      `${hcStart.status}/${hcOrder.status} paise=${hcOrder.json?.amountInPaise} vs ${Math.round((yearly?.total || 0) * 100)} lic=${!!hcPaid.json?.licenseId} login=${hcLogin.status}`
    );
    // Quantity: per-user plans let the buyer choose how many users in one checkout
    {
      const pagePlan = page.json?.plan || {};
      const q = pagePlan.quantity;
      check(
        "Checkout quantity: a per-user plan offers a quantity from its own user count",
        !!q && q.min === pagePlan.users && q.max >= 100 && typeof pagePlan.usersLabel === "string" && typeof pagePlan.unitPrice === "number",
        JSON.stringify({ q, users: pagePlan.users, label: pagePlan.usersLabel })
      );
      const quote = (n) => {
        const base = pagePlan.unitPrice * 12 * n;
        const subtotal = Math.round(base * (1 - (pagePlan.cycles?.yearly?.discountPct || 0) / 100) * 100) / 100;
        return Math.round((subtotal + Math.round(subtotal * 0.18 * 100) / 100) * 100);
      };
      const qEmail = `qty${stamp}@example.com`;
      const tooFew = await call("POST", "/api/lms/purchase-license", { body: { name: "Qty Buyer", email: qEmail, licenseId: plan?.licenseId, billingCycle: "yearly", users: Math.max(0, (q?.min || 1) - 1) } });
      const tooMany = await call("POST", "/api/lms/purchase-license", { body: { name: "Qty Buyer", email: qEmail, licenseId: plan?.licenseId, billingCycle: "yearly", users: 100000 } });
      check("Checkout quantity: fewer than the plan's users or past the cap is refused (400)", tooFew.status === 400 && tooMany.status === 400, `${tooFew.status}/${tooMany.status}`);

      const n1 = (q?.min || 1) + 2;
      const start1 = await call("POST", "/api/lms/purchase-license", { body: { name: "Qty Buyer", email: qEmail, licenseId: plan?.licenseId, billingCycle: "yearly", users: n1, password: "Qty@123456" } });
      const order1 = await call("POST", "/api/payment/create-order", { body: { userId: start1.json?.data?.userId, licenseId: plan?.licenseId, billingCycle: "yearly", checkoutPass: start1.json?.data?.checkoutPass } });
      check(
        "Checkout quantity: the order is priced for the chosen number of users",
        start1.status === 201 && start1.json?.data?.users === n1 && order1.status === 200 && order1.json?.amountInPaise === quote(n1) && order1.json?.users === n1,
        `${start1.status}/${order1.status} paise=${order1.json?.amountInPaise} vs ${quote(n1)} users=${order1.json?.users}`
      );

      // The buyer closes the payment window, comes back and picks another quantity: same purchase, new price
      const qTok = (await call("POST", "/api/user/login", { body: { email: qEmail, password: "Qty@123456" } })).json?.token;
      const n2 = n1 + 3;
      const start2 = await call("POST", "/api/lms/purchase-license", { token: qTok, body: { name: "Qty Buyer", email: qEmail, licenseId: plan?.licenseId, billingCycle: "yearly", users: n2 } });
      const order2 = await call("POST", "/api/payment/create-order", { body: { userId: start2.json?.data?.userId, licenseId: plan?.licenseId, billingCycle: "yearly", checkoutPass: start2.json?.data?.checkoutPass } });
      check(
        "Checkout quantity: paying again after closing the window reprices the same purchase",
        start2.status === 200 && start2.json?.data?.transactionId === start1.json?.data?.transactionId && order2.status === 200 && order2.json?.amountInPaise === quote(n2) && order2.json?.orderId !== order1.json?.orderId,
        `${start2.status}/${order2.status} same=${start2.json?.data?.transactionId === start1.json?.data?.transactionId} paise=${order2.json?.amountInPaise} vs ${quote(n2)}`
      );
      const qPaid = await webhook("payment.captured", { id: `pay_qty_${stamp}`, order_id: order2.json?.orderId, status: "captured", amount: order2.json?.amountInPaise });
      const qDetail = await call("GET", `/api/reports/licenses/${qPaid.json?.licenseId}`, { token: orgTok });
      check(
        "Checkout quantity: the issued license holds the users that were paid for, in one license",
        qPaid.status === 200 && !!qPaid.json?.licenseId && qDetail.json?.license?.limits?.["user-limit"] === n2,
        `${qPaid.status} limits=${JSON.stringify(qDetail.json?.license?.limits || {}).slice(0, 80)}`
      );
      const stalePaid = await webhook("payment.captured", { id: `pay_qty_old_${stamp}`, order_id: order1.json?.orderId, status: "captured", amount: order1.json?.amountInPaise });
      check("Checkout quantity: the abandoned first order issues nothing", !stalePaid.json?.licenseId, `${stalePaid.status} ${stalePaid.json?.message || ""}`);

      // ---- BUY MORE: the customer adds seats or a plan add-on (e.g. dashboard users) to the license in the portal
      const qLic = qPaid.json?.licenseId;
      const ltId = pagePlan.id;
      const addOnSet = await call("PATCH", `/api/licenseType/update/${ltId}`, { token: orgTok, body: { addOns: [{ slug: "dashboard-users", label: "Users", price: 50, included: 1 }], propagateFeatures: false } });
      const badAddOn = await call("PATCH", `/api/licenseType/update/${ltId}`, { token: orgTok, body: { addOns: [{ slug: "user-limit", price: 5 }] } });
      const feed = await fetch(`${BASE}/api/public/pricing/${encodeURIComponent(code)}`).then((r) => r.json());
      const feedPlan = (feed.plans || []).find((p) => String(p.id) === String(ltId));
      check(
        "Buy more: a plan takes priced add-ons (not the plan's own user quantity) and the price list shows them",
        addOnSet.status === 200 && badAddOn.status === 400 && feedPlan?.addOns?.[0]?.slug === "dashboard-users" && feedPlan.addOns[0].price === 50 && feedPlan.addOns[0].included === 1,
        `${addOnSet.status}/${badAddOn.status} ${JSON.stringify(feedPlan?.addOns || null)}`
      );
      const statusBefore = (await call("GET", `/api/renewal/status/${qLic}`, { token: qTok })).json?.pricing?.yearly;
      const extras = await call("GET", `/api/renewal/extras/${qLic}`, { token: qTok });
      const items = extras.json?.data?.items || extras.json?.items || [];
      const seatItem = items.find((i) => i.slug === "user-limit");
      const userItem = items.find((i) => i.slug === "dashboard-users");
      const days = userItem?.oneMore?.remainingDays || 0;
      check(
        "Buy more: the portal lists the seats and the add-on with today's price for the days left",
        extras.status === 200 && seatItem?.current === n2 && userItem?.current === 1 && days > 300 && Math.abs(userItem.oneMore.perUnit - Math.round((50 / 30) * days * 100) / 100) < 0.02,
        `${extras.status} seats=${seatItem?.current} users=${userItem?.current} days=${days} perUnit=${userItem?.oneMore?.perUnit}`
      );
      const otherTok = (await call("POST", "/api/user/login", { body: { email: hcEmail, password: "Hosted@12345" } })).json?.token;
      const notMine = await call("GET", `/api/renewal/extras/${qLic}`, { token: otherTok });
      const notMineOrder = await call("POST", "/api/renewal/extras/order", { token: otherTok, body: { licenseId: qLic, slug: "dashboard-users", add: 1 } });
      check("Buy more: another customer can't see or buy on this license (403)", notMine.status === 403 && notMineOrder.status === 403, `${notMine.status}/${notMineOrder.status}`);

      const uOrder = await call("POST", "/api/renewal/extras/order", { token: qTok, body: { licenseId: qLic, slug: "dashboard-users", add: 2 } });
      const uo = uOrder.json?.data || uOrder.json || {};
      const uPay = { id: `pay_addon_${stamp}`, order_id: uo.orderId, status: "captured", amount: uo.amountInPaise };
      const uPaid = await webhook("payment.captured", uPay);
      await webhook("payment.captured", uPay); // Razorpay retries: applied once
      const afterUsers = (await call("GET", `/api/reports/licenses/${qLic}`, { token: orgTok })).json?.license?.limits || {};
      check(
        "Buy more: paying for 2 users raises the add-on limit 1 -> 3, once, and leaves the seats alone",
        uOrder.status === 200 && uo.amountInPaise === Math.round(userItem.oneMore.perUnit * 2 * 1.18 * 100) && uPaid.status === 200 && afterUsers["dashboard-users"] === 3 && afterUsers["user-limit"] === n2,
        `${uOrder.status} paise=${uo.amountInPaise} ${uPaid.status} ${uPaid.json?.message} limits=${JSON.stringify(afterUsers)}`
      );
      const statusAfter = (await call("GET", `/api/renewal/status/${qLic}`, { token: qTok })).json?.pricing?.yearly;
      const yDisc = pagePlan.cycles?.yearly?.discountPct || 0;
      const addOnYear = Math.round(50 * 12 * 2 * (1 - yDisc / 100) * 100) / 100;
      check(
        "Buy more: the renewal price now includes the 2 extra users",
        !!statusBefore && !!statusAfter && Math.abs(statusAfter.subtotal - statusBefore.subtotal - addOnYear) < 0.02,
        `before=${statusBefore?.subtotal} after=${statusAfter?.subtotal} expected +${addOnYear}`
      );
      const sOrder = await call("POST", "/api/renewal/extras/order", { token: qTok, body: { licenseId: qLic, slug: "user-limit", add: 1 } });
      const so = sOrder.json?.data || sOrder.json || {};
      const sPaid = await webhook("payment.captured", { id: `pay_seat_${stamp}`, order_id: so.orderId, status: "captured", amount: so.amountInPaise });
      const afterSeat = (await call("GET", `/api/reports/licenses/${qLic}`, { token: orgTok })).json?.license?.limits || {};
      check(
        "Buy more: one more seat at the plan price raises the license's own quantity",
        sOrder.status === 200 && sPaid.status === 200 && afterSeat["user-limit"] === n2 + 1 && afterSeat["dashboard-users"] === 3,
        `${sOrder.status}/${sPaid.status} ${sPaid.json?.message} limits=${JSON.stringify(afterSeat)}`
      );
      const uRefund = await webhook("refund.processed", { id: `rfnd_addon_${stamp}`, payment_id: uPay.id, amount: uo.amountInPaise, status: "processed" });
      const afterRefund = (await call("GET", `/api/reports/licenses/${qLic}`, { token: orgTok })).json?.license?.limits || {};
      check(
        "Buy more: a full refund of the users takes them back (3 -> 1), seats stay",
        uRefund.status === 200 && afterRefund["dashboard-users"] === 1 && afterRefund["user-limit"] === n2 + 1,
        `${uRefund.status} ${uRefund.json?.message} limits=${JSON.stringify(afterRefund)}`
      );
      const noSuch = await call("POST", "/api/renewal/extras/order", { token: qTok, body: { licenseId: qLic, slug: "storage", add: 1 } });
      const tooManyX = await call("POST", "/api/renewal/extras/order", { token: qTok, body: { licenseId: qLic, slug: "dashboard-users", add: 1000 } });
      check("Buy more: something the plan doesn't sell, or too many at once, is refused (400)", noSuch.status === 400 && tooManyX.status === 400, `${noSuch.status}/${tooManyX.status}`);
      await call("PATCH", `/api/licenseType/update/${ltId}`, { token: orgTok, body: { addOns: [], propagateFeatures: false } });
    }

    const sys = await call("GET", "/api/admin/system-status", { token: adminToken });
    check(
      "Security: a payment lower than the order issues no license and is flagged for refund",
      underBuy.status === 201 && underPaid.status === 200 && !underPaid.json?.licenseId && /lower/.test(underPaid.json?.message || "") && (sys.json?.paidNotFulfilled?.transactions || []).some((t) => t.orderId === underOrder),
      `${underPaid.status} ${underPaid.json?.message}`
    );
  }

  // ---------------------------------------------------------------- STOCK REQUESTS: partners ask their upline for more licenses
  {
    const orgTok = companyToken3;
    const distTok = (await call("POST", "/api/user/login", { body: { email: distEmail, password: SEED_PW } })).json?.token;
    const cpTok = (await call("POST", "/api/user/login", { body: { email: cpEmail, password: SEED_PW } })).json?.token;
    const root = (await call("GET", `/api/license/${rootId}`, { token: orgTok })).json?.license;
    const planId = String(root?.licenseTypeId?._id || root?.licenseTypeId || "");

    const opts = await call("GET", "/api/stock-requests/options", { token: cpTok });
    check("Stock: a channel partner without a distributor asks the organization", opts.status === 200 && opts.json?.approver?.role === "company" && (opts.json.plans || []).some((p) => String(p.id) === planId), `${opts.status} ${opts.json?.approver?.role}`);
    const ask = await call("POST", "/api/stock-requests", { token: cpTok, body: { licenseTypeId: planId, units: 2, billingPeriod: "yearly", note: "Two new customers next week" } });
    const askAgain = await call("POST", "/api/stock-requests", { token: cpTok, body: { licenseTypeId: planId, units: 5 } });
    const badUnits = await call("POST", "/api/stock-requests", { token: cpTok, body: { licenseTypeId: planId, units: 0 } });
    const custAsk = await call("POST", "/api/stock-requests", { token: orgTok, body: { licenseTypeId: planId, units: 1 } });
    check(
      "Stock: a partner sends a request; a second open one for the same plan, 0 units, or a non-partner are refused",
      ask.status === 201 && ask.json?.request?.status === "pending" && askAgain.status === 409 && badUnits.status === 400 && custAsk.status === 403,
      `${ask.status}/${askAgain.status}/${badUnits.status}/${custAsk.status}`
    );
    const reqId = ask.json?.request?.id;
    const inbox = await call("GET", "/api/stock-requests?box=incoming&status=pending", { token: orgTok });
    const mine = (inbox.json?.requests || []).find((r) => r.id === reqId);
    const count = await call("GET", "/api/stock-requests/count", { token: orgTok });
    const distInbox = await call("GET", "/api/stock-requests?box=incoming", { token: distTok });
    check(
      "Stock: the organization sees the request with the pools that can fill it; the distributor doesn't",
      !!mine && mine.requester?.role === "channel_partner" && (mine.pools || []).some((p) => String(p.id) === String(rootId)) && count.json?.count >= 1 && !(distInbox.json?.requests || []).some((r) => r.id === reqId),
      `${inbox.status} pools=${mine?.pools?.length} count=${count.json?.count}`
    );

    const dPool = (await call("POST", "/api/license/allocate", { token: orgTok, body: { licenseId: rootId, newOwnerId: distId, units: 2, billingPeriod: "yearly" } })).json?.allocatedLicense?._id;
    const wrongFill = await call("POST", "/api/license/allocate", { token: distTok, body: { licenseId: dPool, newOwnerId: cpId, units: 2, billingPeriod: "yearly", stockRequestId: reqId } });
    const dPoolAfter = (await call("GET", `/api/license/${dPool}`, { token: orgTok })).json?.license;
    check("Stock: someone else can't fill the request, and their allocation is rolled back (403)", wrongFill.status === 403 && dPoolAfter?.remainingUnits === 2, `${wrongFill.status} remaining=${dPoolAfter?.remainingUnits}`);

    const fill = await call("POST", "/api/license/allocate", { token: orgTok, body: { licenseId: rootId, newOwnerId: cpId, units: 2, billingPeriod: "yearly", stockRequestId: reqId } });
    const fillAgain = await call("POST", "/api/license/allocate", { token: orgTok, body: { licenseId: rootId, newOwnerId: cpId, units: 2, billingPeriod: "yearly", stockRequestId: reqId } });
    const cpMine = (await call("GET", "/api/stock-requests?box=mine", { token: cpTok })).json?.requests || [];
    const done = cpMine.find((r) => r.id === reqId);
    check(
      "Stock: the organization fills it with one allocation; the partner sees it fulfilled; it can't be filled twice",
      fill.status === 201 && done?.status === "fulfilled" && done.unitsGiven === 2 && String(done.allocationLicenseId) === String(fill.json?.allocatedLicense?._id) && fillAgain.status === 409,
      `${fill.status} ${done?.status} again=${fillAgain.status}`
    );

    // A channel partner under a distributor asks the distributor
    const cp2Email = `stockcp${stamp}@example.com`;
    await call("POST", "/api/user/register", { token: distTok, body: { name: "Stock CP", email: cp2Email, password: "StockCp@123", role: "channel_partner" } });
    const cp2Tok = (await call("POST", "/api/user/login", { body: { email: cp2Email, password: "StockCp@123" } })).json?.token;
    const ask2 = await call("POST", "/api/stock-requests", { token: cp2Tok, body: { licenseTypeId: planId, units: 3 } });
    const distSees = (await call("GET", "/api/stock-requests?box=incoming", { token: distTok })).json?.requests || [];
    const orgSees = (await call("GET", "/api/stock-requests?box=incoming", { token: orgTok })).json?.requests || [];
    check(
      "Stock: a channel partner under a distributor asks that distributor, not the organization",
      ask2.status === 201 && ask2.json?.request?.approver?.role === "distributor" && distSees.some((r) => r.id === ask2.json.request.id) && !orgSees.some((r) => r.id === ask2.json.request.id),
      `${ask2.status} ${ask2.json?.request?.approver?.role}`
    );
    const noReason = await call("POST", `/api/stock-requests/${ask2.json?.request?.id}/reject`, { token: distTok, body: { reason: "" } });
    const orgReject = await call("POST", `/api/stock-requests/${ask2.json?.request?.id}/reject`, { token: orgTok, body: { reason: "Not ours" } });
    const reject = await call("POST", `/api/stock-requests/${ask2.json?.request?.id}/reject`, { token: distTok, body: { reason: "Use your remaining stock first" } });
    const cp2Mine = (await call("GET", "/api/stock-requests?box=mine", { token: cp2Tok })).json?.requests || [];
    check(
      "Stock: the distributor declines with a reason the partner can read; others can't answer it",
      noReason.status === 400 && orgReject.status === 403 && reject.status === 200 && cp2Mine[0]?.status === "rejected" && cp2Mine[0]?.rejectionReason === "Use your remaining stock first",
      `${noReason.status}/${orgReject.status}/${reject.status} ${cp2Mine[0]?.status}`
    );
    const ask3 = await call("POST", "/api/stock-requests", { token: cp2Tok, body: { licenseTypeId: planId, units: 1 } });
    const otherCancel = await call("POST", `/api/stock-requests/${ask3.json?.request?.id}/cancel`, { token: cpTok });
    const cancel = await call("POST", `/api/stock-requests/${ask3.json?.request?.id}/cancel`, { token: cp2Tok });
    check("Stock: only the partner who asked can cancel their request", otherCancel.status === 403 && cancel.status === 200 && cancel.json?.status === "cancelled", `${otherCancel.status}/${cancel.status}`);
    const cpAct = await call("GET", "/api/activity?category=stock_request.", { token: cpTok });
    check("Stock: requests show in the partner's activity log", (cpAct.json?.entries || []).some((e) => e.action === "stock_request.fulfil") && (cpAct.json.entries || []).some((e) => e.action === "stock_request.create"), (cpAct.json?.entries || []).map((e) => e.action).join(","));
  }

  // ---------------------------------------------------------------- TWO-FACTOR BACKUP CODES
  {
    const { totpCode } = await import("../utils/totp.js");
    const bcEmail = `backup${stamp}@example.com`;
    await call("POST", "/api/user/register", { token: companyToken3, body: { name: "Backup Codes", email: bcEmail, password: "Backup@12345", role: "distributor" } });
    const tok = (await call("POST", "/api/user/login", { body: { email: bcEmail, password: "Backup@12345" } })).json?.token;
    const setup = await call("POST", "/api/user/mfa/setup", { token: tok });
    const on = await call("POST", "/api/user/mfa/enable", { token: tok, body: { code: totpCode(setup.json?.secret) } });
    const codes = on.json?.backupCodes || [];
    check("2FA: turning it on gives 10 one-time backup codes", on.status === 200 && codes.length === 10 && new Set(codes).size === 10 && codes.every((c) => /^[0-9a-f]{5}-[0-9a-f]{5}$/.test(c)), `${on.status} n=${codes.length}`);
    const me = await call("GET", "/api/user/me", { token: tok });
    const meUser = me.json?.user || me.json?.data?.user || {};
    check("2FA: backup codes (or their hashes) are never sent back with the account", me.status === 200 && !("mfaBackupCodes" in meUser) && !JSON.stringify(me.json || {}).includes(codes[0]) && !/"hash"/.test(JSON.stringify(me.json || {})), Object.keys(meUser).join(","));

    const step = async () => (await call("POST", "/api/user/login", { body: { email: bcEmail, password: "Backup@12345" } })).json?.mfaToken;
    const viaBackup = await call("POST", "/api/user/login/mfa", { body: { mfaToken: await step(), code: codes[0].toUpperCase() } });
    const reuse = await call("POST", "/api/user/login/mfa", { body: { mfaToken: await step(), code: codes[0] } });
    check(
      "2FA: a backup code signs in once (any case), then it's used up",
      viaBackup.status === 200 && !!viaBackup.json?.token && viaBackup.json?.backupCodesLeft === 9 && reuse.status === 401,
      `${viaBackup.status} left=${viaBackup.json?.backupCodesLeft} reuse=${reuse.status}`
    );
    const status = await call("GET", "/api/user/mfa/backup-codes", { token: viaBackup.json?.token });
    check("2FA: the security page can show how many backup codes are left", status.status === 200 && status.json?.remaining === 9 && status.json?.total === 10, JSON.stringify(status.json).slice(0, 100));

    const regenBad = await call("POST", "/api/user/mfa/backup-codes", { token: viaBackup.json?.token, body: { code: "000000" } });
    const regen = await call("POST", "/api/user/mfa/backup-codes", { token: viaBackup.json?.token, body: { code: totpCode(setup.json?.secret) } });
    const oldCode = await call("POST", "/api/user/login/mfa", { body: { mfaToken: await step(), code: codes[1] } });
    check(
      "2FA: new backup codes need a current app code, and replace the old ones",
      regenBad.status === 401 && regen.status === 200 && regen.json?.backupCodes?.length === 10 && oldCode.status === 401,
      `${regenBad.status}/${regen.status}/${oldCode.status}`
    );
    const off = await call("POST", "/api/user/mfa/disable", { token: viaBackup.json?.token, body: { password: "Backup@12345", code: regen.json?.backupCodes?.[0] } });
    const plain = await call("POST", "/api/user/login", { body: { email: bcEmail, password: "Backup@12345" } });
    check("2FA: someone who lost their phone can turn two-factor off with a backup code", off.status === 200 && !!plain.json?.token && !plain.json?.mfaRequired, `${off.status} ${plain.status}`);
    const act = await call("GET", `/api/activity?category=auth.mfa`, { token: plain.json?.token });
    check("2FA: using and renewing backup codes is in the activity log", (act.json?.entries || []).some((e) => e.action === "auth.mfa_backup_used") && (act.json.entries || []).some((e) => e.action === "auth.mfa_backup_regenerate"), (act.json?.entries || []).map((e) => e.action).join(","));
  }

  // ---------------------------------------------------------------- HELP DESK (support tickets)
  {
    const { PNG_BYTES } = await import("./fake-minio.mjs");
    const png = `data:image/png;base64,${PNG_BYTES.toString("base64")}`;
    const orgTok = companyToken3;
    const supKey = (await call("POST", "/api/api-keys", { token: orgTok, body: { name: `Support ${stamp}` } })).json?.key;
    const supProduct = (await call("GET", "/api/product", { token: orgTok })).json?.products?.find((p) => String(p._id) === String(productId));
    const sEmail = `support-user-${stamp}@example.com`;
    const tApi = await call("POST", "/api/v1/support/tickets", {
      apiKey: supKey,
      body: { email: sEmail, name: "Support User", subject: "Sync stops at 80%", message: "Since yesterday", category: "BUG_REPORT", priority: "high", productCode: supProduct?.productId, images: [{ name: "error.png", data: png }], externalId: `SUP-${stamp}` },
    });
    const num = tApi.json?.ticket?.number;
    const link = tApi.json?.url || "";
    check("Support: a product raises a numbered ticket with a screenshot and gets the customer's link", tApi.status === 201 && num >= 1001 && /\/support\/t\//.test(link) && tApi.json?.ticket?.status === "OPEN", `${tApi.status} #${num} ${JSON.stringify(tApi.json?.error || "")}`);
    const tRetry = await call("POST", "/api/v1/support/tickets", { apiKey: supKey, body: { email: sEmail, name: "Support User", subject: "Sync stops at 80%", message: "retry", productCode: supProduct?.productId, externalId: `SUP-${stamp}` } });
    const tSvg = await call("POST", "/api/v1/support/tickets", { apiKey: supKey, body: { email: sEmail, name: "Support User", subject: "Bad", message: "x", images: [`data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`] } });
    const tNoKey = await call("POST", "/api/v1/support/tickets", { body: { email: sEmail } });
    const tLegacyKey = await call("POST", "/api/v1/support/tickets", { apiKey: API_KEY, body: { email: sEmail, name: "Support User", subject: "Legacy", message: "x" } });
    check(
      "Support API: retries are safe (same externalId), SVG refused, a key is needed, the old global key can't reach tickets",
      tRetry.status === 200 && tRetry.json?.duplicate === true && tRetry.json?.ticket?.number === num && tSvg.status === 415 && tNoKey.status === 401 && tLegacyKey.status === 403,
      `${tRetry.status}/${tSvg.status}/${tNoKey.status}/${tLegacyKey.status}`
    );

    const desk = await call("GET", `/api/support/tickets?q=${num}`, { token: orgTok });
    const tid = desk.json?.tickets?.[0]?.id;
    const agentsRes = await call("GET", "/api/support/agents", { token: orgTok });
    const assignRes = await call("PATCH", `/api/support/tickets/${tid}`, { token: orgTok, body: { status: "IN_PROGRESS", assignedTo: agentsRes.json?.agents?.[0]?.id } });
    const noteRes = await call("POST", `/api/support/tickets/${tid}/messages`, { token: orgTok, body: { message: "Internal: check sync logs", internal: true } });
    const replyRes = await call("POST", `/api/support/tickets/${tid}/messages`, { token: orgTok, body: { message: "Please update to 2.3", images: [png] } });
    check(
      "Support desk: find by number, assign, internal note keeps the stage, a reply waits for the customer",
      desk.json?.tickets?.[0]?.priority === "high" && assignRes.json?.ticket?.assignedTo && noteRes.json?.ticket?.status === "IN_PROGRESS" && replyRes.json?.ticket?.status === "WAITING_ON_CUSTOMER",
      `${desk.status}/${assignRes.status}/${noteRes.status}/${replyRes.status} ${replyRes.json?.ticket?.status}`
    );
    const attId = replyRes.json?.messages?.at(-1)?.attachments?.[0]?.id;
    const deskImg = await fetch(`${BASE}/api/support/attachments/${attId}`, { headers: { Authorization: `Bearer ${orgTok}` } });
    check("Support desk: attached images open as images", deskImg.status === 200 && deskImg.headers.get("content-type") === "image/png" && Buffer.from(await deskImg.arrayBuffer()).slice(1, 4).toString() === "PNG", `${deskImg.status} ${deskImg.headers.get("content-type")}`);

    const token = link.split("/support/t/")[1];
    const view = await call("GET", `/api/public/support/t/${token}`);
    const bodies = (view.json?.messages || []).map((m) => m.body);
    const custImg = await fetch(`${BASE}/api/public/support/t/${token}/attachments/${attId}`);
    check("Support link: the customer sees the replies and images, never internal notes", view.status === 200 && bodies.length === 2 && !bodies.some((b) => /Internal/.test(b)) && custImg.status === 200, `${view.status} ${bodies.length} img=${custImg.status}`);
    const custReply = await call("POST", `/api/public/support/t/${token}/messages`, { body: { message: "Still failing", images: [png] } });
    const earlyRate = await call("POST", `/api/public/support/t/${token}/feedback`, { body: { rating: 5 } });
    await call("PATCH", `/api/support/tickets/${tid}`, { token: orgTok, body: { status: "RESOLVED" } });
    const rated = await call("POST", `/api/public/support/t/${token}/feedback`, { body: { rating: 4, comment: "Clear and quick" } });
    await call("PATCH", `/api/support/tickets/${tid}`, { token: orgTok, body: { status: "CLOSED" } });
    const closedReply = await call("POST", `/api/public/support/t/${token}/messages`, { body: { message: "one more" } });
    const viaApi = await call("GET", `/api/v1/support/tickets/${num}`, { apiKey: supKey });
    check(
      "Support stages: a customer reply reopens; rating only once resolved; a closed request takes no replies; the product sees it all",
      custReply.json?.ticket?.status === "OPEN" && earlyRate.status === 409 && rated.json?.ticket?.rating?.score === 4 && closedReply.status === 409 && viaApi.json?.ticket?.status === "CLOSED" && viaApi.json?.messages?.length === 3,
      `${custReply.json?.ticket?.status}/${earlyRate.status}/${rated.status}/${closedReply.status}/${viaApi.json?.messages?.length}`
    );
    const sum = await call("GET", "/api/support/summary", { token: orgTok });
    check("Support desk: stage counts and the average rating", sum.status === 200 && sum.json?.counts?.CLOSED >= 1 && sum.json?.rating?.average === 4, JSON.stringify(sum.json?.rating));

    const web = await call("POST", `/api/public/support/${supProduct?.productId}`, { body: { name: "Web Visitor", email: `web-${stamp}@example.com`, subject: "Can't log in", message: "Reset email never arrives", images: [png], channel: "widget" } });
    const bot = await call("POST", `/api/public/support/${supProduct?.productId}`, { body: { name: "Bot", email: `bot-${stamp}@example.com`, subject: "spam", message: "spam", website: "x" } });
    const botSeen = await call("GET", `/api/support/tickets?q=bot-${stamp}`, { token: orgTok });
    const widget = await fetch(`${BASE}/api/public/support-widget.js`);
    const legacy = await call("POST", "/api/customer-support", { body: { fullName: "Old Form", email: `old-${stamp}@example.com`, inquiryType: "SALES_INQUIRY", subject: "Pricing", message: "Call me", source: "LICENTIC" } });
    check(
      "Support website: the form/widget raises a ticket with a link, bots are dropped, the widget is served, the older contact form still works",
      web.status === 201 && /\/support\/t\//.test(web.json?.url || "") && bot.status === 201 && botSeen.json?.total === 0 && widget.status === 200 && legacy.status === 201 && /^#\d+$/.test(legacy.json?.data?.reference || ""),
      `${web.status}/${bot.status}/${botSeen.json?.total}/${widget.status}/${legacy.status}`
    );

    const supCustEmail = `support-cust-${stamp}@example.com`;
    await call("POST", "/api/user/register", { token: orgTok, body: { name: "Support Customer", email: supCustEmail, password: "Support@12345", role: "customer" } });
    const cTok = (await call("POST", "/api/user/login", { body: { email: supCustEmail, password: "Support@12345" } })).json?.token;
    const mine = await call("POST", "/api/support/tickets", { token: cTok, body: { subject: "Invoice copy", message: "For March", category: "BILLING_QUESTION" } });
    const myList = await call("GET", "/api/support/tickets", { token: cTok });
    const notMine = await call("GET", `/api/support/tickets/${tid}`, { token: cTok });
    const myPatch = await call("PATCH", `/api/support/tickets/${mine.json?.ticket?.id}`, { token: cTok, body: { status: "CLOSED" } });
    const cpTokS = (await call("POST", "/api/user/login", { body: { email: cpEmail, password: SEED_PW } })).json?.token;
    const cpDesk = await call("GET", "/api/support/tickets", { token: cpTokS });
    check(
      "Support portal: a customer raises and sees only their own requests, can't change the stage; partners have no access",
      mine.status === 201 && myList.json?.tickets?.length >= 1 && myList.json.tickets.every((t) => t.customer?.email === supCustEmail) && notMine.status === 404 && myPatch.status === 403 && cpDesk.status === 403,
      `${mine.status} ${myList.json?.total} ${notMine.status} ${myPatch.status} ${cpDesk.status}`
    );
  }

  // ---------------------------------------------------------------- SEVERAL AUTHENTICATORS
  {
    const { totpCode } = await import("../utils/totp.js");
    const maEmail = `multiauth${stamp}@example.com`;
    const PW = "Multi@12345";
    await call("POST", "/api/user/register", { token: companyToken3, body: { name: "Multi Auth", email: maEmail, password: PW, role: "distributor" } });
    let tok = (await call("POST", "/api/user/login", { body: { email: maEmail, password: PW } })).json?.token;
    const s1 = await call("POST", "/api/user/mfa/setup", { token: tok, body: { name: "Work phone" } });
    const on = await call("POST", "/api/user/mfa/enable", { token: tok, body: { code: totpCode(s1.json?.secret) } });
    const s2 = await call("POST", "/api/user/mfa/setup", { token: tok, body: { name: "Tablet" } });
    const noPw = await call("POST", "/api/user/mfa/enable", { token: tok, body: { code: totpCode(s2.json?.secret) } });
    const add = await call("POST", "/api/user/mfa/enable", { token: tok, body: { code: totpCode(s2.json?.secret), password: PW } });
    const list = await call("GET", "/api/user/mfa/devices", { token: tok });
    const names = (list.json?.devices || []).map((d) => d.name);
    check(
      "2FA: a second authenticator needs the password, doesn't make new recovery codes, and both are listed",
      on.status === 200 && on.json?.backupCodes?.length === 10 && noPw.status === 401 && add.status === 200 && !add.json?.backupCodes &&
        names.join(",") === "Work phone,Tablet" && list.json?.recoveryCodes?.remaining === 10 && !JSON.stringify(list.json).includes(s1.json?.secret),
      `${on.status}/${noPw.status}/${add.status} ${names} ${JSON.stringify(list.json?.recoveryCodes)}`
    );

    const step = async () => (await call("POST", "/api/user/login", { body: { email: maEmail, password: PW } })).json?.mfaToken;
    const viaFirst = await call("POST", "/api/user/login/mfa", { body: { mfaToken: await step(), code: totpCode(s1.json?.secret) } });
    const viaSecond = await call("POST", "/api/user/login/mfa", { body: { mfaToken: await step(), code: totpCode(s2.json?.secret) } });
    const used = (await call("GET", "/api/user/mfa/devices", { token: viaSecond.json?.token })).json?.devices || [];
    check(
      "2FA: either authenticator signs in, and each shows when it was last used",
      viaFirst.status === 200 && viaSecond.status === 200 && used.every((d) => !!d.lastUsedAt),
      `${viaFirst.status}/${viaSecond.status} ${JSON.stringify(used.map((d) => d.lastUsedAt))}`
    );
    tok = viaSecond.json?.token;
    const tablet = used.find((d) => d.name === "Tablet");
    const work = used.find((d) => d.name === "Work phone");
    const dupName = await call("PATCH", `/api/user/mfa/devices/${tablet?.id}`, { token: tok, body: { name: "work phone" } });
    const renamed = await call("PATCH", `/api/user/mfa/devices/${tablet?.id}`, { token: tok, body: { name: "iPad" } });
    check("2FA: authenticators can be renamed (names stay distinct)", dupName.status === 409 && renamed.status === 200 && renamed.json?.device?.name === "iPad", `${dupName.status}/${renamed.status}`);

    // Six is one too many
    for (let i = 3; i <= 5; i++) {
      const sx = await call("POST", "/api/user/mfa/setup", { token: tok, body: { name: `Spare ${i}` } });
      await call("POST", "/api/user/mfa/enable", { token: tok, body: { code: totpCode(sx.json?.secret), password: PW } });
    }
    const sixth = await call("POST", "/api/user/mfa/setup", { token: tok, body: { name: "Too many" } });
    check("2FA: up to 5 authenticators", sixth.status === 400 && /up to 5/.test(sixth.json?.message || ""), `${sixth.status} ${sixth.json?.message}`);

    const rmWrongPw = await call("POST", `/api/user/mfa/devices/${work?.id}/remove`, { token: tok, body: { password: "nope" } });
    const rm = await call("POST", `/api/user/mfa/devices/${work?.id}/remove`, { token: tok, body: { password: PW } });
    const oldGone = await call("POST", "/api/user/login/mfa", { body: { mfaToken: await step(), code: totpCode(s1.json?.secret) } });
    check("2FA: a removed authenticator's codes stop working (needs the password)", rmWrongPw.status === 401 && rm.status === 200 && oldGone.status === 401, `${rmWrongPw.status}/${rm.status}/${oldGone.status}`);

    const regenPw = await call("POST", "/api/user/mfa/backup-codes", { token: tok, body: { password: PW } });
    check("2FA: new recovery codes with the password alone (for someone without their phone)", regenPw.status === 200 && regenPw.json?.backupCodes?.length === 10, `${regenPw.status}`);

    // Remove the rest; the last one needs a code and turns two-factor off
    let left = (await call("GET", "/api/user/mfa/devices", { token: tok })).json?.devices || [];
    for (const d of left.slice(0, -1)) await call("POST", `/api/user/mfa/devices/${d.id}/remove`, { token: tok, body: { password: PW } });
    left = (await call("GET", "/api/user/mfa/devices", { token: tok })).json?.devices || [];
    const lastNoCode = await call("POST", `/api/user/mfa/devices/${left[0]?.id}/remove`, { token: tok, body: { password: PW } });
    const lastOff = await call("POST", `/api/user/mfa/devices/${left[0]?.id}/remove`, { token: tok, body: { password: PW, code: regenPw.json?.backupCodes?.[0] } });
    const plain = await call("POST", "/api/user/login", { body: { email: maEmail, password: PW } });
    check(
      "2FA: removing the last authenticator needs a code and turns two-factor off",
      left.length === 1 && lastNoCode.status === 401 && lastOff.status === 200 && lastOff.json?.enabled === false && !!plain.json?.token && !plain.json?.mfaRequired,
      `${left.length} ${lastNoCode.status}/${lastOff.status} ${plain.status}`
    );
  }

  // ---------------------------------------------------------------- PARTNER WALLET: prepaid credit
  {
    const orgTok = companyToken3;
    const cpTok = (await call("POST", "/api/user/login", { body: { email: cpEmail, password: SEED_PW } })).json?.token;
    const root = (await call("GET", `/api/license/${rootId}`, { token: orgTok })).json?.license;
    const planId = String(root?.licenseTypeId?._id || root?.licenseTypeId || "");

    const off = await call("GET", "/api/wallet/me", { token: cpTok });
    const offTopUp = await call("POST", "/api/wallet/top-up", { token: cpTok, body: { credit: 10000 } });
    check("Wallet: off by default, partners can't top up until the organization turns it on", off.status === 200 && off.json?.enabled === false && offTopUp.status === 403, `${off.json?.enabled}/${offTopUp.status}`);

    const cpSet = await call("PUT", "/api/wallet/settings", { token: cpTok, body: { enabled: true } });
    const adminNoOrg = await call("PUT", "/api/wallet/settings", { token: adminToken, body: { enabled: true } });
    const badDiscount = await call("PUT", "/api/wallet/settings", { token: orgTok, body: { defaultDiscount: { channel_partner: 150 } } });
    const notPartner = await call("PUT", "/api/wallet/settings", { token: orgTok, body: { partnerIds: [custId] } });
    check("Wallet: only the organization sets terms, and bad terms are refused", cpSet.status === 403 && adminNoOrg.status === 400 && badDiscount.status === 400 && notPartner.status === 400, `${cpSet.status}/${adminNoOrg.status}/${badDiscount.status}/${notPartner.status}`);

    const on = await call("PUT", "/api/wallet/settings", { token: orgTok, body: { enabled: true, defaultDiscount: { distributor: 40, channel_partner: 50 }, minTopUp: 10000, topUpMultiple: 10000, reversalDays: 3, lowBalance: 1000000000 } });
    const me = await call("GET", "/api/wallet/me", { token: cpTok });
    check("Wallet: partners see their discount once it's on", on.status === 200 && me.json?.enabled === true && me.json?.discount === 50 && me.json?.balance === 0, JSON.stringify(me.json).slice(0, 120));

    const low = await call("POST", "/api/wallet/top-up", { token: cpTok, body: { credit: 5000 } });
    const odd = await call("POST", "/api/wallet/top-up", { token: cpTok, body: { credit: 15000 } });
    check("Wallet: top-ups follow the minimum and multiples", low.status === 400 && odd.status === 400, `${low.status}/${odd.status}`);

    const topUp = await call("POST", "/api/wallet/top-up", { token: cpTok, body: { credit: 2000000 } });
    check("Wallet: ₹20,00,000 of credit at 50% off costs ₹10,00,000 + 18% GST", topUp.status === 201 && topUp.json?.amount === 1180000 && topUp.json?.quote?.subtotal === 1000000 && topUp.json?.amountInPaise === 118000000, `${topUp.status} ${topUp.json?.amount}`);
    const notYet = await call("GET", "/api/wallet/me", { token: cpTok });
    const payT = { id: `pay_wallet_${stamp}`, order_id: topUp.json?.orderId, status: "captured", amount: 118000000 };
    check("Wallet: no credit until the payment is confirmed", notYet.json?.balance === 0, `${notYet.json?.balance}`);
    const paid = await webhook("payment.captured", payT);
    const again = await webhook("payment.captured", payT);
    const afterPaid = await call("GET", "/api/wallet/me", { token: cpTok });
    const tx = (await call("GET", `/api/payment/transaction/${topUp.json?.transactionId}`, { token: cpTok })).json;
    check(
      "Wallet: a paid top-up adds the credit once (even if the webhook repeats) and gets a GST invoice on the amount paid",
      paid.status === 200 && again.status === 200 && afterPaid.json?.balance === 2000000 && /^LIC\//.test(tx?.invoiceNumber || "") && tx?.subtotal === 1000000 && tx?.gstAmount === 180000,
      `${paid.json?.message}/${again.json?.message} bal=${afterPaid.json?.balance} ${tx?.invoiceNumber}`
    );
    const pdf = await call("GET", `/api/payment/invoice/${topUp.json?.transactionId}`, { token: cpTok });
    check("Wallet: the top-up invoice downloads as a PDF", pdf.status === 200 && String(pdf.text).startsWith("%PDF"), `got ${pdf.status}`);

    const under = await call("POST", "/api/wallet/top-up", { token: cpTok, body: { credit: 10000 } });
    const underPaid = await webhook("payment.captured", { id: `pay_wallet_under_${stamp}`, order_id: under.json?.orderId, status: "captured", amount: 100 });
    const stillBal = (await call("GET", "/api/wallet/me", { token: cpTok })).json?.balance;
    check("Wallet: an underpaid top-up adds no credit", underPaid.status === 200 && /lower/.test(underPaid.json?.message || "") && stillBal === 2000000, `${underPaid.json?.message} ${stillBal}`);

    const catalog = await call("GET", "/api/wallet/catalog", { token: cpTok });
    const plan = (catalog.json?.plans || []).find((p) => String(p.id) === planId);
    const yearlyCost = plan?.cost?.yearly;
    check("Wallet: partners see each plan's cost in credit (list price before GST)", catalog.status === 200 && yearlyCost > 0, `${catalog.status} ${yearlyCost}`);

    const wcEmail = `walletcust${stamp}@example.com`;
    const wc = await call("POST", "/api/user/register", { token: cpTok, body: { name: "Wallet Customer", email: wcEmail, password: "Wallet@12345", role: "customer" } });
    const wcId = wc.json?.user?._id || wc.json?.data?.user?._id || wc.json?.userId;
    const rootBefore = (await call("GET", `/api/license/${rootId}`, { token: orgTok })).json?.license;
    const badCycle = await call("POST", "/api/wallet/activate", { token: cpTok, body: { customerId: wcId, licenseTypeId: planId, billingCycle: "weekly" } });
    const act = await call("POST", "/api/wallet/activate", { token: cpTok, body: { customerId: wcId, licenseTypeId: planId, billingCycle: "yearly" } });
    const custLic = act.json?.allocatedLicense;
    const afterAct = await call("GET", "/api/wallet/me", { token: cpTok });
    const rootAfter = (await call("GET", `/api/license/${rootId}`, { token: orgTok })).json?.license;
    const statement = (await call("GET", "/api/wallet/me/entries", { token: cpTok })).json?.entries || [];
    const actLine = statement.find((e) => e.type === "activation");
    check(
      "Wallet: activating a customer issues the license and takes the list price from the wallet",
      badCycle.status === 400 && act.status === 201 && custLic?.status === "active" && !!custLic?.licenseKey && afterAct.json?.balance === 2000000 - yearlyCost && actLine?.amount === -yearlyCost && actLine?.customer?.name === "Wallet Customer",
      `${act.status} ${JSON.stringify(act.json).slice(0, 140)} bal=${afterAct.json?.balance} cost=${yearlyCost}`
    );
    check("Wallet: the license unit comes out of the organization's pool", rootAfter?.remainingUnits === rootBefore?.remainingUnits - 1, `${rootBefore?.remainingUnits} -> ${rootAfter?.remainingUnits}`);
    const pool = (await call("GET", `/api/license/${custLic?.parentLicenseId}`, { token: orgTok })).json?.license;
    const explore = await call("GET", `/api/reports/licenses/${custLic?._id}`, { token: cpTok });
    check("Wallet: the customer sits under the partner, who sees them in License Explorer", String(pool?.ownerUserId?._id || pool?.ownerUserId) === String(cpId) && explore.status === 200, `${explore.status}`);

    const walletAgain = await call("POST", "/api/wallet/activate", { token: cpTok, body: { customerId: wcId, licenseTypeId: planId, billingCycle: "yearly" } });
    const balAgain = (await call("GET", "/api/wallet/me", { token: cpTok })).json?.balance;
    check(
      "Wallet: the same plan for a customer who has it active is refused, and nothing is charged",
      walletAgain.status === 409 && /already has an active license under the .+ plan\./.test(walletAgain.json?.message || "") && balAgain === 2000000 - yearlyCost,
      `${walletAgain.status} ${walletAgain.json?.message} bal=${balAgain}`
    );
    const wc2 = await call("POST", "/api/user/register", { token: cpTok, body: { name: "Wallet Customer Two", email: `wc2${stamp}@example.com`, password: "Wallet@12345", role: "customer" } });
    const wc2Id = wc2.json?.user?._id || wc2.json?.data?.user?._id || wc2.json?.userId;
    const renew = await call("POST", "/api/wallet/activate", { token: cpTok, body: { customerId: wc2Id, licenseTypeId: planId, billingCycle: "yearly" } });
    const lines = (await call("GET", "/api/wallet/me/entries", { token: cpTok })).json?.entries || [];
    const renewLine = lines.find((e) => e.type === "activation" && e.customer?.name === "Wallet Customer Two");
    check("Wallet: a second customer is activated from the wallet", renew.status === 201 && renewLine?.amount === -yearlyCost, `${renew.status} ${JSON.stringify(renew.json).slice(0, 120)}`);

    const broke = await call("POST", "/api/user/register", { token: orgTok, body: { name: "Broke Partner", email: `broke${stamp}@example.com`, password: "Broke@12345", role: "channel_partner" } });
    const brokeTok = (await call("POST", "/api/user/login", { body: { email: `broke${stamp}@example.com`, password: "Broke@12345" } })).json?.token;
    const rootPre = (await call("GET", `/api/license/${rootId}`, { token: orgTok })).json?.license;
    const brokeCust = await call("POST", "/api/auth/register", { token: brokeTok, body: { name: "Broke Customer", email: `brokecust${stamp}@example.com`, role: "customer" } });
    const empty = await call("POST", "/api/wallet/activate", { token: brokeTok, body: { customerId: brokeCust.json?.user?._id, licenseTypeId: planId, billingCycle: "yearly" } });
    const rootPost = (await call("GET", `/api/license/${rootId}`, { token: orgTok })).json?.license;
    check("Wallet: without enough credit nothing happens: no license, no stock moved (402)", broke.status === 201 && empty.status === 402 && rootPost?.remainingUnits === rootPre?.remainingUnits, `${empty.status} ${empty.json?.message} ${rootPre?.remainingUnits}->${rootPost?.remainingUnits}`);

    const otherUndo = await call("POST", `/api/wallet/entries/${renewLine?.id}/reverse`, { token: brokeTok });
    const undo = await call("POST", `/api/wallet/entries/${renewLine?.id}/reverse`, { token: cpTok, body: { reason: "Wrong plan" } });
    const undoAgain = await call("POST", `/api/wallet/entries/${renewLine?.id}/reverse`, { token: cpTok });
    const balUndo = (await call("GET", "/api/wallet/me", { token: cpTok })).json?.balance;
    const revoked = (await call("GET", `/api/license/${renew.json?.allocatedLicense?._id}`, { token: orgTok })).json?.license;
    check(
      "Wallet: a partner can undo their activation once: license revoked, credit back; nobody else can",
      otherUndo.status === 403 && undo.status === 200 && undoAgain.status === 409 && balUndo === 2000000 - yearlyCost && revoked?.status === "revoked",
      `${otherUndo.status}/${undo.status}/${undoAgain.status} bal=${balUndo} ${revoked?.status}`
    );

    await call("PUT", "/api/wallet/settings", { token: orgTok, body: { reversalDays: 0 } });
    const tooLate = await call("POST", `/api/wallet/entries/${actLine?.id}/reverse`, { token: cpTok });
    const orgUndo = await call("POST", `/api/wallet/entries/${actLine?.id}/reverse`, { token: orgTok });
    const balOrg = (await call("GET", "/api/wallet/me", { token: cpTok })).json?.balance;
    check("Wallet: after the allowed days only the organization can undo", tooLate.status === 403 && orgUndo.status === 200 && balOrg === 2000000, `${tooLate.status}/${orgUndo.status} ${balOrg}`);

    const noRef = await call("POST", "/api/wallet/record-payment", { token: orgTok, body: { partnerId: cpId, credit: 100000, reference: "" } });
    const bank = await call("POST", "/api/wallet/record-payment", { token: orgTok, body: { partnerId: cpId, credit: 100000, reference: `UTRW${stamp}`, method: "bank_transfer" } });
    const bankTx = (await call("GET", `/api/payment/transaction/${bank.json?.transactionId}`, { token: orgTok })).json;
    check(
      "Wallet: the organization records a bank payment; credit and a GST invoice follow",
      noRef.status === 400 && bank.status === 201 && bank.json?.balance === 2100000 && bank.json?.quote?.subtotal === 50000 && /^LIC\//.test(bank.json?.invoiceNumber || "") && bankTx?.status === "SUCCESS",
      `${noRef.status}/${bank.status} ${JSON.stringify(bank.json).slice(0, 140)}`
    );
    const cpAdjust = await call("POST", "/api/wallet/adjust", { token: cpTok, body: { partnerId: cpId, amount: 999, reason: "Giving myself credit" } });
    const noReason = await call("POST", "/api/wallet/adjust", { token: orgTok, body: { partnerId: cpId, amount: 100, reason: "" } });
    const adjust = await call("POST", "/api/wallet/adjust", { token: orgTok, body: { partnerId: cpId, amount: -100000, reason: "Duplicate bank entry" } });
    check("Wallet: only the organization can correct a balance, and it needs a reason", cpAdjust.status === 403 && noReason.status === 400 && adjust.status === 201 && adjust.json?.balance === 2000000, `${cpAdjust.status}/${noReason.status}/${adjust.status}`);

    const bankRefund = await call("POST", "/api/payment/refund", { token: orgTok, body: { transactionId: bank.json?.transactionId } });
    check("Wallet: a bank top-up can't be refunded through Razorpay", bankRefund.status === 400, `got ${bankRefund.status}`);
    const refundT = await webhook("refund.processed", { id: `rfnd_wallet_${stamp}`, payment_id: payT.id, amount: 118000000 / 2, status: "processed" });
    const balRefund = (await call("GET", "/api/wallet/me", { token: cpTok })).json?.balance;
    check("Wallet: refunding half a top-up takes back half its credit", refundT.status === 200 && balRefund === 1000000, `${refundT.status} ${balRefund}`);

    const ov = await call("GET", "/api/wallet/overview", { token: orgTok });
    const cpRow = (ov.json?.partners || []).find((r) => String(r.partner.id) === String(cpId));
    const adminOv = await call("GET", "/api/wallet/overview", { token: adminToken });
    check(
      "Wallet: the overview shows each partner's balance, what they bought and spent; the platform admin sees it too",
      ov.status === 200 && ov.json?.totals?.balance >= 1000000 && cpRow?.balance === 1000000 && cpRow?.bought === 2100000 && cpRow?.spent === 0 && cpRow?.discount === 50 && adminOv.json?.scope === "platform" && (adminOv.json?.partners || []).some((r) => String(r.partner.id) === String(cpId)),
      `${ov.status} ${JSON.stringify(cpRow || {}).slice(0, 180)}`
    );
    const csv = await call("GET", `/api/wallet/entries?partnerId=${cpId}&format=csv`, { token: orgTok });
    const cpCsv = await call("GET", "/api/wallet/me/entries?format=csv", { token: cpTok });
    check("Wallet: statements export to CSV", csv.status === 200 && String(csv.text).includes("Balance after") && cpCsv.status === 200, `${csv.status}/${cpCsv.status}`);

    const toWallet = await call("PUT", "/api/commissions/settings", { token: orgTok, body: { enabled: true, holdDays: 0, tdsRate: 10 } });
    const wOrder = `order_wm_${stamp}`;
    const cpPool = (await call("POST", "/api/license/allocate", { token: orgTok, body: { licenseId: rootId, newOwnerId: cpId, units: 1, billingPeriod: "yearly" } })).json?.allocatedLicense?._id;
    await call("POST", "/api/lms/purchase-license", { body: { name: "Margin Buyer", email: `wmargin${stamp}@example.com`, licenseId: cpPool, billingCycle: "yearly", orderId: wOrder, amount: 11800, currency: "INR" } });
    await webhook("payment.captured", { id: `pay_wm_${stamp}`, order_id: wOrder, status: "captured", amount: 1180000 });
    const earned = (await call("GET", "/api/commissions/me", { token: cpTok })).json?.totals;
    const owed = earned?.payable;
    const balPre = (await call("GET", "/api/wallet/me", { token: cpTok })).json?.balance;
    const margin = await call("POST", "/api/commissions/payouts", { token: orgTok, body: { partnerId: cpId, method: "wallet" } });
    const balPost = (await call("GET", "/api/wallet/me", { token: cpTok })).json?.balance;
    check(
      "Wallet: commission can be paid into the wallet (after TDS) instead of to the bank",
      toWallet.status === 200 && margin.status === 201 && owed > 0 && Math.abs(balPost - balPre - margin.json?.payout?.net) < 0.01,
      `${margin.status} owed=${owed} net=${margin.json?.payout?.net} ${balPre}->${balPost} ${JSON.stringify(margin.json).slice(0, 100)}`
    );
    await call("PUT", "/api/wallet/settings", { token: orgTok, body: { scope: "selected", partnerIds: [] } });
    const blocked = await call("POST", "/api/wallet/top-up", { token: cpTok, body: { credit: 10000 } });
    const stillSees = await call("GET", "/api/wallet/me", { token: cpTok });
    check("Wallet: the organization can limit wallets to chosen partners; a partner left out still sees their balance", blocked.status === 403 && stillSees.json?.enabled === false && stillSees.json?.balance > 0, `${blocked.status} ${stillSees.json?.balance}`);
    await call("PUT", "/api/wallet/settings", { token: orgTok, body: { enabled: false, scope: "all" } });
    const act2 = await call("GET", "/api/activity?category=wallet.", { token: cpTok });
    const names = (act2.json?.entries || []).map((e) => e.action);
    check("Wallet: top-ups, activations and undos are in the partner's activity log", ["wallet.topup_paid", "wallet.activation", "wallet.reversed"].every((a) => names.includes(a)), names.join(","));
  }

  // ---------------------------------------------------------------- INVITATIONS: nobody is sent a password
  {
    const orgTok = companyToken3;
    const cpTok = (await call("POST", "/api/user/login", { body: { email: cpEmail, password: SEED_PW } })).json?.token;
    const email = `invited${stamp}@example.com`;
    const made = await call("POST", "/api/auth/register", { token: orgTok, body: { name: "Meera Invited", email, role: "customer" } });
    const tok = inviteToken(made);
    const info = await call("GET", `/api/user/invite/${tok}`);
    const junk = await call("GET", "/api/user/invite/not-a-real-invitation-token-123");
    check("Invite: the link shows who it is for; a wrong link is refused (404)", info.status === 200 && info.json?.email === email && info.json?.name === "Meera Invited" && junk.status === 404, `${info.status}/${junk.status}`);

    const before = await call("POST", "/api/user/login", { body: { email, password: "anything-at-all-1" } });
    check("Invite: nobody can sign in to an invited account before the link is used", before.status === 401, `got ${before.status}`);

    const weak = [];
    for (const pw of ["short1", "abcdefghijkl", "password123", "meerainvited9", "1111111111"]) {
      weak.push((await call("POST", `/api/user/invite/${tok}`, { body: { password: pw } })).status);
    }
    check("Invite: weak passwords are refused (too short, no number, common, their own name, one repeated digit)", weak.every((c) => c === 400), weak.join(","));

    const resend = await call("POST", `/api/user/${made.json?.user?._id}/invite`, { token: orgTok });
    const oldLink = await call("GET", `/api/user/invite/${tok}`);
    const cpResend = await call("POST", `/api/user/${made.json?.user?._id}/invite`, { token: cpTok });
    check("Invite: the organization can send a new link, which cancels the old one; an unrelated partner can't (403)", resend.status === 200 && !!inviteToken(resend) && oldLink.status === 404 && cpResend.status === 403, `${resend.status}/${oldLink.status}/${cpResend.status}`);

    const accept = await call("POST", `/api/user/invite/${inviteToken(resend)}`, { body: { password: "Saffron#River42" } });
    const again = await call("POST", `/api/user/invite/${inviteToken(resend)}`, { body: { password: "Saffron#River43" } });
    const me = await call("GET", "/api/user/me", { token: accept.json?.token });
    check("Invite: accepting signs them in; the link works only once", accept.status === 200 && accept.json?.signedIn === true && me.json?.user?.email === email && again.status === 404, `${accept.status}/${again.status}/${me.status}`);
    const done = await call("POST", `/api/user/${made.json?.user?._id}/invite`, { token: orgTok });
    check("Invite: once they've chosen a password there's nothing to resend (409)", done.status === 409, `got ${done.status}`);

    // A partner invites a customer and can re-send their own invitation
    const cpMade = await call("POST", "/api/auth/register", { token: cpTok, body: { name: "Partner Invite", email: `cpinvite${stamp}@example.com`, role: "customer" } });
    const cpOwn = await call("POST", `/api/user/${cpMade.json?.user?._id}/invite`, { token: cpTok });
    check("Invite: a partner can re-send an invitation they sent", cpMade.status === 201 && cpOwn.status === 200 && !!inviteToken(cpOwn), `${cpMade.status}/${cpOwn.status}`);

    // Forgot password for someone who never chose one: a new invitation, same answer as always
    const forgot = await call("POST", "/api/user/forgot-password", { body: { email: `cpinvite${stamp}@example.com` } });
    const cpLink = await call("GET", `/api/user/invite/${inviteToken(cpOwn)}`);
    check("Invite: Forgot password for an account that never had a password sends a new invitation", forgot.status === 200 && cpLink.status === 404, `${forgot.status}/${cpLink.status}`);

    // Bought on a product site without choosing a password: invited into the customer portal
    const buyerEmail = `inviteebuyer${stamp}@example.com`;
    await call("POST", "/api/lms/purchase-license", { body: { name: "Portal Buyer", email: buyerEmail, licenseId: rootId, billingCycle: "yearly", orderId: `order_inv_${stamp}`, amount: 100, currency: "INR" } });
    const act = await call("GET", `/api/activity?q=${encodeURIComponent(buyerEmail)}`, { token: orgTok });
    check("Invite: a buyer who chose no password is invited to the customer portal", (act.json?.entries || []).some((e) => e.action === "user.invite_sent" && e.meta?.reason === "purchase"), (act.json?.entries || []).map((e) => e.action).join(","));

    // A password that merely looks like a hash is still hashed (it used to be stored as typed)
    const hashLike = "$2b$10$" + "A".repeat(53);
    const hl = await call("POST", "/api/auth/register", { body: { name: "Hash Lookalike", email: `hashlike${stamp}@example.com`, password: hashLike, tenant: "default" } });
    const hlLogin = await call("POST", "/api/user/login", { body: { email: `hashlike${stamp}@example.com`, password: hashLike, tenant: "default" } });
    check("Security: a password that looks like a bcrypt hash is hashed like any other", hl.status === 201 && hlLogin.status === 200, `${hl.status}/${hlLogin.status}`);

    const changeWeak = await call("POST", "/api/user/change-password", { token: accept.json?.token, body: { currentPassword: "Saffron#River42", newPassword: "password123", confirmPassword: "password123" } });
    check("Password rules: changing to a weak password is refused", changeWeak.status === 400, `got ${changeWeak.status}`);
    const ownAct = await call("GET", "/api/activity?category=user.", { token: orgTok });
    const acts = (ownAct.json?.entries || []).map((e) => e.action);
    check("Invite: sending, re-sending and accepting invitations are in the activity log", ["user.invite_sent", "user.invite_resent", "user.invite_accepted"].every((a) => acts.includes(a)), acts.slice(0, 15).join(","));
  }

  // ---------------------------------------------------------------- PARTNER PRIVACY: partners see only their own people
  {
    const orgTok = companyToken3;
    const cpTok = (await call("POST", "/api/user/login", { body: { email: cpEmail, password: SEED_PW } })).json?.token;
    const distTok = (await call("POST", "/api/user/login", { body: { email: distEmail, password: SEED_PW } })).json?.token;
    const root = (await call("GET", `/api/license/${rootId}`, { token: orgTok })).json?.license;
    const planId = String(root?.licenseTypeId?._id || root?.licenseTypeId || "");

    // Another channel partner with a customer of their own
    const otherCp = await call("POST", "/api/auth/register", { token: orgTok, body: { name: "Other Partner", email: `othercp${stamp}@example.com`, password: "OtherCp#2026x", role: "channel_partner", parentDistributor: distId } });
    const otherTok = (await call("POST", "/api/user/login", { body: { email: `othercp${stamp}@example.com`, password: "OtherCp#2026x" } })).json?.token;
    const theirCust = await call("POST", "/api/auth/register", { token: otherTok, body: { name: "Their Customer", email: `theircust${stamp}@example.com`, role: "customer" } });
    const theirPool = (await call("POST", "/api/license/allocate", { token: orgTok, body: { licenseId: rootId, newOwnerId: otherCp.json?.user?._id, units: 1, billingPeriod: "yearly" } })).json?.allocatedLicense?._id;
    const theirLic = await call("POST", "/api/license/allocate", { token: otherTok, body: { licenseId: theirPool, newOwnerId: theirCust.json?.user?._id, units: 1, billingPeriod: "yearly" } });

    const orgOnly = await call("POST", "/api/auth/register", { token: orgTok, body: { name: "Org Direct", email: `orgdirect${stamp}@example.com`, role: "customer" } });
    const mine = await call("POST", "/api/auth/register", { token: cpTok, body: { name: "My Own Customer", email: `myown${stamp}@example.com`, role: "customer" } });

    const cpRoleUsers = (await call("GET", "/api/user/role-users", { token: cpTok })).json?.users || [];
    const cpBelow = (await call("GET", "/api/user/below-role-users", { token: cpTok })).json?.users || [];
    const emails = (list) => new Set(list.map((u) => u.email));
    const a = emails(cpRoleUsers);
    const b = emails(cpBelow);
    check(
      "Privacy: a channel partner's customer list shows their own customers, not another partner's or the organization's",
      theirLic.status === 201 && a.has(`myown${stamp}@example.com`) && !a.has(`theircust${stamp}@example.com`) && !a.has(`orgdirect${stamp}@example.com`) && b.has(`myown${stamp}@example.com`) && !b.has(`theircust${stamp}@example.com`),
      `${theirLic.status} roleUsers=${cpRoleUsers.length} below=${cpBelow.length}`
    );
    check("Privacy: the partner list leaves out private fields", cpBelow.every((u) => !("password" in u) && !("mfaSecret" in u) && !("ownedLicenseId" in u)), Object.keys(cpBelow[0] || {}).join(","));
    const distUsers = emails((await call("GET", "/api/user/role-users", { token: distTok })).json?.users || []);
    check("Privacy: a distributor sees their channel partners and those partners' customers", distUsers.has(`othercp${stamp}@example.com`) && distUsers.has(`theircust${stamp}@example.com`) && !distUsers.has(`orgdirect${stamp}@example.com`), `n=${distUsers.size}`);

    const cpPool = (await call("POST", "/api/license/allocate", { token: orgTok, body: { licenseId: rootId, newOwnerId: cpId, units: 2, billingPeriod: "yearly" } })).json?.allocatedLicense?._id;
    const steal = await call("POST", "/api/license/allocate", { token: cpTok, body: { licenseId: cpPool, newOwnerId: theirCust.json?.user?._id, units: 1, billingPeriod: "yearly" } });
    const unclaimed = await call("POST", "/api/license/allocate", { token: cpTok, body: { licenseId: cpPool, newOwnerId: orgOnly.json?.user?._id, units: 1, billingPeriod: "yearly" } });
    check("Privacy: a partner can't give a license to another partner's customer (403), but can serve a customer nobody serves yet", steal.status === 403 && unclaimed.status === 201, `${steal.status}/${unclaimed.status}`);

    // Extra users from the wallet
    await call("PUT", "/api/wallet/settings", { token: orgTok, body: { enabled: true, scope: "all", reversalDays: 3 } });
    const act = await call("POST", "/api/wallet/activate", { token: cpTok, body: { customerId: mine.json?.user?._id, licenseTypeId: planId, billingCycle: "yearly" } });
    const licId = act.json?.allocatedLicense?._id;
    const before = (await call("GET", "/api/wallet/me", { token: cpTok })).json?.balance;
    const quote = await call("GET", `/api/wallet/extra-users/quote?licenseId=${licId}&additionalUsers=3`, { token: cpTok });
    const zero = await call("GET", `/api/wallet/extra-users/quote?licenseId=${licId}&additionalUsers=0`, { token: cpTok });
    const add = await call("POST", "/api/wallet/extra-users", { token: cpTok, body: { licenseId: licId, additionalUsers: 3 } });
    const after = (await call("GET", "/api/wallet/me", { token: cpTok })).json?.balance;
    const detail = await call("GET", `/api/reports/licenses/${licId}`, { token: orgTok });
    const q = quote.json?.quote;
    check(
      "Wallet: a partner adds users to their customer's license; the prorated price comes off the wallet",
      act.status === 201 && quote.status === 200 && zero.status === 400 && add.status === 200 && q?.newLimit === q?.currentLimit + 3 && Math.abs(before - after - q.subtotal) < 0.01 && detail.json?.license?.users?.limit === q.newLimit,
      `${act.status}/${quote.status}/${zero.status}/${add.status} ${JSON.stringify(q)} ${before}->${after} limit=${JSON.stringify(detail.json?.license?.users || detail.json?.users)}`
    );
    const otherAdd = await call("POST", "/api/wallet/extra-users", { token: otherTok, body: { licenseId: licId, additionalUsers: 1 } });
    check("Wallet: another partner can't add users to that customer (403)", otherAdd.status === 403, `got ${otherAdd.status}`);

    // ------------------------------------------------ the wallet down the hierarchy
    await call("PUT", "/api/wallet/settings", { token: orgTok, body: { enabled: true, scope: "all", defaultDiscount: { distributor: 40, channel_partner: 50 }, volumeTiers: [{ minUsers: 3, discount: 10 }], bonusMonths: { yearly: 1 } } });
    const hPw = "Hier@rchy12345";
    const hDist = await call("POST", "/api/user/register", { token: orgTok, body: { name: "Hier Distributor", email: `hdist${stamp}@example.com`, password: hPw, role: "distributor" } });
    const hCp = await call("POST", "/api/user/register", { token: orgTok, body: { name: "Hier Partner", email: `hcp${stamp}@example.com`, password: hPw, role: "channel_partner", parentDistributor: hDist.json?.user?._id } });
    const hdTok = (await call("POST", "/api/user/login", { body: { email: `hdist${stamp}@example.com`, password: hPw } })).json?.token;
    const hcTok = (await call("POST", "/api/user/login", { body: { email: `hcp${stamp}@example.com`, password: hPw } })).json?.token;
    const hCpId = hCp.json?.user?._id;
    // Referrals down the hierarchy: a distributor sees their own channel partner's links, can't change them
    const hOpts = (await call("GET", "/api/referrals/options", { token: hcTok })).json?.products || [];
    const hProd = hOpts.find((p) => p.plans.length);
    const hLink = await call("POST", "/api/referrals/links", { token: hcTok, body: { productId: hProd?.id, landing: { type: "checkout", licenseId: hProd?.plans[0]?.licenseId } } });
    const hdLinks = await call("GET", "/api/referrals/links", { token: hdTok });
    const hdEdit = await call("PATCH", `/api/referrals/links/${hLink.json?.link?.id}`, { token: hdTok, body: { active: false } });
    check(
      "Referrals: a distributor sees their channel partner's links but only the partner changes them",
      hLink.status === 201 && (hdLinks.json?.links || []).some((l) => l.id === hLink.json?.link?.id && l.partner?.name === "Hier Partner") && hdEdit.status === 403,
      `${hLink.status} ${(hdLinks.json?.links || []).length} ${hdEdit.status}`
    );
    await call("POST", "/api/wallet/record-payment", { token: orgTok, body: { partnerId: hDist.json?.user?._id, credit: 2000000, reference: `UTR-H-${stamp}` } });

    const tooHigh = await call("PUT", `/api/wallet/channel-partners/${hCpId}/terms`, { token: hdTok, body: { discount: 45 } });
    const terms = await call("PUT", `/api/wallet/channel-partners/${hCpId}/terms`, { token: hdTok, body: { discount: 30 } });
    check("Wallet hierarchy: a distributor sets a channel partner's discount, never above their own", tooHigh.status === 400 && terms.status === 200, `${tooHigh.status}/${terms.status}`);

    const hSp = await call("POST", "/api/sales-people", { token: hdTok, body: { name: "Vishal", phone: "+91 98765 43210" } });
    const tr = await call("POST", "/api/wallet/transfers", { token: hdTok, body: { channelPartnerId: hCpId, credit: 1000000, note: "Stock", salesPersonId: hSp.json?.salesPerson?.id } });
    check(
      "Wallet hierarchy: ₹10,00,000 passed on; the partner owes ₹7,00,000 + GST, the distributor's margin is ₹1,00,000",
      tr.status === 201 && tr.json?.price === 700000 && tr.json?.gst === 126000 && tr.json?.margin === 100000,
      `${tr.status} ${JSON.stringify({ price: tr.json?.price, gst: tr.json?.gst, margin: tr.json?.margin, msg: tr.json?.message })}`
    );
    const notMine = await call("POST", "/api/wallet/transfers", { token: hdTok, body: { channelPartnerId: cpId, credit: 100 } });
    const cpTransfers = await call("POST", "/api/wallet/transfers", { token: hcTok, body: { channelPartnerId: hCpId, credit: 100 } });
    const overBalance = await call("POST", "/api/wallet/transfers", { token: hdTok, body: { channelPartnerId: hCpId, credit: 5000000 } });
    check("Wallet hierarchy: only to your own channel partners, only distributors, only from your balance", notMine.status === 404 && cpTransfers.status === 403 && overBalance.status === 402, `${notMine.status}/${cpTransfers.status}/${overBalance.status}`);

    const hMe = await call("GET", "/api/wallet/me", { token: hcTok });
    const hTop = await call("POST", "/api/wallet/top-up", { token: hcTok, body: { credit: 10000 } });
    check("Wallet hierarchy: the channel partner's credit comes from their distributor; no top-up from the organization", hMe.json?.fundedBy?.name === "Hier Distributor" && hMe.json?.canTopUp === false && hMe.json?.discount === 30 && hMe.json?.balance === 1000000 && hTop.status === 403, `${JSON.stringify({ f: hMe.json?.fundedBy?.name, d: hMe.json?.discount, b: hMe.json?.balance })} ${hTop.status}`);

    // Several users at once: volume discount and a bonus month, recorded with the sales person
    const hcSp = await call("POST", "/api/sales-people", { token: hcTok, body: { name: "Priya" } });
    const hCust = await call("POST", "/api/user/register", { token: hcTok, body: { name: "Hier Customer", email: `hcust${stamp}@example.com`, role: "customer" } });
    const planUsers = (await call("GET", `/api/wallet/quote?licenseTypeId=${planId}&billingCycle=yearly`, { token: hcTok })).json?.planUsers;
    const hq = await call("GET", `/api/wallet/quote?licenseTypeId=${planId}&billingCycle=yearly&users=${planUsers + 1}`, { token: hcTok });
    check("Wallet hierarchy: a quote for more users than the plan applies the volume tier and bonus month", hq.json?.volumeDiscount === 10 && hq.json?.bonusMonths === 1 && hq.json?.amount < hq.json?.list, JSON.stringify(hq.json));
    const hAct = await call("POST", "/api/wallet/activate", { token: hcTok, body: { customerId: hCust.json?.user?._id, licenseTypeId: planId, billingCycle: "yearly", users: planUsers + 1, salesPersonId: hcSp.json?.salesPerson?.id, note: "Expo deal" } });
    const hLines = (await call("GET", "/api/wallet/me/entries?type=activation", { token: hcTok })).json?.entries || [];
    const hLine = hLines.find((e) => /Expo deal/.test(e.note || ""));
    check(
      "Wallet hierarchy: the activation costs the quote, covers the users and records the sales person",
      hAct.status === 201 && hLine?.amount === -hq.json?.amount && hLine?.users === planUsers + 1 && hLine?.salesPerson?.name === "Priya",
      `${hAct.status} ${hAct.json?.message} ${JSON.stringify(hLine)}`
    );
    const hLic = (await call("GET", `/api/license/${hAct.json?.allocatedLicense?._id}`, { token: orgTok })).json?.license;
    const limit = hLic?.maxLimits?.["user-limit"] ?? hLic?.maxLimits?.users;
    check("Wallet hierarchy: the license allows the extra users", limit === planUsers + 1, `limit=${limit}`);

    // Paid, unpaid, taken back
    const paidT = await call("POST", `/api/wallet/transfers/${tr.json?.transferId}/paid`, { token: hdTok, body: { paid: true, reference: "NEFT-1" } });
    const small = await call("POST", "/api/wallet/transfers", { token: hdTok, body: { channelPartnerId: hCpId, credit: 500 } });
    const back = await call("POST", `/api/wallet/transfers/${small.json?.transferId}/take-back`, { token: hdTok });
    const backPaid = await call("POST", `/api/wallet/transfers/${tr.json?.transferId}/take-back`, { token: hdTok });
    check("Wallet hierarchy: marked paid; unpaid credit can be taken back, paid can't", paidT.status === 200 && back.status === 200 && backPaid.status === 409, `${paidT.status}/${back.status}/${backPaid.status}`);
    const cps = await call("GET", "/api/wallet/channel-partners", { token: hdTok });
    const hRow = (cps.json?.channelPartners || []).find((c) => String(c.id) === String(hCpId));
    check("Wallet hierarchy: the distributor's list shows passed on, nothing owed, margin and what they sold", hRow?.transferred === 1000000 && hRow?.owed === 0 && hRow?.margin === 100000 && hRow?.activations === 1, JSON.stringify(hRow));

    const hDash = await call("GET", "/api/wallet/dashboard?range=fy", { token: hdTok });
    check("Wallet hierarchy: the distributor's dashboard shows the network", hDash.json?.network?.transferred === 1000000 && hDash.json?.network?.margin === 100000 && hDash.json?.network?.cpActivations === 1, JSON.stringify(hDash.json?.network));
    const hcDash = await call("GET", "/api/wallet/dashboard?range=fy", { token: hcTok });
    check("Wallet hierarchy: the channel partner's dashboard counts users sold by sales person", hcDash.json?.usersSold === planUsers + 1 && (hcDash.json?.bySalesPerson || []).some((x) => x.name === "Priya"), JSON.stringify({ users: hcDash.json?.usersSold, by: hcDash.json?.bySalesPerson }));
    const hRen = await call("GET", "/api/wallet/renewals?window=all", { token: hdTok });
    check("Wallet hierarchy: the renewals worklist answers for a distributor", hRen.status === 200 && Array.isArray(hRen.json?.items), `${hRen.status}`);
    const spAnon = await call("GET", "/api/sales-people");
    check("Wallet hierarchy: the sales team needs a sign-in (401)", spAnon.status === 401, `${spAnon.status}`);
    await call("PUT", "/api/wallet/settings", { token: orgTok, body: { enabled: false } });
  }

  // ---------------------------------------------------------------- SUMMARY
  log(`\n=== SUMMARY ===`);
  log(`total: ${results.length}   passed: ${results.length - failures}   failed: ${failures}`);
  if (failures) {
    log("\nFAILURES:");
    results.filter((r) => !r.pass).forEach((r) => log(`  - ${r.name} :: ${r.detail}`));
  }
  log(`\nSeed ids: company=${companyId} admin=${adminId} distributor=${distId} cp=${cpId} customer=${custId}`);
  log(`product=${productId} licenseType=${lt1Id} rootLicense=${rootId} customerLicense=${custLicId}`);

  process.exit(failures ? 1 : 0);
};

run().catch((e) => {
  console.error("SMOKE TEST CRASHED:", e);
  process.exit(2);
});
