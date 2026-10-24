/**
 * Business time zone (default India Standard Time). Servers usually run in UTC, so
 * anything that means "hour of the day" or "today" for people must go through here,
 * never through Date#getHours / setHours(0, 0, 0, 0).
 */
export const businessTimeZone = () => process.env.TIMEZONE || "Asia/Kolkata";

const zonedParts = (date, timeZone = businessTimeZone()) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const out = {};
  for (const p of parts) if (p.type !== "literal") out[p.type] = Number(p.value);
  return out;
};

// Hour of the day (0-23) in the business time zone
export const zonedHour = (date = new Date()) => zonedParts(date).hour;

// "YYYY-MM-DD" in the business time zone
export const zonedDayKey = (date = new Date()) => {
  const p = zonedParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
};

// The instant the business day containing `date` began (e.g. 00:00 IST = 18:30 UTC the day before)
export const startOfZonedDay = (date = new Date()) => {
  const p = zonedParts(date);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const offsetMs = Math.round((wallAsUtc - date.getTime()) / 60000) * 60000;
  return new Date(Date.UTC(p.year, p.month - 1, p.day) - offsetMs);
};

export const greetingForHour = (hour) => (hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");
