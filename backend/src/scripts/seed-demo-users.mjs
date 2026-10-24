/**
 * Creates one clean, memorable demo account per role and verifies login for each.
 * Usage: node src/scripts/seed-demo-users.mjs
 */
const BASE = process.env.API_BASE || "http://localhost:4000";
const PW = process.env.DEMO_PASSWORD || "Licentic@123";
const DOMAIN = "licenticdemo.com";

const accounts = [
  { role: "company",        name: "Demo Company",        email: `company@${DOMAIN}`,        orgName: "Licentic Demo Pvt Ltd" },
  { role: "admin",          name: "Demo Admin",          email: `admin@${DOMAIN}`,          orgName: "Licentic Demo Pvt Ltd" },
  { role: "distributor",    name: "Demo Distributor",    email: `distributor@${DOMAIN}`,    orgName: "Northwind Distribution" },
  { role: "channel_partner",name: "Demo Channel Partner",email: `channelpartner@${DOMAIN}`,orgName: "Summit Resellers" },
  { role: "customer",       name: "Demo Customer",       email: `customer@${DOMAIN}`,       orgName: "Acme Traders", source: "meethub" },
];

const req = async (method, path, body) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
};

const out = [];
for (const a of accounts) {
  const reg = await req("POST", "/api/user/register", { ...a, password: PW });
  const login = await req("POST", "/api/user/login", { email: a.email, password: PW });
  const ok = login.status === 200 && !!login.json?.token;
  out.push({ role: a.role, email: a.email, password: PW, created: reg.status === 201, loginOk: ok });
  console.log(
    `${ok ? "OK  " : "FAIL"}  ${a.role.padEnd(15)} ${a.email.padEnd(30)} register=${reg.status} login=${login.status}`
  );
  if (!ok) console.log("      ", JSON.stringify(login.json).slice(0, 200));
}

console.log("\n=== DEMO LOGIN CREDENTIALS ===");
console.log(`Base URL: ${BASE}\n`);
console.table(out.map(({ role, email, password }) => ({ role, email, password })));
