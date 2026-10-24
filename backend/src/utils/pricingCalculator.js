const BILLING_CYCLE_MONTHS = {
  monthly:       1,
  quarterly:     3,
  "half-yearly": 6,
  yearly:        12,
};

/**
 * Normalize price to per-user-per-month regardless of how it's stored
 * per_user_per_day  → multiply by 30 to get monthly equivalent
 * per_user_per_month → return as-is
 */
export const normalizeToMonthlyPrice = (priceAmount, priceUnit) => {
  if (priceUnit === "per_user_per_day") {
    const monthly = priceAmount * 30;
    console.log(`   💱 Price normalization: ₹${priceAmount}/user/day × 30 = ₹${monthly}/user/month`);
    return monthly;
  }
  return priceAmount;
};

export const calculateSubtotal = (monthlyBaseCost, billingCycle, licenseType) => {
  const months = BILLING_CYCLE_MONTHS[billingCycle] || 1;
  
  const discountPct = licenseType?.discountConfig?.[billingCycle] 
    ?? licenseType?.getDiscount?.(billingCycle) 
    ?? 0;

  const subtotal = monthlyBaseCost * months * (1 - discountPct / 100);
  
  console.log(`   Billing cycle: ${billingCycle} (${months} months)`);
  console.log(`   Discount: ${discountPct}%`);
  console.log(`   Subtotal: ${subtotal}`);

  return Number(subtotal.toFixed(2));
};