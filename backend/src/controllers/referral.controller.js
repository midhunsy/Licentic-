/**
 * Partner referrals (track only).
 *
 * Partners (distributors, channel partners) and the organization:
 *   GET   /api/referrals/options            products, plans on sale, allowed websites (for a new link)
 *   GET   /api/referrals/links              links with their numbers
 *   POST  /api/referrals/links              { productId, label?, landing: { type: checkout|website, licenseId|url }, partnerId? (organization) }
 *   PATCH /api/referrals/links/:id          { label?, active? }
 *   GET   /api/referrals/summary            clicks, sign-ups, purchases, conversion, revenue; by day, partner, product
 *   GET   /api/referrals/clients            referred customers with what they bought
 *   GET   /api/referrals/clients/export     the same as CSV
 *   GET   /api/referrals/clients/:id        one client's tracking timeline
 * A partner sees their own referrals (a distributor also their channel partners'); the organization all.
 *
 * Public: POST /api/public/referral/:code/visit { visitorId?, referrer? } -> { target }
 */
import mongoose from "mongoose";
import { ReferralLink, ReferralEvent } from "../models/referral.model.js";
import Product from "../models/product.model.js";
import License from "../models/license.model.js";
import User from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";
import { recordAudit } from "../services/audit.service.js";
import { getCorsOrigins } from "../services/corsStore.js";
import { isLocalOrigin } from "../config/corsDefaults.js";
import {
  PARTNER_ROLES,
  createReferralLink,
  landingUrl,
  recordVisit,
  referralScope,
  shareUrl,
} from "../services/referral.service.js";

const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const DAY = 86_400_000;
const TZ = process.env.TIMEZONE || "Asia/Kolkata";

// Which partners' referrals this request covers (the caller's scope, narrowed by ?partnerId)
const partnersFor = async (req) => {
  const scope = await referralScope(req.user);
  const asked = oid(req.query.partnerId);
  if (asked) {
    if (scope && !scope.some((id) => String(id) === String(asked))) throw new ApiError(403, "That partner's referrals aren't yours to see");
    return [asked];
  }
  return scope; // null = every partner in the organization
};

const range = (q, defaultDays) => {
  const to = q.to && !Number.isNaN(Date.parse(q.to)) ? new Date(q.to) : new Date();
  const from = q.from && !Number.isNaN(Date.parse(q.from)) ? new Date(q.from) : defaultDays ? new Date(to.getTime() - defaultDays * DAY) : null;
  return { from, to };
};

// ---------------------------------------------------------------- public

export const visitReferral = catchAsync(async (req, res) => {
  const target = await recordVisit(req.params.code, { visitorId: req.body?.visitorId, referrerUrl: req.body?.referrer });
  if (!target) throw new ApiError(404, "This referral link isn't active");
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ success: true, target });
});

// ---------------------------------------------------------------- links

export const referralOptions = catchAsync(async (req, res) => {
  const [products, pools] = await Promise.all([
    Product.find({ isActive: { $ne: false } }).select("name productId").sort({ name: 1 }).lean(),
    License.find({ parentLicenseId: null, status: { $nin: ["revoked", "suspended", "expired"] }, remainingUnits: { $gt: 0 } })
      .select("productId licenseTypeId remainingUnits")
      .populate("licenseTypeId", "name")
      .lean(),
  ]);
  const websites = getCorsOrigins().filter((o) => !(process.env.NODE_ENV === "production" && isLocalOrigin(o)));
  sendResponse(res, 200, "Referral options", {
    products: products.map((p) => ({
      id: p._id,
      name: p.name,
      code: p.productId,
      plans: pools
        .filter((pool) => String(pool.productId) === String(p._id))
        .map((pool) => ({ licenseId: pool._id, name: pool.licenseTypeId?.name || "Plan", remaining: pool.remainingUnits })),
    })),
    websites,
  });
});

const presentLink = (link, stats = {}) => ({
  id: link._id,
  code: link.code,
  label: link.label,
  active: link.active,
  product: link.productId ? { id: link.productId._id, name: link.productId.name } : null,
  partner: link.partnerId ? { id: link.partnerId._id, name: link.partnerId.name, role: link.partnerId.role } : null,
  landing: link.landing,
  shareUrl: shareUrl(link.code),
  landingUrl: landingUrl(link),
  clicks: link.clicks,
  lastClickAt: link.lastClickAt,
  signups: stats.signups || 0,
  conversions: stats.conversions || 0,
  purchases: stats.purchases || 0,
  revenue: Math.round((stats.revenue || 0) * 100) / 100,
  createdAt: link.createdAt,
});

export const listLinks = catchAsync(async (req, res) => {
  const partners = await partnersFor(req);
  const filter = {};
  if (partners) filter.partnerId = { $in: partners };
  if (oid(req.query.productId)) filter.productId = oid(req.query.productId);
  const links = await ReferralLink.find(filter)
    .sort({ createdAt: -1 })
    .limit(500)
    .populate("productId", "name")
    .populate("partnerId", "name role")
    .lean();
  const stats = await ReferralEvent.aggregate([
    { $match: { linkId: { $in: links.map((l) => l._id) }, type: { $in: ["signup", "purchase", "refund"] } } },
    {
      $group: {
        _id: "$linkId",
        signups: { $sum: { $cond: [{ $eq: ["$type", "signup"] }, 1, 0] } },
        purchases: { $sum: { $cond: [{ $eq: ["$type", "purchase"] }, 1, 0] } },
        conversions: { $sum: { $cond: ["$firstPurchase", 1, 0] } },
        revenue: { $sum: { $cond: [{ $in: ["$type", ["purchase", "refund"]] }, "$amount", 0] } },
      },
    },
  ]);
  const byLink = new Map(stats.map((s) => [String(s._id), s]));
  sendResponse(res, 200, "Referral links", { links: links.map((l) => presentLink(l, byLink.get(String(l._id)))) });
});

export const createLink = catchAsync(async (req, res, next) => {
  const { productId, label, landing } = req.body || {};
  const product = oid(productId) && (await Product.findById(productId).select("_id name").lean());
  if (!product) return next(new ApiError(400, "Pick a product"));

  // A partner makes links for themself; the organization may make one for any partner
  let partnerId = new mongoose.Types.ObjectId(String(req.user.userid));
  if (!PARTNER_ROLES.includes(req.user.role)) {
    const partner = oid(req.body?.partnerId) && (await User.findOne({ _id: req.body.partnerId, role: { $in: PARTNER_ROLES }, isDeleted: { $ne: true } }).select("_id").lean());
    if (!partner) return next(new ApiError(400, "Pick the partner this link is for"));
    partnerId = partner._id;
  }

  const link = await createReferralLink({ partnerId, productId: product._id, label, landing, createdBy: req.user.staff?.id || req.user.userid });
  await recordAudit({ action: "referral.link_create", entityType: "referral_link", entityId: link._id, entityLabel: `${link.code} · ${product.name}`, req });
  const full = await ReferralLink.findById(link._id).populate("productId", "name").populate("partnerId", "name role").lean();
  sendResponse(res, 201, "Referral link created", { link: presentLink(full) });
});

export const updateLink = catchAsync(async (req, res, next) => {
  const link = oid(req.params.id) && (await ReferralLink.findById(req.params.id));
  if (!link) return next(new ApiError(404, "Referral link not found"));
  const scope = await referralScope(req.user);
  if (scope && !scope.some((id) => String(id) === String(link.partnerId))) return next(new ApiError(404, "Referral link not found"));
  // Channel partners' links: a distributor can look, only the partner or the organization changes them
  if (scope && String(link.partnerId) !== String(req.user.userid)) return next(new ApiError(403, "Only the partner who owns this link (or your organization) can change it"));

  if (req.body?.label !== undefined) link.label = req.body.label ? String(req.body.label).trim().slice(0, 80) : null;
  if (req.body?.active !== undefined) link.active = req.body.active === true;
  await link.save();
  await recordAudit({ action: link.active ? "referral.link_update" : "referral.link_pause", entityType: "referral_link", entityId: link._id, entityLabel: link.code, req });
  const full = await ReferralLink.findById(link._id).populate("productId", "name").populate("partnerId", "name role").lean();
  sendResponse(res, 200, link.active ? "Referral link saved" : "Referral link paused", { link: presentLink(full) });
});

// ---------------------------------------------------------------- numbers

const sums = {
  clicks: { $sum: { $cond: [{ $eq: ["$type", "click"] }, 1, 0] } },
  signups: { $sum: { $cond: [{ $eq: ["$type", "signup"] }, 1, 0] } },
  purchases: { $sum: { $cond: [{ $eq: ["$type", "purchase"] }, 1, 0] } },
  conversions: { $sum: { $cond: ["$firstPurchase", 1, 0] } },
  revenue: { $sum: { $cond: [{ $in: ["$type", ["purchase", "refund"]] }, "$amount", 0] } },
};
const rate = (conversions, visitors) => (visitors > 0 ? Math.round((conversions / visitors) * 1000) / 10 : 0);
const money = (n) => Math.round((n || 0) * 100) / 100;

export const referralSummary = catchAsync(async (req, res) => {
  const partners = await partnersFor(req);
  const { from, to } = range(req.query, 30);
  const match = { createdAt: { $gte: from, $lte: to } };
  if (partners) match.partnerId = { $in: partners };
  if (oid(req.query.productId)) match.productId = oid(req.query.productId);

  const [out] = await ReferralEvent.aggregate([
    { $match: match },
    {
      $facet: {
        totals: [{ $group: { _id: null, ...sums, visitors: { $addToSet: { $cond: [{ $eq: ["$type", "click"] }, { $ifNull: ["$visitorId", "$_id"] }, "$$REMOVE"] } } } }],
        daily: [
          { $group: { _id: { day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: TZ } } }, ...sums } },
          { $sort: { "_id.day": 1 } },
        ],
        partners: [
          { $group: { _id: "$partnerId", ...sums } },
          { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u", pipeline: [{ $project: { name: 1, role: 1, email: 1 } }] } },
          { $sort: { revenue: -1, clicks: -1 } },
        ],
        products: [
          { $match: { productId: { $ne: null } } },
          { $group: { _id: "$productId", ...sums } },
          { $lookup: { from: "products", localField: "_id", foreignField: "_id", as: "p", pipeline: [{ $project: { name: 1 } }] } },
          { $sort: { revenue: -1, clicks: -1 } },
        ],
      },
    },
  ]);
  const t = out?.totals?.[0] || {};
  const visitors = (t.visitors || []).length;
  const linkFilter = partners ? { partnerId: { $in: partners } } : {};
  const [links, activeLinks] = await Promise.all([ReferralLink.countDocuments(linkFilter), ReferralLink.countDocuments({ ...linkFilter, active: true })]);

  sendResponse(res, 200, "Referral summary", {
    from,
    to,
    links,
    activeLinks,
    clicks: t.clicks || 0,
    visitors,
    signups: t.signups || 0,
    purchases: t.purchases || 0,
    conversions: t.conversions || 0,
    conversionRate: rate(t.conversions || 0, visitors || t.clicks || 0),
    revenue: money(t.revenue),
    daily: (out?.daily || []).map((d) => ({ day: d._id.day, clicks: d.clicks, signups: d.signups, conversions: d.conversions, revenue: money(d.revenue) })),
    partners: (out?.partners || []).map((p) => ({
      id: p._id,
      name: p.u?.[0]?.name || "Removed partner",
      role: p.u?.[0]?.role || null,
      clicks: p.clicks,
      signups: p.signups,
      purchases: p.purchases,
      conversions: p.conversions,
      revenue: money(p.revenue),
    })),
    products: (out?.products || []).map((p) => ({
      id: p._id,
      name: p.p?.[0]?.name || "Removed product",
      clicks: p.clicks,
      signups: p.signups,
      conversions: p.conversions,
      revenue: money(p.revenue),
    })),
  });
});

// ---------------------------------------------------------------- referred clients

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const clientRows = async (req, { limit, skip }) => {
  const partners = await partnersFor(req);
  const match = { role: "customer", "referredBy.partnerId": partners ? { $in: partners } : { $exists: true } };
  const q = String(req.query.q || "").trim().slice(0, 100);
  if (q) {
    const re = new RegExp(escapeRegex(q), "i");
    match.$or = [{ name: re }, { email: re }];
  }
  const productId = oid(req.query.productId);
  const pipeline = [
    { $match: match },
    { $lookup: { from: "referrallinks", localField: "referredBy.linkId", foreignField: "_id", as: "link", pipeline: [{ $project: { code: 1, label: 1, productId: 1 } }] } },
    { $set: { link: { $first: "$link" } } },
    ...(productId ? [{ $match: { "link.productId": productId } }] : []),
    {
      $lookup: {
        from: "referralevents",
        let: { cid: "$_id" },
        as: "money",
        pipeline: [
          { $match: { $expr: { $and: [{ $eq: ["$customerId", "$$cid"] }, { $in: ["$type", ["purchase", "refund"]] }] } } },
          {
            $group: {
              _id: null,
              purchases: { $sum: { $cond: [{ $eq: ["$type", "purchase"] }, 1, 0] } },
              revenue: { $sum: "$amount" },
              firstPurchaseAt: { $min: { $cond: [{ $eq: ["$type", "purchase"] }, "$createdAt", null] } },
              lastPurchaseAt: { $max: { $cond: [{ $eq: ["$type", "purchase"] }, "$createdAt", null] } },
            },
          },
        ],
      },
    },
    { $set: { money: { $first: "$money" } } },
    {
      $lookup: {
        from: "referralrewards",
        let: { cid: "$_id" },
        as: "reward",
        pipeline: [
          { $match: { $expr: { $and: [{ $eq: ["$customerId", "$$cid"] }, { $ne: ["$status", "reversed"] }] } } },
          { $group: { _id: null, amount: { $sum: "$amount" } } },
        ],
      },
    },
    { $set: { reward: { $first: "$reward" } } },
    { $lookup: { from: "users", localField: "referredBy.partnerId", foreignField: "_id", as: "partner", pipeline: [{ $project: { name: 1, role: 1 } }] } },
    { $lookup: { from: "products", localField: "link.productId", foreignField: "_id", as: "product", pipeline: [{ $project: { name: 1 } }] } },
    { $sort: { "referredBy.at": -1, _id: -1 } },
    {
      $facet: {
        rows: [{ $skip: skip }, { $limit: limit }],
        total: [{ $count: "n" }],
      },
    },
  ];
  const [out] = await User.aggregate(pipeline);
  const rows = out?.rows || [];
  const licenses = await License.find({ ownerUserId: { $in: rows.map((r) => r._id) } })
    .select("ownerUserId productId status endDate")
    .populate("productId", "name")
    .lean();
  return {
    total: out?.total?.[0]?.n || 0,
    clients: rows.map((r) => {
      const own = licenses.filter((l) => String(l.ownerUserId) === String(r._id));
      const active = own.filter((l) => l.status === "active");
      return {
        id: r._id,
        name: r.name,
        email: r.email,
        partner: r.partner?.[0] ? { id: r.partner[0]._id, name: r.partner[0].name, role: r.partner[0].role } : null,
        product: r.product?.[0]?.name || null,
        link: r.link ? { code: r.link.code, label: r.link.label } : { code: r.referredBy?.code || null, label: null },
        referredAt: r.referredBy?.at || null,
        purchases: r.money?.purchases || 0,
        revenue: money(r.money?.revenue),
        reward: money(r.reward?.amount),
        firstPurchaseAt: r.money?.firstPurchaseAt || null,
        lastPurchaseAt: r.money?.lastPurchaseAt || null,
        status: active.length ? "active" : own.length ? "lapsed" : r.money?.purchases ? "refunded" : "signed_up",
        licenses: own.map((l) => ({ product: l.productId?.name || null, status: l.status, endDate: l.endDate })),
      };
    }),
  };
};

export const referredClients = catchAsync(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const { total, clients } = await clientRows(req, { limit, skip: (page - 1) * limit });
  sendResponse(res, 200, "Referred clients", { clients, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

export const clientTimeline = catchAsync(async (req, res, next) => {
  const client = oid(req.params.id) && (await User.findOne({ _id: req.params.id, role: "customer" }).select("name email referredBy createdAt").lean());
  if (!client?.referredBy?.partnerId) return next(new ApiError(404, "Referred client not found"));
  const scope = await referralScope(req.user);
  if (scope && !scope.some((id) => String(id) === String(client.referredBy.partnerId))) return next(new ApiError(404, "Referred client not found"));

  const [events, link, partner, licenses] = await Promise.all([
    ReferralEvent.find({ customerId: client._id }).sort({ createdAt: 1 }).populate("productId", "name").lean(),
    client.referredBy.linkId ? ReferralLink.findById(client.referredBy.linkId).populate("productId", "name").lean() : null,
    User.findById(client.referredBy.partnerId).select("name role").lean(),
    License.find({ ownerUserId: client._id }).select("productId licenseTypeId status startDate endDate").populate("productId", "name").populate("licenseTypeId", "name").lean(),
  ]);
  // The first click on their link from before they signed up (same link, earliest)
  const firstClick = link
    ? await ReferralEvent.findOne({ linkId: link._id, type: "click", createdAt: { $lte: client.referredBy.at || new Date() } }).sort({ createdAt: -1 }).select("createdAt referrerUrl").lean()
    : null;

  sendResponse(res, 200, "Referred client", {
    client: { id: client._id, name: client.name, email: client.email, referredAt: client.referredBy.at },
    partner: partner ? { id: partner._id, name: partner.name, role: partner.role } : null,
    link: link ? { code: link.code, label: link.label, product: link.productId?.name, landing: link.landing?.type, shareUrl: shareUrl(link.code) } : null,
    timeline: [
      ...(firstClick ? [{ type: "click", at: firstClick.createdAt, detail: firstClick.referrerUrl ? `from ${firstClick.referrerUrl}` : null }] : []),
      ...events.map((e) => ({
        type: e.type,
        at: e.createdAt,
        product: e.productId?.name || null,
        amount: e.amount || 0,
        firstPurchase: e.firstPurchase,
      })),
    ],
    licenses: licenses.map((l) => ({ product: l.productId?.name, plan: l.licenseTypeId?.name, status: l.status, startDate: l.startDate, endDate: l.endDate })),
  });
});

const csvCell = (v) => {
  const s = v == null ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const exportClients = catchAsync(async (req, res) => {
  const { clients } = await clientRows(req, { limit: 10_000, skip: 0 });
  const head = ["Client", "Email", "Partner", "Product", "Link", "Referred on", "Purchases", "Revenue (Rs, incl. GST)", "Partner reward (Rs)", "First purchase", "Last purchase", "Status"];
  const lines = clients.map((c) =>
    [c.name, c.email, c.partner?.name, c.product, [c.link?.code, c.link?.label].filter(Boolean).join(" · "), c.referredAt && new Date(c.referredAt).toISOString().slice(0, 10), c.purchases, c.revenue, c.reward, c.firstPurchaseAt && new Date(c.firstPurchaseAt).toISOString().slice(0, 10), c.lastPurchaseAt && new Date(c.lastPurchaseAt).toISOString().slice(0, 10), c.status]
      .map(csvCell)
      .join(",")
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="referred-clients-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.status(200).send("﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n"));
});
