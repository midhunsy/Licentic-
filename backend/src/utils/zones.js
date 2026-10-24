/**
 * Indian states by GST state code, grouped into sales zones. A user's location is
 * their `stateCode` (2-digit GST code: set from a GSTIN, the billing details, the
 * partner application, or by the organization).
 */
export const STATES = {
  "01": ["Jammu and Kashmir", "North"],
  "02": ["Himachal Pradesh", "North"],
  "03": ["Punjab", "North"],
  "04": ["Chandigarh", "North"],
  "05": ["Uttarakhand", "North"],
  "06": ["Haryana", "North"],
  "07": ["Delhi", "North"],
  "08": ["Rajasthan", "North"],
  "09": ["Uttar Pradesh", "North"],
  "38": ["Ladakh", "North"],
  "10": ["Bihar", "East"],
  "19": ["West Bengal", "East"],
  "20": ["Jharkhand", "East"],
  "21": ["Odisha", "East"],
  "35": ["Andaman and Nicobar Islands", "East"],
  "11": ["Sikkim", "North-East"],
  "12": ["Arunachal Pradesh", "North-East"],
  "13": ["Nagaland", "North-East"],
  "14": ["Manipur", "North-East"],
  "15": ["Mizoram", "North-East"],
  "16": ["Tripura", "North-East"],
  "17": ["Meghalaya", "North-East"],
  "18": ["Assam", "North-East"],
  "22": ["Chhattisgarh", "Central"],
  "23": ["Madhya Pradesh", "Central"],
  "24": ["Gujarat", "West"],
  "25": ["Daman and Diu", "West"],
  "26": ["Dadra and Nagar Haveli and Daman and Diu", "West"],
  "27": ["Maharashtra", "West"],
  "30": ["Goa", "West"],
  "29": ["Karnataka", "South"],
  "31": ["Lakshadweep", "South"],
  "32": ["Kerala", "South"],
  "33": ["Tamil Nadu", "South"],
  "34": ["Puducherry", "South"],
  "36": ["Telangana", "South"],
  "37": ["Andhra Pradesh", "South"],
};

export const ZONES = ["North", "South", "East", "West", "Central", "North-East"];

export const stateName = (code) => STATES[code]?.[0] || null;
export const zoneOf = (code) => STATES[code]?.[1] || null;
export const stateCodesInZone = (zone) => Object.entries(STATES).filter(([, [, z]]) => z === zone).map(([c]) => c);

// Accepts a 2-digit code or a state name (any case); returns the code or null
export const toStateCode = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const v = String(value).trim();
  if (/^\d{1,2}$/.test(v)) {
    const code = v.padStart(2, "0");
    return STATES[code] ? code : null;
  }
  const hit = Object.entries(STATES).find(([, [name]]) => name.toLowerCase() === v.toLowerCase());
  return hit ? hit[0] : null;
};

// MongoDB $switch mapping a stateCode field to its zone (for aggregations)
export const zoneSwitch = (field) => ({
  $switch: {
    branches: ZONES.map((zone) => ({ case: { $in: [field, stateCodesInZone(zone)] }, then: zone })),
    default: "Unknown",
  },
});
