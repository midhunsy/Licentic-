import ApiError from "./ApiError.js";

export const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const PLATFORM_ROLES = ["company", "admin", "distributor", "channel_partner", "staff"];

/**
 * Where an email must be unique inside an organization:
 *   "platform"  the organization's own people (owner, staff, partners)
 *   "customer"  customers: ONE account per email, holding licenses for any number of products
 *
 * Older customer accounts carry "product:<name>", "org:<name>" or "platform" from when every
 * product had its own customer account; services/customerMerge.service.js folds those into one
 * account per email at startup. Lookups therefore match customers by role, never by this key.
 */
export const CUSTOMER_PROJECT = "customer";

export const resolveProjectKey = ({ role } = {}) =>
  PLATFORM_ROLES.includes(role) ? "platform" : CUSTOMER_PROJECT;

// Within the request's organization automatically; pass tenantId for anonymous callers. Deactivated
// accounts count (the email is still theirs); folded duplicates no longer carry the email.
const customerQuery = ({ email, tenantId = null, excludeId = null }) => {
  const query = { role: "customer", email: normalizeEmail(email) };
  if (tenantId) query.tenantId = tenantId;
  if (excludeId) query._id = { $ne: excludeId };
  return query;
};

/** The customer account for an email (the oldest, if older data still has several). */
export const findCustomerByEmail = (User, { email, tenantId = null, excludeId = null }) =>
  User.findOne(customerQuery({ email, tenantId, excludeId })).sort({ createdAt: 1 });

export const assertProjectUserUnique = async (User, { role, email, excludeId = null, tenantId = null }) => {
  const projectKey = resolveProjectKey({ role });
  const existing =
    projectKey === CUSTOMER_PROJECT
      ? await findCustomerByEmail(User, { email, tenantId, excludeId })
      : await User.findOne({
          projectKey,
          email: normalizeEmail(email),
          ...(tenantId ? { tenantId } : {}),
          ...(excludeId ? { _id: { $ne: excludeId } } : {}),
        });
  if (existing) {
    const err = new ApiError(
      409,
      projectKey === CUSTOMER_PROJECT
        ? `${normalizeEmail(email)} is already a customer. Give them the new product's license from their existing account.`
        : `An account already exists for ${normalizeEmail(email)}`
    );
    err.existingUserId = existing._id;
    throw err;
  }
  return projectKey;
};
