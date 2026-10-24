/**
 * Cron jobs run on every API instance. A lease in MongoDB makes sure each run
 * happens on one instance only, and that a slow run isn't overlapped by the next tick.
 */
import mongoose from "mongoose";
import os from "os";
import crypto from "crypto";
import logger from "../config/logger.config.js";

const jobLockSchema = new mongoose.Schema(
  {
    _id: String, // job name
    owner: String,
    lockedUntil: Date,
    lastStartedAt: Date,
    lastFinishedAt: Date,
    lastError: String,
  },
  { versionKey: false }
);

export const JobLock = mongoose.models.JobLock || mongoose.model("JobLock", jobLockSchema);

const INSTANCE_ID = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString("hex")}`;

/**
 * Runs fn only if this instance wins the lease for `name`. The lease lasts `ttlMs`
 * (set it longer than the job ever takes); it is released as soon as fn finishes.
 * Returns fn's result, or undefined when another instance holds the lease.
 */
export const runExclusive = async (name, fn, { ttlMs = 10 * 60 * 1000 } = {}) => {
  const now = new Date();
  let acquired;
  try {
    acquired = await JobLock.findOneAndUpdate(
      { _id: name, $or: [{ lockedUntil: { $lte: now } }, { lockedUntil: null }] },
      { $set: { owner: INSTANCE_ID, lockedUntil: new Date(now.getTime() + ttlMs), lastStartedAt: now } },
      { upsert: true, new: true }
    );
  } catch (err) {
    // Duplicate key: the lock document exists and is held by someone else
    if (err?.code === 11000) return undefined;
    throw err;
  }
  if (!acquired || acquired.owner !== INSTANCE_ID) return undefined;

  let lastError = null;
  try {
    return await fn();
  } catch (err) {
    lastError = err?.message || String(err);
    logger.error(`Job ${name} failed`, { error: lastError });
    return undefined;
  } finally {
    await JobLock.updateOne(
      { _id: name, owner: INSTANCE_ID },
      { $set: { lockedUntil: new Date(), lastFinishedAt: new Date(), lastError } }
    ).catch(() => {});
  }
};

// Wraps a cron callback: cron.schedule(expr, exclusive("job-name", async () => { ... }))
export const exclusive = (name, fn, options) => () => runExclusive(name, fn, options);

// Crons can be switched off on an instance (e.g. extra API replicas) with CRON_ENABLED=false
export const cronEnabled = () => String(process.env.CRON_ENABLED ?? "true").toLowerCase() !== "false";
