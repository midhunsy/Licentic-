/**
 * Adds days to a customer's subscription (Refer & Earn rewards and similar), once per referenceId.
 * The new expiry is the current expiry plus the days, never counted from today, and the
 * customer's queued renewals move back by the same days so they still start when it ends.
 */
import mongoose from "mongoose";
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import LicenseExtension from "../models/licenseExtension.model.js";
import { recordAudit } from "./audit.service.js";

export const MAX_EXTENSION_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;
const CURRENT = ["active", "suspended"];

export class ExtensionError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Adds ms to a date field in an update pipeline, leaving it unset when it is unset
const shifted = (field, ms) => ({ $cond: [{ $ifNull: [`$${field}`, false] }, { $add: [`$${field}`, ms] }, `$${field}`] });

/**
 * The license that gets the days: the one named, unless it was renewed, upgraded or is waiting in
 * the queue, in which case the customer's current plan for that product.
 */
const targetFor = async (license, session) => {
  if (CURRENT.includes(license.status)) return license;
  const current = await License.findOne({
    tenantId: license.tenantId,
    ownerUserId: license.ownerUserId,
    productId: license.productId,
    status: { $in: CURRENT },
  })
    .sort({ endDate: -1 })
    .session(session);
  if (current) return current;
  if (["expired", "queued"].includes(license.status)) return license;
  throw new ExtensionError(409, "LICENSE_NOT_EXTENDABLE", `The license is ${license.status} and can't be extended`);
};

const answer = (ext, endDate, alreadyApplied) => ({
  success: true,
  message: alreadyApplied ? "This reference was already applied; the subscription was not extended again" : "Subscription extended successfully",
  newEndDate: endDate,
  previousEndDate: ext.previousEndDate,
  licenseId: ext.licenseId,
  referenceId: ext.referenceId,
  days: ext.days,
  alreadyApplied,
});

/**
 * @param licenseId    the license id the product knows the customer by
 * @param email        the customer's email; must be the license owner's
 * @param days         whole days, 1..365
 * @param referenceId  the caller's id for this reward (idempotency key)
 * @param integration  req.integration (product-limited keys only reach their product)
 */
export const extendLicense = async ({ licenseId, email, days, referenceId, reason, integration, req }) => {
  if (!mongoose.isValidObjectId(licenseId)) throw new ExtensionError(400, "INVALID_LICENSE_ID", "licenseId must be a license id");
  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) throw new ExtensionError(400, "INVALID_EMAIL", "A valid email is required");
  const n = Number(days);
  if (!Number.isInteger(n) || n < 1 || n > MAX_EXTENSION_DAYS) {
    throw new ExtensionError(400, "INVALID_DAYS", `days must be a whole number from 1 to ${MAX_EXTENSION_DAYS}`);
  }
  const ref = typeof referenceId === "string" || typeof referenceId === "number" ? String(referenceId).trim() : "";
  if (!ref || ref.length > 100) throw new ExtensionError(400, "INVALID_REFERENCE_ID", "referenceId is required (up to 100 characters)");

  const license = await License.findById(licenseId).select("tenantId ownerUserId productId status endDate").lean();
  if (!license || (integration?.productId && String(license.productId) !== String(integration.productId))) {
    throw new ExtensionError(404, "LICENSE_NOT_FOUND", "No license with this id");
  }
  const owner = license.ownerUserId ? await User.findById(license.ownerUserId).select("email name").lean() : null;
  if (!owner || owner.email !== cleanEmail) {
    throw new ExtensionError(403, "EMAIL_MISMATCH", "The email doesn't match the license owner");
  }

  const replay = async () => {
    const ext = await LicenseExtension.findOne({ tenantId: license.tenantId, referenceId: ref }).lean();
    if (!ext) return null;
    if (String(ext.requestedLicenseId) !== String(license._id)) {
      throw new ExtensionError(409, "REFERENCE_ALREADY_USED", "This referenceId was already used for a different license");
    }
    const current = await License.findById(ext.licenseId).select("endDate").lean();
    return answer(ext, current?.endDate || ext.newEndDate, true);
  };

  const earlier = await replay();
  if (earlier) return earlier;

  const ms = n * DAY_MS;
  let result;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const target = await targetFor(await License.findById(license._id).session(session), session);
      // Recording the reference first: a concurrent retry hits the unique index and adds nothing
      const [ext] = await LicenseExtension.create(
        [
          {
            tenantId: license.tenantId,
            referenceId: ref,
            requestedLicenseId: license._id,
            licenseId: target._id,
            ownerUserId: license.ownerUserId,
            days: n,
            previousEndDate: target.endDate,
            reason: typeof reason === "string" ? reason.slice(0, 200) : null,
            apiKeyId: integration?.keyId || null,
          },
        ],
        { session }
      );

      const now = Date.now();
      const newEnd = new Date(new Date(target.endDate).getTime() + ms);
      const set = { endDate: { $add: ["$endDate", ms] } };
      // An expired plan that the days bring back into date is active again
      if (target.status === "expired" && newEnd.getTime() > now) set.status = "active";
      const updated = await License.findOneAndUpdate({ _id: target._id }, [{ $set: set }], { new: true, session, updatePipeline: true });

      // The customer's queued renewals for this product still follow straight after
      let queuedShifted = 0;
      if (target.status !== "queued") {
        const moved = await License.updateMany(
          { tenantId: license.tenantId, ownerUserId: license.ownerUserId, productId: target.productId, status: "queued", _id: { $ne: target._id } },
          [{ $set: { startDate: shifted("startDate", ms), endDate: shifted("endDate", ms), scheduledStartDate: shifted("scheduledStartDate", ms) } }],
          { session, updatePipeline: true }
        );
        queuedShifted = moved.modifiedCount || 0;
      }
      if (set.status === "active") {
        await User.updateOne({ _id: license.ownerUserId }, { $addToSet: { activeLicenseId: target._id } }, { session });
      }

      ext.newEndDate = updated.endDate;
      ext.queuedShifted = queuedShifted;
      await ext.save({ session });
      result = answer(ext.toObject(), updated.endDate, false);
      result.reactivated = set.status === "active";
    });
  } catch (err) {
    // A concurrent call with the same referenceId got there first
    if (err?.code === 11000) {
      const again = await replay();
      if (again) return again;
    }
    throw err;
  } finally {
    await session.endSession();
  }

  recordAudit({
    action: "license.extended",
    entityType: "license",
    entityId: result.licenseId,
    before: { endDate: result.previousEndDate },
    after: { endDate: result.newEndDate },
    meta: { days: n, referenceId: ref, reason: reason || null, requestedLicenseId: String(license._id) },
    tenantId: license.tenantId,
    subjectUserIds: [license.ownerUserId],
    entityLabel: owner.name || owner.email,
    req,
  }).catch(() => {});

  return result;
};
