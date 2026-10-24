/**
 * Operator tool for creating privileged accounts (company, admin), which the API
 * deliberately refuses to create.
 *
 * Usage:
 *   node src/scripts/create-user.mjs --role admin --email ops@licentic.org --name "Platform Admin"
 *   node src/scripts/create-user.mjs --role company --email owner@acme.com --name "Acme Owner" [--tenant acme]
 *
 * --tenant is the organization ID (slug); without it the default organization is used.
 * New organizations are better created by a platform admin (POST /api/organizations),
 * which also creates the owner account.
 *
 * A random temporary password is printed once; the user must change it at first login.
 */
import crypto from "crypto";
import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../../.env") });

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => {
    if (arg.startsWith("--")) pairs.push([arg.slice(2), all[i + 1]]);
    return pairs;
  }, [])
);

const ROLES = ["company", "admin", "distributor", "channel_partner"];
if (!ROLES.includes(args.role) || !args.email || !args.name) {
  console.error(`Usage: --role <${ROLES.join("|")}> --email <email> --name <name> [--org <org>]`);
  process.exit(1);
}

const { default: User } = await import("../models/user.model.js");
const { resolveProjectKey, normalizeEmail } = await import("../utils/projectScope.js");
const { ensureDefaultTenant, findOrganizationBySlug } = await import("../services/tenant.service.js");

await mongoose.connect(process.env.MONGODB_URI);

const defaultOrg = await ensureDefaultTenant();
const org = args.tenant ? await findOrganizationBySlug(args.tenant) : defaultOrg;
if (!org) {
  console.error(`No organization with ID "${args.tenant}"`);
  await mongoose.disconnect();
  process.exit(1);
}

const email = normalizeEmail(args.email);
const projectKey = resolveProjectKey({ role: args.role });
if (await User.exists({ tenantId: org._id, projectKey, email })) {
  console.error(`An account for ${email} already exists`);
  await mongoose.disconnect();
  process.exit(1);
}

const tempPassword = crypto.randomBytes(12).toString("base64url");
await User.create({
  name: args.name,
  email,
  role: args.role,
  orgName: args.org || org.name,
  tenantId: org._id,
  projectKey,
  password: tempPassword,
  mustChangePassword: true,
  isDefaultPassword: true,
});

console.log(`Created ${args.role} account for ${email} in organization "${org.slug}"`);
console.log(`Temporary password (shown once): ${tempPassword}`);
await mongoose.disconnect();
