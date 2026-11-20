/**
 * "Last seen" filter: when the product app last checked in for a license (heartbeat, validate,
 * usage, device calls set `lastSeenAt`).
 *
 *   24h | 7d | 30d       seen within the last day / week / month
 *   idle7 | idle30       seen before, but not in the last 7 / 30 days
 *   never                the app has never checked in
 */
export const LAST_SEEN = ["24h", "7d", "30d", "idle7", "idle30", "never"];
const DAY = 86_400_000;

export const lastSeenCondition = (value, now = Date.now()) => {
  switch (value) {
    case "24h": return { $gte: new Date(now - DAY) };
    case "7d": return { $gte: new Date(now - 7 * DAY) };
    case "30d": return { $gte: new Date(now - 30 * DAY) };
    case "idle7": return { $lt: new Date(now - 7 * DAY) };
    case "idle30": return { $lt: new Date(now - 30 * DAY) };
    case "never": return null;
    default: return undefined;
  }
};
