import ApiError from "../utils/ApiError.js";
import userModel from "../models/user.model.js";
import bcrypt from "bcryptjs";
import {
  resolveProjectKey,
  normalizeEmail,
} from "../utils/projectScope.js";
import { getTenantId } from "../utils/requestContext.js";
import { getDefaultTenantId } from "../utils/tenantPlugin.js";

// An organization's API key scopes these calls to that organization; the legacy
// global key works on the default organization.
const callerTenant = () => getTenantId() || getDefaultTenantId();

export const syncCustomerService = async ({ name, email, source, password }) => {
  const tenantId = callerTenant();
  const projectKey = resolveProjectKey({ role: "customer", source });

  let user = await userModel.findOne({ tenantId, projectKey, email: normalizeEmail(email) });

  if (!user) {
    user = await userModel.create({
      name,
      email: normalizeEmail(email),
      password,
      source: source || "unknown",
      tenantId,
      projectKey,
      role: "customer",
    });
  }

  return { user };
};

export const checkCustomerExistsService = async (email, source = null) => {
  const query = { tenantId: callerTenant(), email: normalizeEmail(email) };
  if (source) query.projectKey = resolveProjectKey({ role: "customer", source });
  const user = await userModel.findOne(query);
  return !!user;
};

export const loginCustomerService = async (email, password, source = null) => {
  try {
    const query = { tenantId: callerTenant(), email: normalizeEmail(email) };
    if (source) query.projectKey = resolveProjectKey({ role: "customer", source });

    const customer = await userModel.findOne(query);

    // One answer for unknown email and wrong password, so emails can't be enumerated
    const isPasswordValid =
      !!customer && typeof customer.password === "string" && (await bcrypt.compare(password, customer.password));

    if (!isPasswordValid || customer.isDeleted) {
      return {
        success: false,
        message: "Invalid email or password"
      };
    }

    return {
      success: true,
      customer: {
        name: customer.name,
        email: customer.email,
        customerId: customer._id,
        projectKey: customer.projectKey,
      }
    };
  } catch (error) {
    console.error("Login service error:", error);
    return {
      success: false,
      message: "An error occurred during login"
    };
  }
};

export const syncCustomerPasswordService = async (email, passwordHash, source = null) => {
  const query = { tenantId: callerTenant(), email: normalizeEmail(email) };
  if (source) query.projectKey = resolveProjectKey({ role: "customer", source });

  const user = await userModel.findOne(query);

  if (!user) {
    throw new Error("User not found in LMS");
  }
  if (!/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(String(passwordHash))) {
    throw new ApiError(400, "passwordHash must be a bcrypt hash");
  }
  user.password = passwordHash;
  user.$locals.passwordIsHash = true; // stored as given; rejected unless it is a bcrypt hash
  // A password set elsewhere ends the LMS sessions that used the old one
  user.tokenVersion = (user.tokenVersion || 0) + 1;

  await user.save();

  return user;
};
