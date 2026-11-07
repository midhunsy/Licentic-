// Wording and formats shared by the commission screens
export const money = (n, short = false) => {
  const v = Number(n || 0);
  if (short && Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  if (short && Math.abs(v) >= 1e3) return `₹${(v / 1e3).toFixed(1)}k`;
  const s = Math.abs(v).toLocaleString("en-IN", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return `${v < 0 ? "−" : ""}₹${s}`;
};

export const STAGE_TEXT = { waiting: "Waiting", payable: "Ready to pay", paid: "Paid", reversed: "Cancelled" };
export const STAGE_STYLE = {
  waiting: "bg-amber-100 text-amber-800",
  payable: "bg-sky-100 text-sky-800",
  paid: "bg-emerald-100 text-emerald-800",
  reversed: "bg-gray-100 text-gray-600",
};
export const KIND_TEXT = { sale: "New sale", renewal: "Renewal", upgrade: "Upgrade", seats: "Extra users", refund: "Refund" };
export const ROLE_TEXT = { distributor: "Distributor", channel_partner: "Channel partner" };

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—");
