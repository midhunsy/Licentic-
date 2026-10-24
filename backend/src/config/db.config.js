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

export const backfillUserProjectKeys = async () => {
  const users = await User.find({ projectKey: { $exists: false } });
  let count = 0;

  for (const user of users) {
    user.projectKey = resolveProjectKey({
      role: user.role,
      source: user.source,
      orgName: user.orgName,
    });
    await user.save();
    count++;
  }

  if (count > 0) {
    await User.syncIndexes();
    logger.info(`Backfilled projectKey for ${count} user(s) and rebuilt user indexes`);
  }

  return count;
};

export const initializeStores = async () => {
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