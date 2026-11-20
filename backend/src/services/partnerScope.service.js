/**
 * Which people belong to a partner, so a partner only ever sees and serves their own.
 *
 *   channel partner  customers holding licenses from their pools, customers they added, and
 *                    customers their referral links brought in
 *   distributor      the same for their own pools, plus their channel partners and everything
 *                    under those channel partners
 *
 * Licenses are followed down the pool tree (a few levels at most), so this matches what License
 * Explorer shows them.
 */
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";

const MAX_DEPTH = 4;
const ids = (rows) => rows.map((r) => r._id);

// Everyone holding a license somewhere below these owners' pools
const holdersBelow = async (ownerIds) => {
  const holders = new Set();
  let frontier = ids(await License.find({ ownerUserId: { $in: ownerIds } }).select("_id").lean());
  for (let depth = 0; frontier.length && depth < MAX_DEPTH; depth++) {
    const children = await License.find({ parentLicenseId: { $in: frontier } }).select("_id ownerUserId").lean();
    for (const c of children) holders.add(String(c.ownerUserId));
    frontier = ids(children);
  }
  return holders;
};

/** The ids (as strings) of the people in a partner's network. */
export const partnerNetwork = async (partner) => {
  const partnerId = partner._id || partner.userid || partner;
  const role = partner.role;
  const team = [partnerId];
  const people = new Set();

  if (role === "distributor") {
    const cps = await User.find({ parentDistributor: partnerId, role: "channel_partner" }).select("_id").lean();
    for (const cp of cps) {
      team.push(cp._id);
      people.add(String(cp._id));
    }
  }

  for (const id of await holdersBelow(team)) people.add(id);
  // People they added or invited, and customers who came in through their referral links
  const added = await User.find({
    $or: [{ addedBy: { $in: team } }, { "invite.invitedBy": { $in: team } }, { "referredBy.partnerId": { $in: team } }],
  })
    .select("_id")
    .lean();
  for (const u of added) people.add(String(u._id));

  people.delete(String(partnerId));
  return people;
};

/**
 * Before a partner gives a customer a license: refuse a customer who already belongs to another
 * partner. A customer with no partner yet (no licenses, or only the organization's own) is fine.
 */
export const assertCustomerReachable = async (partner, customerId) => {
  const partnerId = String(partner._id || partner.userid || partner);
  const mine = new Set([partnerId]);
  if (partner.role === "distributor") {
    const cps = await User.find({ parentDistributor: partnerId, role: "channel_partner" }).select("_id").lean();
    for (const cp of cps) mine.add(String(cp._id));
  }

  const held = await License.find({ ownerUserId: customerId, status: { $nin: ["revoked"] } }).select("parentLicenseId").lean();
  for (const lic of held) {
    let poolId = lic.parentLicenseId;
    for (let depth = 0; poolId && depth < MAX_DEPTH; depth++) {
      const pool = await License.findById(poolId).select("ownerUserId parentLicenseId").populate("ownerUserId", "role").lean();
      if (!pool) break;
      const owner = pool.ownerUserId;
      if (owner && ["distributor", "channel_partner"].includes(owner.role)) {
        if (mine.has(String(owner._id))) return; // already one of theirs
        throw new ApiError(403, "This customer belongs to another partner. Please contact your organization.");
      }
      poolId = pool.parentLicenseId;
    }
  }
};

/** True when a license sits under one of the partner's own pools (or, for a distributor, their channel partners'). */
export const licenseUnderPartner = async (partner, license) => {
  const partnerId = String(partner._id || partner.userid || partner);
  const mine = new Set([partnerId]);
  if (partner.role === "distributor") {
    const cps = await User.find({ parentDistributor: partnerId, role: "channel_partner" }).select("_id").lean();
    for (const cp of cps) mine.add(String(cp._id));
  }
  let poolId = license.parentLicenseId;
  for (let depth = 0; poolId && depth < MAX_DEPTH; depth++) {
    const pool = await License.findById(poolId).select("ownerUserId parentLicenseId").lean();
    if (!pool) return false;
    if (mine.has(String(pool.ownerUserId))) return true;
    poolId = pool.parentLicenseId;
  }
  return false;
};
