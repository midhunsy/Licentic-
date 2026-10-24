import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Per-request context carried through every await of a request.
 *   tenantId — organization the caller belongs to; queries are scoped to it
 *   bypass   — platform-level callers (platform admin, legacy global API key) see all tenants
 * No context (cron jobs, webhooks, anonymous calls) means no automatic scoping.
 */
const storage = new AsyncLocalStorage();

export const runWithContext = (context, fn) => storage.run(context, fn);

export const getContext = () => storage.getStore() || null;

export const getTenantId = () => {
  const ctx = getContext();
  return ctx && !ctx.bypass ? ctx.tenantId || null : null;
};
