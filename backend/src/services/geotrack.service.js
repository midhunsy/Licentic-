import axios from "axios";
import crypto from "crypto";
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import { generateLicenseKey } from "../utils/generateLicenseKey.js";

/**
 * Provisions a GeoTrack account for a license
 * @param {Object} params - Provisioning parameters
 * @param {string} params.licenseId - The created license ID
 * @param {string} params.userId - The user ID
 * @param {string} params.transactionId - The transaction ID
 * @param {string} params.parentLicenseId - The parent license ID
 * @param {boolean} params.isUpgrade - Whether this is an upgrade
 * @returns {Promise<Object>} GeoTrack API response
 */
export const provisionGeoTrackAccount = async ({
  licenseId,
  userId,
  transactionId,
  parentLicenseId,
  isUpgrade = false
}) => {
  try {
    console.log("\n🚀 STARTING GEOTRACK PROVISIONING...");
    console.log("   License ID:", licenseId);
    console.log("   User ID:", userId);
    console.log("   Is Upgrade:", isUpgrade);

    // Fetch user
    const user = await User.findById(userId);
    if (!user) {
      throw new Error("User not found");
    }

    // Fetch created license with populated fields
    const license = await License.findById(licenseId)
      .populate("licenseTypeId")
      .populate("productId");

    if (!license) {
      throw new Error("License not found");
    }

    // Fetch parent license
    const parentLicense = await License.findById(parentLicenseId)
      .populate("licenseTypeId")
      .populate("productId");

    if (!parentLicense) {
      throw new Error("Parent license not found");
    }

    // Check if this is a GeoTrack product
    const productName = parentLicense.productId?.name?.toLowerCase() || "";
    const isGeoTrackProduct =
      productName.includes("geotrack") ||
      productName.includes("trackon") ||
      productName.includes("geo-track");

    if (!isGeoTrackProduct) {
      console.log(`ℹ️ Product "${parentLicense.productId?.name}" - GeoTrack skipped`);
      return { skipped: true, reason: "Not a GeoTrack product" };
    }

    // Extract user count from license features
    const parentFeatures = parentLicense.licenseTypeId?.features instanceof Map
      ? Object.fromEntries(parentLicense.licenseTypeId.features)
      : parentLicense.licenseTypeId?.features || {};

    const maxUsers = parentFeatures['user-limit'] || 
                     parentFeatures['users'] || 
                     parentFeatures['user'] || 
                     1;

    console.log("   Max Users:", maxUsers);

    // Prepare safe values
    const safeEmail = user.email || "unknown@geotrack.local";
    const safeName = user.name || safeEmail.split("@")[0];
    // TODO(security S-06): GeoTrack receives the bcrypt hash so the same login works there.
    // Replace with SSO or a GeoTrack-side invite flow, then stop sending credentials.
    const safePassword = user.password || crypto.randomBytes(16).toString("hex");
    const safeCompanyName = user.orgName || `${safeName}'s Company`;
    const safeLicenseKey = license?.licenseKey || generateLicenseKey();

    const safeSubdomain = safeCompanyName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .replace(/^-+|-+$/g, "")
      .substring(0, 30);

    // Map plan names to GeoTrack plan types
    const PLAN_MAP = {
      starter: "starter",
      basic: "starter",
      professional: "professional",
      pro: "professional",
      business: "business",
      enterprise: "enterprise",
    };

    const rawPlanName = parentLicense.licenseTypeId?.name?.toLowerCase();
    const resolvedPlanType = PLAN_MAP[rawPlanName];

    if (!resolvedPlanType) {
      throw new Error(`Unsupported GeoTrack plan: ${parentLicense.licenseTypeId?.name}`);
    }

    console.log("   Plan Type:", resolvedPlanType);
    console.log("   Subdomain:", safeSubdomain);

    // Build payload
    const geotrackPayload = {
      lmsLicenseId: license._id.toString(),
      purchaseId: transactionId,
      licenseKey: safeLicenseKey,
      email: safeEmail,
      password: safePassword,
      fullName: safeName,
      companyName: safeCompanyName,
      subdomain: safeSubdomain,
      planType: resolvedPlanType,
      maxUsers: maxUsers,
      expiryDate: license.endDate.toISOString(),
      isRenewal: isUpgrade,
      lmsUserId: license.ownerUserId.toString(),
    };

    // Generate signature
    const GEOTRACK_SECRET = process.env.GEOTRACK_WEBHOOK_SECRET;
    if (!GEOTRACK_SECRET || !process.env.GEOTRACK_WEBHOOK_URL) {
      throw new Error("GeoTrack provisioning is not configured (GEOTRACK_WEBHOOK_URL / GEOTRACK_WEBHOOK_SECRET)");
    }
    const signature = crypto
      .createHmac("sha256", GEOTRACK_SECRET)
      .update(JSON.stringify(geotrackPayload))
      .digest("hex");

    console.log("📤 Calling GeoTrack API...");

    // Make API call

    const response = await axios.post(
      `${process.env.GEOTRACK_WEBHOOK_URL}/integrations/lms/license-purchase`,
      geotrackPayload,
      {
        headers: {
          "Content-Type": "application/json",
          "x-lms-signature": signature,
        },
        timeout: 30000,
      }
    );

    console.log("✅ GeoTrack provisioning successful!");
    console.log("   Company ID:", response.data?.company?.id);
    console.log("   Subdomain:", response.data?.company?.subdomain);
    console.log("   LMS User ID stored:", response.data?.license?.lmsUserId);

    return {
      success: true,
      data: response.data
    };

  } catch (err) {
    console.error("❌ GeoTrack provisioning failed:", err.message);

    if (err.response) {
      console.error(`   Status: ${err.response.status}`);
      console.error(`   Data:`, err.response.data);
    }

    throw err; // Re-throw so caller can handle
  }
};
