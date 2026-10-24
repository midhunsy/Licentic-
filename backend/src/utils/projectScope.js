import ApiError from "./ApiError.js";

export const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

const PLATFORM_ROLES = ["company", "admin", "distributor", "channel_partner", "staff"];

export const resolveProjectKey = ({ role, source, orgName } = {}) => {
  if (PLATFORM_ROLES.includes(role)) return "platform";
  if (source && String(source).trim()) return `product:${slugify(source)}`;
  if (orgName && String(orgName).trim()) return `org:${slugify(orgName)}`;
  return "platform";
};

export const projectKeyFromProduct = (productName) =>
  `product:${slugify(productName || "unknown")}`;

// Within the request's organization automatically; pass tenantId for anonymous callers
export const findScopedUser = (User, { projectKey, email, excludeId = null, tenantId = null }) => {
  const query = { projectKey, email: normalizeEmail(email) };
  if (tenantId) query.tenantId = tenantId;
  if (excludeId) query._id = { $ne: excludeId };
  return User.findOne(query);
};

export const assertProjectUserUnique = async (User, { role, source, orgName, email, excludeId = null, tenantId = null }) => {
  const projectKey = resolveProjectKey({ role, source, orgName });
  const existing = await findScopedUser(User, { projectKey, email, excludeId, tenantId });
  if (existing) {
    throw new ApiError(
      409,
      `An account already exists for ${normalizeEmail(email)} in this project`
    );
  }
  return projectKey;
};
