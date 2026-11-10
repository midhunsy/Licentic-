// Wording shared by the wallet screens
export const ENTRY_TEXT = {
  topup: "Top-up",
  activation: "New customer",
  renewal: "Renewal",
  upgrade: "Upgrade",
  seats: "Extra users",
  reversal: "Undone",
  margin: "Commission",
  adjustment: "Correction",
  refund: "Top-up refunded",
};

export const CYCLES = [["monthly", "Monthly"], ["quarterly", "Quarterly"], ["half-yearly", "Half-yearly"], ["yearly", "Yearly"]];

export const entryTone = (amount) => (amount < 0 ? "text-gray-900" : "text-emerald-700");
export const wholeMoney = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
