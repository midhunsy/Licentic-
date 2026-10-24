// Indian states by GST state code and their sales zone (mirrors backend/src/utils/zones.js)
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

// [{ code, name, zone }] sorted by name, for dropdowns
export const STATE_OPTIONS = Object.entries(STATES)
  .map(([code, [name, zone]]) => ({ code, name, zone }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const stateName = (code) => STATES[code]?.[0] || null;
export const zoneOf = (code) => STATES[code]?.[1] || null;
