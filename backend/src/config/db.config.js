import mongoose from "mongoose";
import { config } from "./env.config.js";
import logger from "./logger.config.js";
import User from "../models/user.model.js";
import Transaction from "../models/transaction.model.js";
import { resolveProjectKey } from "../utils/projectScope.js";
import { seedFeatureRegistries } from "../services/featureRegistryStore.js";
import { seedProductTiers } from "../services/productTierStore.js";
import { syncProductIds } from "../services/productId.service.js";
import { loadCorsOrigins } from "../services/corsStore.js";
import { ensureDefaultTenant } from "../services/tenant.service.js";
import { mergeDuplicateCustomers } from "../services/customerMerge.service.js";

// Sets only projectKey (no full-document save), so one record with an odd value elsewhere
// can't stop the API from starting
export const backfillUserProjectKeys = async () => {
  const users = await User.find({ projectKey: { $exists: false } }).select("role source orgName").lean();
  const ops = users.map((user) => ({
    updateOne: {
      filter: { _id: user._id },
      update: { $set: { projectKey: resolveProjectKey({ role: user.role, source: user.source, orgName: user.orgName }) } },
    },
  }));
  if (ops.length) await User.collection.bulkWrite(ops, { ordered: false });
  const count = ops.length;

  if (count > 0) {
    await User.syncIndexes();
    logger.info(`Backfilled projectKey for ${count} user(s) and rebuilt user indexes`);
  }

  return count;
};

/**
 * Live data had a license reference saved as text ("[ \"ObjectId('...')\" ]") instead of an
 * ObjectId, which makes every load-and-save of that user fail. The id inside the text is
 * unambiguous, so it is turned back into an ObjectId; text without an id is left as it is.
 * Idempotent: does nothing once the data is clean.
 */
export const repairUserLicenseRefs = async () => {
  const users = mongoose.connection.db.collection("users");
  const broken = await users.find({ ownedLicenseId: { $elemMatch: { $type: "string" } } }, { projection: { ownedLicenseId: 1 } }).toArray();
  let repaired = 0;
  for (const user of broken) {
    const fixed = user.ownedLicenseId.flatMap((ref) => {
      if (typeof ref !== "string") return [ref];
      const ids = ref.match(/[0-9a-f]{24}/gi) || [];
      return ids.length ? ids.map((id) => new mongoose.Types.ObjectId(id)) : [ref];
    });
    await users.updateOne({ _id: user._id }, { $set: { ownedLicenseId: fixed } });
    repaired++;
  }
  if (repaired > 0) logger.info(`Repaired text license references on ${repaired} user(s)`);
  return repaired;
};

export const initializeStores = async () => {
  await repairUserLicenseRefs();
  // Tenancy first: every document must belong to an organization before
  // the per-tenant unique index on users is built
  await ensureDefaultTenant();
  await User.syncIndexes();
  // Invoice numbers moved from a global unique index to one per organization
  await Transaction.syncIndexes();

  const backfilled = await backfillUserProjectKeys();
  if (backfilled > 0) {
    logger.info(`Backfilled projectKey for ${backfilled} user(s)`);
  }
  // One customer account per email: fold the per-product accounts older versions created
  const merged = await mergeDuplicateCustomers();
  if (merged.mergedAccounts > 0 || merged.rekeyed > 0) {
    logger.info(`Customer accounts: ${merged.mergedAccounts} duplicate(s) merged, ${merged.rekeyed} moved to the shared key`);
  }

  const syncCount = await syncProductIds();
  if (syncCount > 0) {
    logger.info(`Backfilled productId for ${syncCount} product(s)`);
  }

  const registryResult = await seedFeatureRegistries();
  logger.info(
    `Feature registry store ready (seeded: ${registryResult.seeded}, matched: ${registryResult.matched}, unmatched: ${registryResult.unmatched}, total: ${registryResult.total})`
  );

  const tierResult = await seedProductTiers();
  logger.info(`Product tier store ready (seeded: ${tierResult.seeded}, total: ${tierResult.total})`);

  const originCount = await loadCorsOrigins();
  logger.info(`CORS store ready (${originCount.length} origins)`);
};

export const connectDB = async () => {
    try {
        await mongoose.connect(config.dbUri);
        logger.info("Database connected");

        await initializeStores();
    } catch (error) {
        logger.error("Database connection error:", error);
        process.exit(1);
    }
}