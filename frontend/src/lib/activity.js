// Readable wording for activity log entries (shared by the Activity page and user details)
import { KeyRound, LogIn, Users, CreditCard, RefreshCw, Package, Handshake, Headphones, Settings, ShieldAlert, FileDown, Cpu, Activity } from "lucide-react";

const TEXT = {
  "auth.login": "signed in",
  "auth.login_failed": "failed to sign in",
  "auth.mfa_failed": "entered a wrong two-factor code",
  "auth.logout": "signed out",
  "auth.logout_all": "signed out of all devices",
  "auth.password_change": "changed their password",
  "auth.password_reset": "reset their password",
  "auth.password_reset_request": "asked for a password reset",
  "auth.mfa_enable": "turned on two-factor sign-in",
  "auth.mfa_disable": "turned off two-factor sign-in",
  "user.create": "added a user",
  "user.signup": "signed up",
  "user.deactivate": "deactivated a user",
  "user.reactivate": "reactivated a user",
  "user.delete": "deleted a user permanently",
  "user.location": "set a user's state",
  "staff.create": "added a staff member",
  "staff.update": "changed a staff member's access",
  "staff.deactivate": "deactivated a staff member",
  "staff.reactivate": "reactivated a staff member",
  "license.allocate": "allocated licenses",
  "license.create_pool": "created a license pool",
  "license.suspend": "suspended a license",
  "license.reactivate": "reactivated a license",
  "license.update": "updated a license",
  "license.delete": "deleted a license",
  "license.customize": "customized a license's limits",
  "license.device_remove": "removed a device from a license",
  "license_request.suspension": "requested a suspension",
  "license_request.reactivation": "requested a reactivation",
  "license_request.decide": "decided a suspension/reactivation request",
  "payment.order_create": "started a payment",
  "payment.verify": "confirmed a payment",
  "payment.refund_initiate": "started a refund",
  "payment.refund_processed": "completed a refund",
  "payment.invoice_download": "downloaded an invoice",
  "renewal.start": "started a renewal",
  "renewal.auto_renew_change": "changed auto-renew",
  "renewal.card_saved": "saved a card for auto-renewal",
  "renewal.update": "changed a renewal",
  "purchase.start": "started a purchase",
  "product.create": "created a product",
  "product.update": "updated a product",
  "product.delete": "deleted a product",
  "plan.create": "created a plan",
  "plan.update": "updated a plan",
  "plan.delete": "deleted a plan",
  "feature_registry.change": "changed a product's features",
  "api_key.create": "created an API key",
  "api_key.revoke": "revoked an API key",
  "webhook.create": "added a webhook",
  "webhook.update": "changed a webhook",
  "webhook.delete": "removed a webhook",
  "webhook.rotate_secret": "rotated a webhook secret",
  "organization.create": "created an organization",
  "organization.update": "updated the organization details",
  "settings.cors_change": "changed allowed websites",
  "partner_application.submit": "applied to the partner program",
  "partner_application.decide": "decided a partner application",
  "partner_application.assign_distributor": "assigned a distributor to an application",
  "partner_application.resend_credentials": "re-sent partner sign-in details",
  "support.ticket_create": "sent a support request",
  "support.ticket_update": "updated a support ticket",
  "device.activate": "activated a device",
  "device.deactivate": "deactivated a device",
  "report.export": "exported data",
  "privacy.export": "downloaded their personal data",
  "privacy.erasure": "erased their account",
  "job.run": "ran a scheduled job",
};

export const describeAction = (action) =>
  TEXT[action] || String(action || "").replace(/[._]/g, " ").replace(/\s+/g, " ").trim();

// Filter chips: label, action prefixes, who sees the chip
export const CATEGORIES = [
  { key: "", label: "Everything", prefixes: "" },
  { key: "auth", label: "Sign-in & security", prefixes: "auth.", icon: LogIn },
  { key: "license", label: "Licenses", prefixes: "license.,device.", icon: KeyRound },
  { key: "requests", label: "Suspension requests", prefixes: "license_request.", icon: ShieldAlert },
  { key: "payments", label: "Payments & renewals", prefixes: "payment.,renewal.,purchase.", icon: CreditCard },
  { key: "users", label: "Users", prefixes: "user.", icon: Users },
  { key: "partners", label: "Partner program", prefixes: "partner_application.", icon: Handshake },
  { key: "support", label: "Support", prefixes: "support.", icon: Headphones, org: true },
  { key: "catalogue", label: "Products & plans", prefixes: "product.,plan.,feature_registry.", icon: Package, org: true },
  { key: "staff", label: "Staff", prefixes: "staff.", icon: Users, org: true },
  { key: "settings", label: "Settings & integrations", prefixes: "api_key.,webhook.,organization.,settings.,job.", icon: Settings, org: true },
  { key: "exports", label: "Exports", prefixes: "report.,privacy.", icon: FileDown },
];

export const iconFor = (action = "") => {
  const hit = CATEGORIES.find((c) => c.prefixes && c.prefixes.split(",").some((p) => action.startsWith(p)));
  if (action.startsWith("renewal.")) return RefreshCw;
  if (action.startsWith("device.")) return Cpu;
  return hit?.icon || Activity;
};

export const actorName = (entry, viewerId) => {
  if (entry.actor && String(entry.actor.id) === String(viewerId)) return "You";
  if (entry.actor?.name) return entry.actor.name;
  if (entry.actorRole === "integration") return "A product app";
  if (entry.actorRole === "anonymous") return "Someone";
  return "The system";
};

export const timeAgo = (iso) => {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
