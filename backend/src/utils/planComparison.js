import { LICENSE_TYPE_TO_TIER } from '../config/planHierarchy.js';
import { getProductTiers } from '../services/productTierStore.js';

/**
 * Normalize license type identifier to lowercase slug
 * Handles: ObjectId, string name, slug, or object with name property
 */
function normalizeLicenseType(licenseType) { 
  if (!licenseType) return null;
  
  // Handle MongoDB ObjectId or object with name/slug
  if (typeof licenseType === 'object') {
    return (licenseType.slug || licenseType.name || String(licenseType._id || licenseType))
      .toLowerCase()
      .trim();
  }
  
  return String(licenseType).toLowerCase().trim();
}

/**
 * Get tier number for a license type
 * @param {string|object} licenseType - License type name or object
 * @returns {number|null} Tier number or null if unknown
 */
function getLicenseTier(licenseType, productId = null) {
  const normalized = normalizeLicenseType(licenseType);
  if (!normalized) return null;

  // ✅ Check product-specific tier map first
  if (productId) {
    const productIdStr = String(productId);
    const productTiers = getProductTiers(productIdStr);

    if (productTiers) {
      const tier = productTiers[normalized];
      if (tier !== undefined) {
        console.log(`   🎯 Product-specific tier: "${normalized}" → tier ${tier} (productId: ${productIdStr})`);
        return tier;
      }
    }
  }

  // ✅ Fall back to default tier map
  const tier = LICENSE_TYPE_TO_TIER[normalized];

  if (tier === undefined) {
    console.warn(`⚠️ Unknown license type: "${normalized}". Defaulting to tier 0.`);
    return 0;
  }

  return tier;
}

/**
 * Calculate price per day for fair comparison across durations
 * @param {number} totalPrice - Total price paid
 * @param {Date} startDate - License start date
 * @param {Date} endDate - License end date
 * @returns {number} Price per day (rounded to 4 decimals)
 */
function calculatePricePerDay(totalPrice, startDate, endDate) {
  const price = Number(totalPrice) || 0;
  if (price <= 0) return 0;
  
  const start = new Date(startDate);
  const end = new Date(endDate);
  const durationMs = end - start;
  
  if (durationMs <= 0) {
    console.warn(`⚠️ Invalid date range: ${start} to ${end}`);
    return 0;
  }
  
  const durationDays = Math.ceil(durationMs / (1000 * 60 * 60 * 24));
  return Number((price / durationDays).toFixed(4));
}

/**
 * Get duration in days for a billing cycle
 * @param {string} billingCycle - monthly, quarterly, half-yearly, yearly
 * @returns {number} Number of days
 */
function getBillingCycleDays(billingCycle) {
  const daysMap = {
    'monthly': 30,
    'quarterly': 90,
    'half-yearly': 180,
    'yearly': 365
  };
  
  return daysMap[billingCycle] || 30;
}

/**
 * Calculate remaining days in a license
 * @param {Date} endDate - License end date
 * @param {Date} referenceDate - Reference date (default: now)
 * @returns {number} Remaining days (0 if expired)
 */
function calculateRemainingDays(endDate, referenceDate = new Date()) {
  const end = new Date(endDate);
  const now = new Date(referenceDate);
  const remainingMs = end - now;
  
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
}

/**
 * Core comparison logic - determines relationship between two plans
 * @param {Object} currentLicense - Current active license object
 * @param {Object} newLicenseTypeId - New license type (object with name/id)
 * @param {string} newBillingCycle - New billing cycle
 * @param {number} newSubtotal - New plan subtotal price
 * @returns {Object} Comparison result with type, tier info, pricing
 */
function comparePlans(currentLicense, newLicenseTypeId, newBillingCycle, newSubtotal) {
  // ✅ Extract productId for product-specific tier resolution
  const productId = currentLicense.productId?._id || currentLicense.productId || null;

  // Extract current license data
  const currentTier = getLicenseTier(currentLicense.licenseTypeId, productId);
  // ✅ Use subtotal (pre-GST) for fair plan comparison
  const currentPrice = currentLicense.priceSnapshot?.subtotal || 0;
  const currentPricePerDay = calculatePricePerDay(
    currentPrice,
    currentLicense.startDate,
    currentLicense.endDate
  );
  
  // Extract new license data
  const newTier = getLicenseTier(newLicenseTypeId, productId);
  const newDurationDays = getBillingCycleDays(newBillingCycle);
  
  // Calculate new price per day
  const newStartDate = new Date();
  const newEndDate = new Date(newStartDate);
  newEndDate.setDate(newEndDate.getDate() + newDurationDays);
  const newPricePerDay = calculatePricePerDay(newSubtotal, newStartDate, newEndDate);
  
  // Tier comparison
  const tierDiff = newTier - currentTier;
  const priceDiff = newPricePerDay - currentPricePerDay;
  
  // Determine relationship type
  let type;
  const currentNormalized = normalizeLicenseType(currentLicense.licenseTypeId);
  const newNormalized = normalizeLicenseType(newLicenseTypeId);
  
  // SAME plan check (base name matches, regardless of billing cycle)
  if (currentNormalized === newNormalized) {
    type = 'SAME';
  } else if (tierDiff > 0) {
    type = 'UPGRADE';
  } else if (tierDiff < 0) {
    type = 'DOWNGRADE';
  } else {
    // Same tier but different plan (e.g., different features at same tier)
    type = 'LATERAL';
  }
  
  return {
    type,
    tierDiff,
    priceDiff: Number(priceDiff.toFixed(4)),
    currentTier,
    newTier,
    currentPricePerDay: Number(currentPricePerDay.toFixed(4)),
    newPricePerDay: Number(newPricePerDay.toFixed(4)),
    currentPlanName: currentLicense.licenseTypeId?.name || currentNormalized,
    newPlanName: newLicenseTypeId?.name || newNormalized,
    currentBillingCycle: currentLicense.billingPeriod || 'monthly',
    newBillingCycle: newBillingCycle
  };
}

/**
 * Calculate prorated credit for upgrade
 * @param {Object} currentLicense - Current active license
 * @returns {Object} Credit info with amount and details
 */
function calculateUpgradeCredit(currentLicense) {
  // ✅ ALWAYS use subtotal (pre-GST) for credit calculation
  // GST is a tax component — it should never be credited back as plan value
  const currentPrice = currentLicense.priceSnapshot?.subtotal || 0;

  if (currentPrice <= 0) {
    console.warn("⚠️ priceSnapshot.subtotal is zero for license:", 
      currentLicense._id,
      currentLicense.isDirectPurchase ? "(Free Plan)" : "(Manual Allocation)"
    );

    return {
      creditAmount: 0,
      reason: currentLicense.isDirectPurchase ? 'FREE_PLAN' : 'MANUAL_ALLOCATION'
    };
  }
  
  const remainingDays = calculateRemainingDays(currentLicense.endDate);
  
  // No credit if expired
  if (remainingDays <= 0) {
    return {
      creditAmount: 0,
      reason: 'EXPIRED'
    };
  }
  
  const pricePerDay = calculatePricePerDay(
    currentPrice,
    currentLicense.startDate,
    currentLicense.endDate
  );
  
  const creditAmount = Number((pricePerDay * remainingDays).toFixed(2));
  
  return {
    creditAmount,
    reason: 'PRORATED',
    details: {
      originalPrice: currentPrice,
      pricePerDay: Number(pricePerDay.toFixed(4)),
      remainingDays,
      calculation: `${pricePerDay.toFixed(4)} × ${remainingDays} days`
    }
  };
}

export {
  normalizeLicenseType,
  getLicenseTier,
  calculatePricePerDay,
  calculateRemainingDays,
  comparePlans,
  calculateUpgradeCredit,
  getBillingCycleDays
};