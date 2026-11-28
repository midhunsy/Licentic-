// Help desk labels shared by the organization's desk and the customer's pages
export const STATUS = {
  OPEN: ["Open", "bg-sky-50 text-sky-700 border-sky-200"],
  IN_PROGRESS: ["In progress", "bg-violet-50 text-violet-700 border-violet-200"],
  WAITING_ON_CUSTOMER: ["Waiting on customer", "bg-amber-50 text-amber-800 border-amber-200"],
  RESOLVED: ["Resolved", "bg-emerald-50 text-emerald-700 border-emerald-200"],
  CLOSED: ["Closed", "bg-gray-100 text-gray-600 border-gray-200"],
};
// The same stages in the customer's words
export const CUSTOMER_STATUS = { ...STATUS, WAITING_ON_CUSTOMER: ["Waiting for your reply", STATUS.WAITING_ON_CUSTOMER[1]] };
export const STAGE_ORDER = ["OPEN", "IN_PROGRESS", "WAITING_ON_CUSTOMER", "RESOLVED", "CLOSED"];
export const PRIORITY = {
  low: ["Low", "text-gray-500"],
  normal: ["Normal", "text-gray-700"],
  high: ["High", "text-orange-600"],
  urgent: ["Urgent", "text-red-600 font-semibold"],
};
export const CATEGORY = {
  TECHNICAL_SUPPORT: "Help using the product",
  BUG_REPORT: "Something isn't working",
  BILLING_QUESTION: "Billing or license",
  FEATURE_REQUEST: "Feature request",
  SALES_INQUIRY: "Sales question",
  DEMO_REQUEST: "Demo request",
  ENTERPRISE_CUSTOM_PLAN: "Enterprise plan",
  OTHER: "Other",
};
export const CHANNEL = { website: "Website form", widget: "Website widget", app: "From the app", portal: "Customer portal", dashboard: "Added by the team", email: "Email" };

export const when = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "–";
