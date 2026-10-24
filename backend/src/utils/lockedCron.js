/**
 * Drop-in for node-cron whose schedule() runs each tick under a MongoDB lease
 * (see jobLock.js), so a job fires once across all API instances.
 *   import cron from "../utils/lockedCron.js";
 *   cron.schedule("0 9 * * *", fn, { name: "daily-report", lockTtlMs: 30 * 60 * 1000 });
 *
 * - Schedules use the business time zone (TIMEZONE, default Asia/Kolkata) unless a job
 *   passes its own: "0 9 * * *" means 9 AM IST even on a UTC server.
 * - Every job is registered by name (even when CRON_ENABLED=false), so it can be run on
 *   demand (POST /api/admin/jobs/:name/run) and tested.
 * Without a name, the lock is keyed on the schedule and the callback's source.
 */
import cron from "node-cron";
import crypto from "crypto";
import { exclusive, runExclusive, cronEnabled } from "./jobLock.js";
import { businessTimeZone } from "./time.js";

const noopTask = { start() {}, stop() {}, destroy() {} };
const registry = new Map();

const schedule = (expression, fn, options = {}) => {
  const { lockTtlMs, description, ...cronOptions } = options;
  const name =
    options.name ||
    `cron:${expression}:${crypto.createHash("sha1").update(expression + String(fn)).digest("hex").slice(0, 10)}`;
  const timezone = cronOptions.timezone || businessTimeZone();
  const lock = lockTtlMs ? { ttlMs: lockTtlMs } : undefined;
  registry.set(name, { name, expression, timezone, description: description || null, run: () => runExclusive(name, fn, lock) });

  if (!cronEnabled()) return noopTask;
  return cron.schedule(expression, exclusive(name, fn, lock), { ...cronOptions, name, timezone });
};

// Registered jobs: { name, expression, timezone, description }
export const listJobs = () => [...registry.values()].map(({ run, ...info }) => info);

// Runs a registered job now (under the same lease as its schedule). undefined = already running.
export const runJob = async (name) => {
  const job = registry.get(name);
  if (!job) throw new Error(`Unknown job "${name}"`);
  return job.run();
};

export default { schedule, validate: cron.validate };
