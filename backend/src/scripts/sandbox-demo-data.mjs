/**
 * Rich demo data for the local sandbox: 4 products, 12 plans, 5 distributors, 11 channel
 * partners, ~65 customers across every zone, a year of license history, revenue, partner
 * applications, support tickets and suspension requests.
 *
 * Accounts and allocations go through the public API (exactly as people would create them);
 * history (dates, statuses, payments) is then written directly so charts have a past.
 * Never run against a real database: it is only imported by dev-sandbox.mjs.
 */
import mongoose from "mongoose";

const DAY = 24 * 60 * 60 * 1000;

// Small deterministic random generator, so every sandbox start shows the same picture
const rng = (() => {
  let s = 20261017;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
})();
const pick = (list) => list[Math.floor(rng() * list.length)];
const between = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

const FIRST = ["Aarav", "Vivaan", "Aditya", "Ishaan", "Kabir", "Rohan", "Arjun", "Karan", "Nikhil", "Rahul", "Ananya", "Diya", "Isha", "Kavya", "Meera", "Neha", "Pooja", "Riya", "Sneha", "Tanvi", "Farhan", "Imran", "Gurpreet", "Harpreet", "Joseph", "Thomas", "Suresh", "Lakshmi", "Venkat", "Deepa"];
const LAST = ["Sharma", "Verma", "Gupta", "Iyer", "Nair", "Reddy", "Patel", "Shah", "Mehta", "Das", "Banerjee", "Mukherjee", "Singh", "Kaur", "Khan", "Joshi", "Kulkarni", "Rao", "Pillai", "Menon"];
const BIZ = ["Traders", "Logistics", "Foods", "Pharma", "Textiles", "Motors", "Retail", "Builders", "Agro", "Electronics", "Exports", "Clinics", "Academy", "Hotels", "Steel"];

// Product catalogue: GeoTrack already exists in the sandbox; plans are added per product
const CATALOGUE = [
  { name: "GeoTrack", description: "GPS fleet and field tracking", category: "Field Tracking", source: "GEOTRACK" },
  { name: "MeetHub", description: "Video meetings and webinars", category: "Communication", source: "MEETHUB" },
  { name: "FieldForce CRM", description: "Sales CRM for field teams", category: "Sales and CRM", source: "OTHER" },
  { name: "InvoicePro", description: "GST billing and accounting", category: "Finance and Billing", source: "TALLY" },
];
const PLANS = [
  { name: "Starter", price: 199, users: 5, units: 200 },
  { name: "Professional", price: 499, users: 10, units: 150 },
  { name: "Enterprise", price: 1299, users: 50, units: 80 },
];

// Partner network: [name, email prefix, GST state code]; North Distribution and Delhi Partner already exist
const DISTRIBUTORS = [
  ["South Connect", "south", "29"],
  ["West Gateway", "west", "27"],
  ["East Link", "east", "19"],
  ["Central Hub", "central", "23"],
];
const PARTNERS = {
  north: [["Punjab Systems", "punjab", "03"]],
  south: [["Chennai Soft", "chennai", "33"], ["Kochi Digital", "kochi", "32"]],
  west: [["Pune Tech", "pune", "27"], ["Ahmedabad IT", "ahmedabad", "24"]],
  east: [["Kolkata Infotech", "kolkata", "19"], ["Bhubaneswar Solutions", "bhubaneswar", "21"], ["Guwahati Partners", "guwahati", "18"]],
  central: [["Indore Networks", "indore", "23"], ["Raipur Systems", "raipur", "22"]],
};
const ALL_STATES = ["07", "09", "03", "06", "08", "29", "33", "32", "36", "27", "24", "30", "19", "21", "10", "18", "23", "22"];

export async function seedDemoData({ api, password, companyToken, login }) {
  const db = mongoose.connection;
  const users = db.collection("users");
  const licenses = db.collection("licenses");
  const log = (m) => console.log(`[demo] ${m}`);

  // ---------------------------------------------------------------- products, plans, pools
  const existing = (await api("GET", "/api/product", companyToken)).products || [];
  const plans = []; // { product, plan, pool, price }
  for (const item of CATALOGUE) {
    let product = existing.find((p) => p.name === item.name);
    if (!product) {
      product = (await api("POST", "/api/product/create", companyToken, { name: item.name, description: item.description, category: item.category })).product;
      // The features its plans can switch on or limit
      await api("POST", "/api/feature-registry", companyToken, {
        productId: product._id,
        features: [
          { featureSlug: "user-limit", displayName: "Users", featureType: "limit", unit: "users" },
          { featureSlug: "storage-per-user", displayName: "Storage per user", featureType: "limit", unit: "MB" },
          { featureSlug: "real-time-gps", displayName: "Priority features", featureType: "boolean" },
        ],
      });
    }
    const typeList = await api("GET", "/api/licenseType", companyToken);
    const types = (typeList.types || typeList.licenseTypes || typeList.data || []).filter((t) => String(t.productId?._id || t.productId) === String(product._id));
    for (const p of PLANS) {
      let type = types.find((t) => t.name === p.name);
      if (!type) {
        type = (await api("POST", "/api/licenseType/create", companyToken, {
          name: p.name,
          productId: product._id,
          price: { amount: p.price, currency: "INR", billingPeriod: "monthly" },
          features: { "user-limit": p.users, "storage-per-user": p.users * 100, "real-time-gps": p.name !== "Starter" },
          validityConfig: { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 },
          discountConfig: { monthly: 0, quarterly: 5, "half-yearly": 10, yearly: 20 },
        })).licenseType;
      }
      const pool = (await api("POST", "/api/license/create", companyToken, { licenseTypeId: type._id, totalUnits: p.units, billingPeriod: "yearly" })).license;
      plans.push({ product: product.name, source: item.source, plan: p.name, pool, price: p.price });
    }
  }
  log(`${plans.length} plans with stock`);

  // ---------------------------------------------------------------- partner network
  const company = await users.findOne({ email: "company@sandbox.example.com" });
  const north = await users.findOne({ email: "distributor@sandbox.example.com" });
  const delhi = await users.findOne({ email: "partner@sandbox.example.com" });
  const distributors = [{ key: "north", user: north, state: "09", token: await login(north.email) }];
  for (const [name, prefix, state] of DISTRIBUTORS) {
    const email = `${prefix}@sandbox.example.com`;
    await api("POST", "/api/user/register", companyToken, { name, email, password, role: "distributor" });
    distributors.push({ key: prefix, user: await users.findOne({ email }), state, token: await login(email) });
  }
  const partners = [{ dist: distributors[0], user: delhi, state: "07", token: await login(delhi.email) }];
  for (const d of distributors) {
    for (const [name, prefix, state] of PARTNERS[d.key] || []) {
      const email = `${prefix}@sandbox.example.com`;
      await api("POST", "/api/user/register", d.token, { name, email, password, role: "channel_partner" });
      const user = await users.findOne({ email });
      if (!user.parentDistributor) await users.updateOne({ _id: user._id }, { $set: { parentDistributor: d.user._id } });
      partners.push({ dist: d, user, state, token: await login(email) });
    }
  }
  // Partners joined over the past year
  for (const [i, p] of [...distributors, ...partners].entries()) {
    await users.updateOne({ _id: p.user._id }, { $set: { stateCode: p.state, createdAt: new Date(Date.now() - (380 - i * 25) * DAY) } });
  }
  log(`${distributors.length} distributors, ${partners.length} channel partners`);

  // Stock down the channel: each distributor gets 2 products, each partner a share of them
  const stock = new Map(); // partner user id -> [{ licenseId, plan }]
  for (const [i, d] of distributors.entries()) {
    const mine = [plans[(i * 2) % plans.length], plans[(i * 2 + 4) % plans.length]];
    const received = [];
    for (const p of mine) {
      const { allocatedLicense } = await api("POST", "/api/license/allocate", companyToken, { licenseId: p.pool._id, newOwnerId: d.user._id, units: 30, billingPeriod: "yearly" });
      received.push({ license: allocatedLicense, plan: p });
    }
    for (const cp of partners.filter((x) => x.dist === d)) {
      const given = [];
      for (const r of received) {
        const { allocatedLicense } = await api("POST", "/api/license/allocate", d.token, { licenseId: r.license._id, newOwnerId: cp.user._id, units: 8, billingPeriod: "yearly" });
        given.push({ licenseId: allocatedLicense._id, plan: r.plan });
      }
      stock.set(String(cp.user._id), given);
    }
  }

  // ---------------------------------------------------------------- customers
  let n = 0;
  const makeCustomer = async (token, state) => {
    n += 1;
    const first = pick(FIRST);
    const last = pick(LAST);
    const email = `${first}.${last}${n}@demo-customer.example.com`.toLowerCase();
    const { user } = await api("POST", "/api/user/register", token, {
      name: `${first} ${last}`, email, password, role: "customer", source: "geotrack", orgName: `${last} ${pick(BIZ)}`,
    });
    await users.updateOne({ _id: new mongoose.Types.ObjectId(String(user._id)) }, { $set: { stateCode: state } });
    return user;
  };
  const issued = []; // { licenseId, plan, direct, customerId }
  // Direct sales by the organization, all over India
  for (let i = 0; i < 22; i++) {
    const customer = await makeCustomer(companyToken, pick(ALL_STATES));
    const p = plans[i % plans.length];
    const { allocatedLicense } = await api("POST", "/api/license/allocate", companyToken, { licenseId: p.pool._id, newOwnerId: customer._id, units: 1, billingPeriod: i % 3 ? "yearly" : "monthly" });
    issued.push({ licenseId: allocatedLicense._id, plan: p, direct: true, customerId: customer._id, period: i % 3 ? "yearly" : "monthly" });
  }
  // Through channel partners, mostly in the partner's own region
  for (const cp of partners) {
    const given = stock.get(String(cp.user._id)) || [];
    if (!given.length) continue;
    const count = between(3, 5);
    for (let i = 0; i < count; i++) {
      const customer = await makeCustomer(cp.token, rng() < 0.8 ? cp.state : pick(ALL_STATES));
      const g = given[i % given.length];
      const { allocatedLicense } = await api("POST", "/api/license/allocate", cp.token, { licenseId: g.licenseId, newOwnerId: customer._id, units: 1, billingPeriod: "yearly" });
      issued.push({ licenseId: allocatedLicense._id, plan: g.plan, direct: false, customerId: customer._id, partner: cp, period: "yearly" });
    }
  }
  log(`${n} customers, ${issued.length} licenses issued`);

  // ---------------------------------------------------------------- a year of history
  const now = Date.now();
  const tenantId = company.tenantId;
  const payments = [];
  for (const [i, l] of issued.entries()) {
    // More recent months are busier, so the trend line grows
    const ageDays = Math.floor(Math.pow(rng(), 1.6) * 360);
    const createdAt = new Date(now - ageDays * DAY - between(0, 20) * 3600 * 1000);
    const roll = rng();
    let status = "active";
    let endDate;
    if (roll < 0.12) {
      status = "expired";
      endDate = new Date(now - between(2, 80) * DAY);
    } else if (roll < 0.17) {
      status = "suspended";
      endDate = new Date(now + between(40, 300) * DAY);
    } else if (roll < 0.27) {
      endDate = new Date(now + between(1, 7) * DAY); // expiring this week
    } else if (roll < 0.4) {
      endDate = new Date(now + between(8, 30) * DAY); // expiring this month
    } else {
      endDate = new Date(now + between(31, 340) * DAY);
    }
    const set = { createdAt, startDate: createdAt, endDate, status };
    if (status === "active" && rng() < 0.85) set.lastSeenAt = new Date(now - between(0, 72) * 3600 * 1000);
    if (status === "active" && rng() < 0.35) set["autoRenew.enabled"] = true;
    await licenses.updateOne({ _id: new mongoose.Types.ObjectId(String(l.licenseId)) }, { $set: set });
    // The customer joined when they got their license
    await users.updateOne({ _id: new mongoose.Types.ObjectId(String(l.customerId)) }, { $set: { createdAt } });

    // Direct sales were paid online; partner sales are paid to the partner, outside Licentic
    if (l.direct) {
      const months = l.period === "yearly" ? 12 : 1;
      const amount = Math.round(l.plan.price * months * (l.period === "yearly" ? 0.8 : 1) * 1.18);
      payments.push({ createdAt, amount, userId: l.customerId, licenseId: l.plan.pool._id, createdLicenseId: l.licenseId, billingCycle: l.period, refunded: i === 5 });
      // Monthly customers renewed every month since they joined
      if (months === 1) {
        for (let m = 1; m * 30 < ageDays; m++) payments.push({ createdAt: new Date(createdAt.getTime() + m * 30 * DAY), amount, userId: l.customerId, licenseId: l.plan.pool._id, createdLicenseId: l.licenseId, billingCycle: "monthly", renewal: true });
      }
    } else if (i % 3 === 0 && ageDays > 20) {
      // Some partner customers renew online in their portal: their partners earn commission on it
      const amount = Math.round(l.plan.price * 1.18);
      payments.push({ createdAt: new Date(createdAt.getTime() + Math.floor(ageDays / 2) * DAY), amount, userId: l.customerId, licenseId: l.licenseId, createdLicenseId: l.licenseId, billingCycle: "monthly", renewal: true });
    }
  }
  if (payments.length) {
    await mongoose.model("Transaction2").collection.insertMany(
      payments.map((p, i) => ({
        tenantId,
        transactionId: `pay_demo_${String(i).padStart(4, "0")}`,
        orderId: `order_demo_${String(i).padStart(4, "0")}`,
        amount: p.amount,
        currency: "INR",
        status: p.refunded ? "REFUNDED" : "SUCCESS",
        transactionType: "PAYMENT",
        method: pick(["card", "upi", "netbanking", "upi"]),
        userId: new mongoose.Types.ObjectId(String(p.userId)),
        licenseId: new mongoose.Types.ObjectId(String(p.licenseId)),
        createdLicenseId: new mongoose.Types.ObjectId(String(p.createdLicenseId)),
        billingCycle: p.billingCycle,
        isRenewal: !!p.renewal,
        licenseActivated: true,
        createdAt: p.createdAt,
        updatedAt: p.createdAt,
      }))
    );
  }
  log(`${payments.length} payments over the last 12 months`);

  // Partner commissions: on at 5% / 10%, earnings worked out from the payments above, one partner paid
  const { CommissionSettings } = await import("../models/commission.model.js");
  const { recalculate, partnerTotals, createPayout } = await import("../services/commission.service.js");
  await CommissionSettings.create({ tenantId, enabled: true, defaultRates: { distributor: 5, channel_partner: 10 }, holdDays: 14, tdsRate: 5 });
  const earned = await recalculate(tenantId);
  const top = (await partnerTotals({ tenantId })).sort((a, b) => b.payable - a.payable)[0];
  if (top?.payable > 0) {
    await createPayout({ tenantId, partnerId: top.partnerId, reference: "UTR-DEMO-000123", method: "bank_transfer", note: "Demo payout", paidAt: new Date(now - 3 * DAY), createdBy: company._id });
  }
  log(`${earned.created} commission earnings for partners${top?.payable > 0 ? ", one payout recorded" : ""}`);

  // ---------------------------------------------------------------- things waiting for action
  const tryStep = async (label, fn) => {
    try {
      await fn();
    } catch (err) {
      log(`skipped ${label}: ${err.message.slice(0, 120)}`);
    }
  };
  const applicants = [
    ["Lucknow Softlink", "Uttar Pradesh", "Lucknow", "channel_partner", "Reseller"],
    ["Hyderabad Cloud Partners", "Telangana", "Hyderabad", "distributor", "Technology"],
    ["Jaipur Digital", "Rajasthan", "Jaipur", "channel_partner", "Consulting"],
  ];
  for (const [companyName, state, city, joinAs, businessType] of applicants) {
    await tryStep(`partner application ${companyName}`, () =>
      api("POST", "/api/partner-program/create", null, {
        contactInformation: { fullName: `${pick(FIRST)} ${pick(LAST)}`, email: `${city.toLowerCase()}@applicant.example.com`, phone: "+91 98765 43210" },
        companyInformation: { companyName, website: "", country: "India", city, state },
        businessDetails: { businessType, yearsInBusiness: "3-5", numberOfEmployees: "11-50", existingClients: between(10, 200) },
        partnershipDetails: { joinAs, motivation: "We sell business software to SMEs in our region and want to add these products." },
        source: "geotrack",
      })
    );
  }
  for (const [subject, inquiryType] of [["Unable to activate on a second device", "TECHNICAL_SUPPORT"], ["Need GST invoice for last renewal", "TECHNICAL_SUPPORT"], ["Upgrade to Enterprise plan", "TECHNICAL_SUPPORT"]]) {
    await tryStep(`support ticket ${subject}`, () =>
      api("POST", "/api/customer-support", null, {
        fullName: `${pick(FIRST)} ${pick(LAST)}`, email: "ticket@demo-customer.example.com", phoneNumber: "9876543210", companyName: `${pick(LAST)} ${pick(BIZ)}`,
        inquiryType, subject, message: `${subject}. Please help at the earliest.`, source: "GEOTRACK",
      })
    );
  }
  const viaPartner = issued.filter((l) => !l.direct).slice(0, 2);
  for (const l of viaPartner) {
    await tryStep("suspension request", () => api("POST", `/api/license/request-suspension/${l.licenseId}`, l.partner.token, { reason: "Customer has not paid the partner for two months" }));
  }
  // Partners running low ask for more: one distributor asks the organization, two channel partners their distributor
  const planOf = (l) => l.plan.pool.licenseTypeId;
  const cpAsks = [...new Map(issued.filter((l) => !l.direct).map((l) => [String(l.partner.user._id), l])).values()].slice(2, 4);
  await tryStep("stock request (distributor)", () =>
    api("POST", "/api/stock-requests", distributors[1].token, { licenseTypeId: planOf(issued.find((l) => l.direct)), units: 25, billingPeriod: "yearly", note: "Festive season orders from three new dealers" })
  );
  for (const [i, l] of cpAsks.entries()) {
    await tryStep("stock request (channel partner)", () =>
      api("POST", "/api/stock-requests", l.partner.token, { licenseTypeId: planOf(l), units: [10, 5][i], billingPeriod: "yearly", note: i ? undefined : "Two schools want to start next month" })
    );
  }
  // Wallets on: the Delhi partner has paid by bank and used some credit
  await tryStep("wallet", async () => {
    await api("PUT", "/api/wallet/settings", companyToken, { enabled: true, defaultDiscount: { distributor: 40, channel_partner: 50 }, lowBalance: 5000 });
    const { partners: walletRows } = await api("GET", "/api/wallet/overview", companyToken);
    const delhiRow = walletRows.find((r) => r.partner.email === delhi.email);
    await api("POST", "/api/wallet/record-payment", companyToken, { partnerId: delhiRow.partner.id, credit: 200000, reference: "UTR-DEMO-000456", method: "bank_transfer" });
    const delhiToken = await login(delhi.email);
    const { plans: walletPlans } = await api("GET", "/api/wallet/catalog", delhiToken);
    const buyer = await makeCustomer(delhiToken, "07");
    await api("POST", "/api/wallet/activate", delhiToken, { customerId: buyer._id, licenseTypeId: walletPlans.sort((a, b) => a.cost.monthly - b.cost.monthly)[0].id, billingCycle: "monthly" });
  });
  log("partner applications, support tickets, suspension and stock requests added");
}
