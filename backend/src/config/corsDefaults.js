export const corsDefaults = [
  { origin: process.env.CLIENT_URL, label: "Admin dashboard (env)" },
  { origin: process.env.FRONTEND_URL, label: "Frontend (env)" },
  { origin: process.env.DASHBOARD_URL, label: "Dashboard (env)" },
  { origin: "http://localhost:5173", label: "Local Vite dev" },
  { origin: "http://localhost:5174", label: "Local Vite dev 2" },
  { origin: "http://localhost:5175", label: "Local Vite dev 3" },
  { origin: "http://localhost:5050", label: "Local dev" },
  { origin: "https://dashboard.licentic.org", label: "Prod admin dashboard" },
  { origin: "http://dashboard.licentic.org", label: "Prod admin dashboard (http)" },
  { origin: "https://geo-track.org", label: "Geo Track" },
  { origin: "https://dashboard.geo-track.org", label: "Geo Track dashboard" },
  { origin: "https://tally-connect.com", label: "Tally Connect" },
  { origin: "https://dashboard.tally-connect.com", label: "Tally Connect dashboard" },
  { origin: "https://workeye.org", label: "WorkEye" },
  { origin: "https://callifo.com", label: "Callifo" },
  { origin: "https://meethub.biz", label: "MeetHub" },
  { origin: "https://integrow.org", label: "Integrow" },
  { origin: "https://hire2onboard.com", label: "Hire2Onboard" },
  { origin: "https://dashboard.hire2onboard.com", label: "Hire2Onboard dashboard" },
  { origin: "https://dashboard-tsw3.onrender.com", label: "Dashboard legacy" },
  { origin: "https://dashboard.geo-track.org", label: "Geo Track dashboard" },
  { origin: "https://hrms-3nbj.onrender.com", label: "HRMS" },
  { origin: "https://iso-hrms-3nbj.onrender.com", label: "ISO HRMS" },
].filter((e) => e.origin && !(process.env.NODE_ENV === "production" && isLocalOrigin(e.origin)));

// Local dev servers are never trusted in production: any program on a user's machine can listen there
export function isLocalOrigin(origin) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(String(origin));
}