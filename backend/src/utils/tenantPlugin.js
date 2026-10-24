import mongoose from "mongoose";
import { getContext, runWithContext } from "./requestContext.js";

// Runs fn with tenant scoping switched off (platform lookups, cross-tenant resolution).
// The await happens inside the context: Mongoose queries only execute when awaited.
export const withoutTenantScope = (fn) =>
  runWithContext({ ...(getContext() || {}), bypass: true }, async () => await fn());

// Id of the default organization, set once at startup (see services/tenant.service.js)
let defaultTenantId = null;
export const setDefaultTenantId = (id) => {
  defaultTenantId = id;
};
export const getDefaultTenantId = () => defaultTenantId;

const QUERY_OPS = [
  "find",
  "findOne",
  "countDocuments",
  "distinct",
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
];

const activeTenant = () => {
  const ctx = getContext();
  return ctx && !ctx.bypass && ctx.tenantId ? ctx.tenantId : null;
};

/**
 * Multi-tenancy for a schema:
 * - adds an indexed `tenantId`
 * - scopes every query and aggregate to the request's tenant (unless the filter
 *   already names a tenantId, or the call runs inside withoutTenantScope)
 * - stamps new documents with the request's tenant, or else with one resolved from
 *   a related document (`resolveTenant`), or else with the default organization
 */
export const tenantPlugin = (schema, { resolveTenant } = {}) => {
  if (!schema.path("tenantId")) {
    schema.add({
      tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", index: true },
    });
  }

  function scopeQuery() {
    const tenantId = activeTenant();
    if (!tenantId) return;
    if (this.getFilter().tenantId === undefined) this.where({ tenantId });
  }
  for (const op of QUERY_OPS) schema.pre(op, scopeQuery);

  schema.pre("aggregate", function () {
    const tenantId = activeTenant();
    if (!tenantId) return;
    this.pipeline().unshift({ $match: { tenantId: new mongoose.Types.ObjectId(String(tenantId)) } });
  });

  schema.pre("validate", async function () {
    if (this.tenantId) return;
    this.tenantId =
      activeTenant() || (resolveTenant ? await resolveTenant(this) : null) || defaultTenantId;
  });

  schema.pre("insertMany", async function (next, docs) {
    const list = Array.isArray(docs) ? docs : [docs];
    for (const doc of list) {
      if (!doc.tenantId) doc.tenantId = activeTenant() || defaultTenantId;
    }
  });
};

// Resolver helper: copy the tenant of a referenced document (ignores request scoping)
export const tenantFrom = (modelName, field) => async (doc) => {
  const ref = doc[field];
  if (!ref) return null;
  const found = await withoutTenantScope(() =>
    mongoose.model(modelName).findById(ref?._id || ref).select("tenantId").lean()
  );
  return found?.tenantId || null;
};

// First resolver that finds a tenant wins
export const firstTenant = (...resolvers) => async (doc) => {
  for (const resolve of resolvers) {
    const tenantId = await resolve(doc);
    if (tenantId) return tenantId;
  }
  return null;
};
