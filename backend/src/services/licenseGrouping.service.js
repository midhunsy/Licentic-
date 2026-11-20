/**
 * One entry per customer per product.
 *
 * A customer can hold several licenses for the same product: the one in use, a renewal queued to
 * start when it ends (same plan allocated again), and older ones (expired, renewed, upgraded).
 * Lists of customers show one entry: the license that matters now (active, then suspended, then
 * queued, then the most recent of the rest), with the queued renewals attached to it instead of
 * appearing as another customer.
 */
const PRIORITY = { active: 0, suspended: 1, queued: 2, inactive: 3, expired: 4, renewed: 5, upgraded: 6, revoked: 7 };

const idOf = (v) => String(v?._id || v || "");
const startOf = (l) => new Date(l.scheduledStartDate || l.startDate || l.createdAt || 0).getTime();

export const oneEntryPerCustomerProduct = (licenses = []) => {
  const groups = new Map();
  for (const lic of licenses) {
    const key = `${idOf(lic.ownerUserId)}:${idOf(lic.productId)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(lic);
  }
  return [...groups.values()].map((list) => {
    const sorted = [...list].sort(
      (a, b) => (PRIORITY[a.status] ?? 9) - (PRIORITY[b.status] ?? 9) || new Date(b.endDate || 0) - new Date(a.endDate || 0)
    );
    const [primary, ...rest] = sorted;
    const queued = rest
      .filter((l) => l.status === "queued")
      .sort((a, b) => startOf(a) - startOf(b))
      .map((l) => ({
        _id: l._id,
        licenseType: l.licenseTypeId?.name || null,
        startDate: l.scheduledStartDate || l.startDate || null,
        endDate: l.endDate || null,
        billingPeriod: l.billingPeriod || null,
      }));
    return { ...primary, queuedLicenses: queued, otherLicenses: rest.length - queued.length };
  });
};
