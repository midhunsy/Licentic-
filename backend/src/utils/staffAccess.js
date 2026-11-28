/**
 * Staff accounts: organization employees with access to selected parts of the
 * company dashboard.
 *
 * A staff request to a permitted module runs as the organization's owner (its
 * oldest active company account), so every existing company rule, ownership
 * check and scope applies unchanged; the audit log still names the staff member.
 * Their own account endpoints (profile, password, 2FA, sessions) run as themselves.
 * Anything not mapped to a module is refused.
 */
export const STAFF_MODULES = {
  products: "Products, plans and feature registry",
  licenses: "License pools, allocations, suspensions and requests",
  partners: "Partner program applications and referrals",
  users: "Distributors, channel partners and customers",
  payments: "Transactions, refunds, partner commissions and wallets",
  support: "Support tickets and product feedback",
  reports: "Dashboards, analytics, alerts and exports",
  settings: "Organization details, API keys, CORS and audit log",
};

// Longest prefix first wins
const MODULE_ROUTES = [
  ["/api/organization/me", "settings"],
  ["/api/api-keys", "settings"],
  ["/api/audit-logs", "settings"],
  ["/api/activity", "settings"],
  ["/api/cors-config", "settings"],
  ["/api/system", "settings"],
  ["/api/webhooks", "settings"],
  ["/api/product", "products"],
  ["/api/licenseType", "products"],
  ["/api/feature-registry", "products"],
  ["/api/license", "licenses"],
  ["/api/stock-requests", "licenses"],
  ["/api/lms", "licenses"],
  ["/api/renewal", "licenses"],
  ["/api/usage", "licenses"],
  ["/api/heartbeat", "licenses"],
  ["/api/external", "licenses"],
  ["/api/partner-program", "partners"],
  ["/api/referrals", "partners"],
  ["/api/feedback", "support"],
  ["/api/bulk/allocations", "licenses"],
  ["/api/bulk/customers", "users"],
  ["/api/bulk/partners", "users"],
  // The recipient picker on Allocate License belongs with the licenses screens
  ["/api/user/role-users", "licenses"],
  ["/api/user", "users"],
  ["/api/auth", "users"],
  ["/api/payment", "payments"],
  ["/api/commissions", "payments"],
  ["/api/wallet", "payments"],
  ["/api/sales-people", "payments"],
  ["/api/customer-support", "support"],
  ["/api/support", "support"],
  ["/api/reports/licenses", "licenses"],
  ["/api/reports/dashboard", "reports"],
  ["/api/reports", "reports"],
  ["/api/dashboard", "reports"],
  ["/api/analytics", "reports"],
  // License expiry warnings belong with the licenses screens
  ["/api/alerts/expiry-warnings", "licenses"],
  ["/api/alerts/expiry", "licenses"],
  ["/api/alerts", "reports"],
  ["/api/smart-reminder", "reports"],
].sort((a, b) => b[0].length - a[0].length);

// The staff member's own account, under /api/user and /api/auth
const SELF_SERVICE = [
  /^\/(me|logout|logout-all|change-password|update\/me|me\/data-export|me\/preferences|me\/background)$/,
  /^\/mfa\/(setup|enable|disable|backup-codes|devices)$/,
  /^\/mfa\/devices\/[0-9a-f]{24}(\/remove)?$/,
];

// Reads every staff member needs whatever their modules (the dashboard's product and plan filters)
const READ_FOR_ALL_STAFF = ["/api/product", "/api/licenseType"];

const pathOf = (url) => String(url || "").split("?")[0].replace(/\/+$/, "");

export const isReadableByAllStaff = (method, url) => method === "GET" && READ_FOR_ALL_STAFF.includes(pathOf(url));

export const isSelfServicePath = (url) => {
  const path = pathOf(url);
  const m = path.match(/^\/api\/(?:user|auth)(\/.*)$/);
  return !!m && SELF_SERVICE.some((re) => re.test(m[1]));
};

export const moduleForPath = (url) => {
  const path = pathOf(url);
  const hit = MODULE_ROUTES.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  return hit ? hit[1] : null;
};

export const normalizePermissions = (permissions) =>
  [...new Set((Array.isArray(permissions) ? permissions : []).filter((p) => p in STAFF_MODULES))];
