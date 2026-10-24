/**
 * Plan Hierarchy Configuration
 * Based on: Starter → Professional → Business → Enterprise
 */
const PLAN_TIERS = {
  FREE:         0,
  STARTER:      1,
  PROFESSIONAL: 2,
  BUSINESS:     3,
  ENTERPRISE:   4,
};

// =====================
// PRODUCT-SPECIFIC TIER MAPS
// For products where plan names have different tier meanings
// Key: productId as string (MongoDB ObjectId)
// =====================
const PRODUCT_TIER_MAP = {
  "69b7e431a01880ebe871e5d0": {
    'basic':        PLAN_TIERS.FREE,
    'starter':      PLAN_TIERS.STARTER,
    'professional': PLAN_TIERS.PROFESSIONAL,
    'business':     PLAN_TIERS.BUSINESS,
    'enterprise':   PLAN_TIERS.ENTERPRISE,
  },
};

// =====================
// DEFAULT TIER MAP
// Used for all 6 other products
// 'starter' = free tier for these products
// =====================
const LICENSE_TYPE_TO_TIER = {
  // FREE TIER (tier 0)
  'starter':      PLAN_TIERS.FREE,
  'starter plan': PLAN_TIERS.FREE,
  'free':         PLAN_TIERS.FREE,
  'free plan':    PLAN_TIERS.FREE,
  'basic':        PLAN_TIERS.FREE,

  // PROFESSIONAL TIER (tier 2)
  'professional':      PLAN_TIERS.PROFESSIONAL,
  'professional plan': PLAN_TIERS.PROFESSIONAL,
  'pro':               PLAN_TIERS.PROFESSIONAL,

  // BUSINESS TIER (tier 3)
  'business':      PLAN_TIERS.BUSINESS,
  'business plan': PLAN_TIERS.BUSINESS,

  // ENTERPRISE TIER (tier 4)
  'enterprise':      PLAN_TIERS.ENTERPRISE,
  'enterprise plan': PLAN_TIERS.ENTERPRISE,
};

export {
  PLAN_TIERS,
  LICENSE_TYPE_TO_TIER,
  PRODUCT_TIER_MAP
};