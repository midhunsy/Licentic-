// Which company-dashboard module each screen belongs to. Staff see a screen when the
// company may and their permissions include its module. The API enforces the same
// rules (backend/src/utils/staffAccess.js); this only decides what to show.
export const SCREEN_MODULES = {
  "/": "reports",
  "/licenses": "licenses",
  "/create-license": "licenses",
  "/license-allocation": "licenses",
  "/pending-requests": "licenses",
  "/stock-requests": "licenses",
  "/transactions": "licenses",
  "/hierarchy-view": "licenses",
  "/products": "products",
  "/licenseType": "products",
  "/partner-program": "partners",
  "/user-management": "users",
  "/customer-support": "support",
  "/feedback": "support",
  "/referrals": "partners",
  "/bulk-import": "users",
  "/api-keys": "settings",
  "/organization": "settings",
  "/audit-log": "settings",
  "/activity": "settings",
  "/settings": "settings",
  "/license-explorer": "licenses",
  "/reports": "reports",
  "/analytics": "reports",
  "/partners-overview": "reports",
  "/developers": "settings",
  "/commissions": "payments",
  "/wallets": "payments",
};

export const isStaff = (user) => user?.role === "staff";

export const staffCan = (user, module) => isStaff(user) && !!module && (user.permissions || []).includes(module);

// allowedRoles empty = everyone signed in
export const canSee = (user, allowedRoles = [], path) => {
  if (!user) return false;
  if (!allowedRoles.length || allowedRoles.includes(user.role)) return true;
  return allowedRoles.includes("company") && staffCan(user, SCREEN_MODULES[path]);
};

// License Explorer: the roles its route allows, plus staff with the Licenses section.
// Screens that link into it show plain text instead for everyone else.
export const canOpenLicenseExplorer = (user) =>
  canSee(user, ["admin", "company", "distributor", "channel_partner"], "/license-explorer");

// Acts as the company inside permitted screens (company UI branches stay unchanged)
export const actsAsCompany = (user) => user?.role === "company" || isStaff(user);

// The role a screen should behave as: staff use the company views
export const effectiveRole = (user) => (isStaff(user) ? "company" : user?.role);
