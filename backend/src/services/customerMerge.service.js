/**
 * One customer account per email in each organization.
 *
 * Customers used to get a separate account for every product they bought (same email, a
 * different "project"), so a person with GeoTrack and MeetHub had two logins and saw only one
 * product at a time. This folds those accounts into one, at startup, and is idempotent.
 *
 * For every (organization, email) with more than one live customer account:
 *   - the kept account is the one whose password was set most recently (the login they use),
 *     else the oldest
 *   - licenses, payments, commission lines, usage, read alerts and suspension requests of the
 *     others move to it; their open sessions end
 *   - the others are closed (isDeleted, email renamed to "<id>.merged@invalid", mergedInto set),
 *     so history that names them still resolves
 * Then every customer account moves to the shared "customer" key, so the database's unique
 * index (organization, key, email) stops a second account from ever being created again.
 *
 * Raw collection calls on purpose: no tenant filter, hooks or validation get in the way of a
 * data repair, and each email's merge runs in one transaction.
 */
import mongoose from "mongoose";
import logger from "../config/logger.config.js";
import User from "../models/user.model.js";
import License from "../models/license.model.js";
import Transaction from "../models/transaction.model.js";
import UserUsage from "../models/userUsage.model.js";
import AlertRead from "../models/alertRead.model.js";
import SuspensionRequest from "../models/suspensionRequest.model.js";
import RefreshToken from "../models/refreshToken.model.js";
import { CommissionEntry } from "../models/commission.model.js";
import { CUSTOMER_PROJECT } from "../utils/projectScope.js";

const MOVES = [
  [License, "ownerUserId"],
  [License, "transferredFrom"],
  [Transaction, "userId"],
  [CommissionEntry, "customerId"],
  [UserUsage, "userId"],
  [AlertRead, "readBy"],
  [SuspensionRequest, "requestedBy"],
];

const keepFirst = (a, b) => {
  const pa = a.passwordChangedAt ? new Date(a.passwordChangedAt).getTime() : 0;
  const pb = b.passwordChangedAt ? new Date(b.passwordChangedAt).getTime() : 0;
  if (pa !== pb) return pb - pa;
  return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
};

const mergeGroup = async (accounts, session) => {
  const [keep, ...rest] = [...accounts].sort(keepFirst);
  const dupIds = rest.map((u) => u._id);

  for (const [Model, field] of MOVES) {
    await Model.collection.updateMany({ [field]: { $in: dupIds } }, { $set: { [field]: keep._id } }, { session });
  }
  await RefreshToken.collection.deleteMany({ userId: { $in: dupIds } }, { session });

  const owned = rest.flatMap((u) => u.ownedLicenseId || []).filter(Boolean);
  const active = rest.flatMap((u) => u.activeLicenseId || []).filter(Boolean);
  await User.collection.updateOne(
    { _id: keep._id },
    {
      $set: { projectKey: CUSTOMER_PROJECT },
      ...(owned.length || active.length
        ? { $addToSet: { ...(owned.length ? { ownedLicenseId: { $each: owned } } : {}), ...(active.length ? { activeLicenseId: { $each: active } } : {}) } }
        : {}),
    },
    { session }
  );

  const now = new Date();
  for (const dup of rest) {
    await User.collection.updateOne(
      { _id: dup._id },
      {
        $set: {
          isDeleted: true,
          deletedAt: now,
          mergedInto: keep._id,
          mergedEmail: dup.email,
          email: `${dup._id}.merged@invalid`,
          projectKey: CUSTOMER_PROJECT,
          ownedLicenseId: [],
          activeLicenseId: [],
        },
        $inc: { tokenVersion: 1 },
      },
      { session }
    );
  }
  return { keep: keep._id, merged: dupIds };
};

export const mergeDuplicateCustomers = async () => {
  const groups = await User.collection
    .aggregate([
      { $match: { role: "customer", isDeleted: { $ne: true } } },
      { $group: { _id: { tenantId: "$tenantId", email: "$email" }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
    ])
    .toArray();

  let mergedAccounts = 0;
  for (const group of groups) {
    const accounts = await User.collection
      .find({ role: "customer", isDeleted: { $ne: true }, tenantId: group._id.tenantId, email: group._id.email })
      .project({ email: 1, createdAt: 1, passwordChangedAt: 1, ownedLicenseId: 1, activeLicenseId: 1 })
      .toArray();
    if (accounts.length < 2) continue;

    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await mergeGroup(accounts, session);
      });
      mergedAccounts += result.merged.length;
      logger.info("Merged duplicate customer accounts", {
        tenantId: String(group._id.tenantId),
        keptUserId: String(result.keep),
        mergedUserIds: result.merged.map(String),
      });
    } catch (err) {
      // One bad group must not stop the API from starting; it is retried on the next start
      logger.error("Could not merge duplicate customer accounts", { tenantId: String(group._id.tenantId), error: err.message });
    } finally {
      await session.endSession();
    }
  }

  // Every customer on the shared key (only accounts that no longer collide with another)
  const legacy = await User.collection
    .find({ role: "customer", projectKey: { $ne: CUSTOMER_PROJECT } })
    .project({ tenantId: 1, email: 1 })
    .toArray();
  let rekeyed = 0;
  for (const u of legacy) {
    const clash = await User.collection.findOne({ _id: { $ne: u._id }, tenantId: u.tenantId, email: u.email, projectKey: CUSTOMER_PROJECT });
    if (clash) continue;
    await User.collection.updateOne({ _id: u._id }, { $set: { projectKey: CUSTOMER_PROJECT } });
    rekeyed += 1;
  }

  return { mergedAccounts, rekeyed };
};
