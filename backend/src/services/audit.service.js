import AuditLog from "../models/auditLog.model.js";
import logger from "../config/logger.config.js";
import { getContext } from "../utils/requestContext.js";

/**
 * Appends an audit entry. Never throws: a failed audit write is logged, the
 * business action it describes still completes.
 *
 * Actor and tenant default to the current request's user and organization.
 */
export const recordAudit = async ({
  action,
  entityType,
  entityId = null,
  before = null,
  after = null,
  meta = null,
  tenantId,
  actorId,
  actorRole,
  req,
}) => {
  try {
    const ctx = getContext() || {};
    await AuditLog.create({
      action,
      entityType,
      entityId,
      before,
      after,
      meta,
      tenantId: tenantId || ctx.tenantId || undefined,
      actorId: actorId || ctx.userId || null,
      actorRole: actorRole || ctx.role || (ctx.integration ? "integration" : "system"),
      ip: req?.ip || null,
      requestId: req?.id || ctx.requestId || null,
    });
  } catch (err) {
    logger.error("Audit write failed", { action, entityType, entityId: String(entityId), error: err.message });
  }
};
