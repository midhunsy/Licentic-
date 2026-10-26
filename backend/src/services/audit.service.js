import { getContext } from "../utils/requestContext.js";
import { getActivity, queueEntry, writeEntry } from "./activity.service.js";

/**
 * Appends an audit entry. Never throws: a failed audit write is logged, the
 * business action it describes still completes.
 *
 * Actor and tenant default to the current request's user and organization. During a
 * request the entry is written just before the response goes out, and only if the request
 * succeeded (a rolled-back action leaves no entry); pass `always: true` for entries that
 * describe a failure (e.g. a wrong password). `subjectUserIds` names extra people the entry
 * is about, so they and the partners above them can read it.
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
  outcome = "success",
  always = false,
  subjectUserIds = [],
  entityLabel = null,
}) => {
  const ctx = getContext() || {};
  const activeReq = req || getActivity()?.req || null;
  const entry = {
    action,
    entityType,
    entityId,
    before,
    after,
    meta,
    tenantId: tenantId || ctx.tenantId || undefined,
    actorId: actorId === undefined ? ctx.userId || null : actorId,
    actorRole: actorRole || ctx.role || (ctx.integration ? "integration" : "system"),
    ip: activeReq?.ip || null,
    requestId: activeReq?.id || ctx.requestId || null,
    userAgent: activeReq?.get?.("user-agent")?.slice(0, 200) || null,
    route: activeReq ? `${activeReq.method} ${activeReq.baseUrl || ""}${activeReq.route?.path || activeReq.path}` : null,
    outcome,
    source: "action",
    entityLabel,
    extraUserIds: subjectUserIds,
  };
  if (!queueEntry(entry, { always: always || outcome === "failed" })) await writeEntry(entry);
};
