// "Last seen": when the product app last checked in for a license
export const LAST_SEEN_OPTIONS = [
  ["", "Any time"],
  ["24h", "Seen in the last 24 hours"],
  ["7d", "Seen in the last 7 days"],
  ["30d", "Seen in the last 30 days"],
  ["idle7", "Not seen for 7+ days"],
  ["idle30", "Not seen for 30+ days"],
  ["never", "Never seen"],
];

const DAY = 86_400_000;

// The same rule as the API's (backend/src/utils/lastSeen.js), for lists filtered in the browser
export const matchesLastSeen = (lastSeenAt, value, now = Date.now()) => {
  if (!value) return true;
  const t = lastSeenAt ? new Date(lastSeenAt).getTime() : null;
  if (value === "never") return t === null;
  if (t === null) return false;
  if (value === "24h") return t >= now - DAY;
  if (value === "7d") return t >= now - 7 * DAY;
  if (value === "30d") return t >= now - 30 * DAY;
  if (value === "idle7") return t < now - 7 * DAY;
  if (value === "idle30") return t < now - 30 * DAY;
  return true;
};

// "just now", "5 min ago", "3 h ago", "2 days ago", "12 Mar 2026"; null when never seen
export const seenAgo = (lastSeenAt, now = Date.now()) => {
  if (!lastSeenAt) return null;
  const ms = now - new Date(lastSeenAt).getTime();
  if (ms < 60_000) return "just now";
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)} min ago`;
  if (ms < DAY) return `${Math.floor(ms / 3_600_000)} h ago`;
  if (ms < 30 * DAY) return `${Math.floor(ms / DAY)} day${Math.floor(ms / DAY) === 1 ? "" : "s"} ago`;
  return new Date(lastSeenAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
