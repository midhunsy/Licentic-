import mongoose from "mongoose";
import Organization from "../models/organization.model.js";
import Product from "../models/product.model.js";
import logger from "../config/logger.config.js";
import { setDefaultTenantId, getDefaultTenantId, withoutTenantScope } from "../utils/tenantPlugin.js";

export const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

// Collections whose documents belong to a tenant
const TENANT_COLLECTIONS = [
  "users",
  "products",
  "licensetypes",
  "licenses",
  "transaction2",
  "suspensionrequests",
  "partnerprograms",
  "customersupports",
  "featureregistries",
  "userusages",
  "auditlogs",
  "apikeys",
];

/**
 * Makes sure a default organization exists and that every pre-tenancy document
 * belongs to it. Idempotent: safe on every start.
 */
export const ensureDefaultTenant = async () => {
  let org = await Organization.findOne({ isDefault: true });
  if (!org) {
    org = await Organization.create({
      name: process.env.DEFAULT_ORG_NAME || "Default Organization",
      slug: slugify(process.env.DEFAULT_ORG_SLUG || process.env.DEFAULT_ORG_NAME || "default"),
      isDefault: true,
    });
    logger.info("Created default organization", { orgId: org._id });
  }
  setDefaultTenantId(org._id);

  const db = mongoose.connection.db;
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  let migrated = 0;
  for (const name of TENANT_COLLECTIONS) {
    if (!existing.has(name)) continue;
    const result = await db
      .collection(name)
      .updateMany({ tenantId: { $exists: false } }, { $set: { tenantId: org._id } });
    migrated += result.modifiedCount;
  }
  if (migrated > 0) logger.info(`Assigned ${migrated} existing document(s) to the default organization`);

  return org;
};

export const findOrganizationBySlug = (slug) =>
  Organization.findOne({ slug: slugify(slug) });

/**
 * Organization for an anonymous request: explicit tenant slug first, then the
 * product named by `source`, then the default organization.
 */
export const resolveTenantForPublicRequest = async ({ tenant, source } = {}) => {
  if (tenant) {
    const org = await findOrganizationBySlug(tenant);
    if (org) return org._id;
  }
  if (source) {
    const target = slugify(source);
    const products = await withoutTenantScope(() => Product.find().select("name tenantId").lean());
    const match = products.find((p) => slugify(p.name) === target);
    if (match?.tenantId) return match.tenantId;
  }
  return getDefaultTenantId();
};
