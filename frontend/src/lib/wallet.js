// Wording shared by the wallet screens
export const ENTRY_TEXT = {
  topup: "Top-up",
  activation: "New customer",
  renewal: "Renewal",
  upgrade: "Upgrade",
  seats: "Extra users",
  reversal: "Undone",
  margin: "Commission",
  referral: "Referral reward",
  adjustment: "Correction",
  refund: "Top-up refunded",
  transfer_out: "Credit to a channel partner",
  transfer_in: "Credit from your distributor",
  transfer_back: "Credit taken back",
};

export const CYCLES = [["monthly", "Monthly"], ["quarterly", "Quarterly"], ["half-yearly", "Half-yearly"], ["yearly", "Yearly"]];

export const entryTone = (amount) => (amount < 0 ? "text-gray-900" : "text-emerald-700");
export const wholeMoney = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
