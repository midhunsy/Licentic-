/**
 * Sales people: a partner's (or the organization's) own sales team. They don't sign in; wallet
 * activations, transfers and renewal follow-ups record who did the work.
 *
 *   GET    /api/sales-people           ?all=1 includes the inactive ones
 *   POST   /api/sales-people           { name, email?, phone?, code? }
 *   PATCH  /api/sales-people/:id       any of those, or { active }
 *   DELETE /api/sales-people/:id       makes them inactive (history keeps their name)
 */
import mongoose from "mongoose";
import SalesPerson from "../models/salesPerson.model.js";
import { WalletEntry } from "../models/wallet.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ownerOf = (req) => req.user.userid; // staff act as the organization

const clean = (body = {}, { partial = false } = {}) => {
  const out = {};
  if (!partial || body.name !== undefined) {
    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 80) throw new ApiError(400, "Name must be 2 to 80 characters");
    out.name = name;
  }
  if (body.email !== undefined) {
    const email = String(body.email || "").trim().toLowerCase();
    if (email && !EMAIL.test(email)) throw new ApiError(400, "That email address doesn't look right");
    out.email = email || null;
  }
  if (body.phone !== undefined) {
    const phone = String(body.phone || "").trim();
    if (phone && !/^[+\d][\d\s-]{6,19}$/.test(phone)) throw new ApiError(400, "That phone number doesn't look right");
    out.phone = phone || null;
  }
  if (body.code !== undefined) {
    const code = String(body.code || "").trim().toUpperCase();
    if (code && !/^[A-Z0-9_-]{2,30}$/.test(code)) throw new ApiError(400, "Code: 2 to 30 letters, digits, - or _");
    out.code = code || null;
  }
  if (body.active !== undefined) out.active = body.active !== false;
  return out;
};

export const listSalesPeople = catchAsync(async (req, res) => {
  const filter = { ownerId: ownerOf(req), ...(req.query.all ? {} : { active: true }) };
  const people = await SalesPerson.find(filter).sort({ active: -1, name: 1 }).lean();
  // What each one sold (wallet activations, renewals and transfers, not undone)
  const totals = await WalletEntry.aggregate([
    { $match: { salesPersonId: { $in: people.map((p) => p._id) }, reversedAt: null, "transfer.takenBackAt": null, amount: { $lt: 0 } } },
    { $group: { _id: "$salesPersonId", amount: { $sum: { $multiply: ["$amount", -1] } }, count: { $sum: 1 } } },
  ]);
  const totalOf = new Map(totals.map((t) => [String(t._id), t]));
  sendResponse(res, 200, "Sales people", {
    salesPeople: people.map((p) => ({
      id: p._id,
      name: p.name,
      email: p.email,
      phone: p.phone,
      code: p.code,
      active: p.active,
      sold: Math.round((totalOf.get(String(p._id))?.amount || 0) * 100) / 100,
      deals: totalOf.get(String(p._id))?.count || 0,
    })),
  });
});

export const createSalesPerson = catchAsync(async (req, res) => {
  const data = clean(req.body);
  const count = await SalesPerson.countDocuments({ ownerId: ownerOf(req) });
  if (count >= 500) throw new ApiError(400, "At most 500 sales people");
  const doc = await SalesPerson.create({ ...data, ownerId: ownerOf(req) });
  sendResponse(res, 201, `${doc.name} added`, { salesPerson: { id: doc._id, ...data, active: true } });
});

export const updateSalesPerson = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return next(new ApiError(404, "Sales person not found"));
  const doc = await SalesPerson.findOneAndUpdate({ _id: req.params.id, ownerId: ownerOf(req) }, { $set: clean(req.body, { partial: true }) }, { new: true, runValidators: true }).lean();
  if (!doc) return next(new ApiError(404, "Sales person not found"));
  sendResponse(res, 200, "Saved", { salesPerson: { id: doc._id, name: doc.name, email: doc.email, phone: doc.phone, code: doc.code, active: doc.active } });
});

export const deactivateSalesPerson = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return next(new ApiError(404, "Sales person not found"));
  const doc = await SalesPerson.findOneAndUpdate({ _id: req.params.id, ownerId: ownerOf(req) }, { $set: { active: false } }, { new: true }).lean();
  if (!doc) return next(new ApiError(404, "Sales person not found"));
  sendResponse(res, 200, `${doc.name} is no longer active`, {});
});
