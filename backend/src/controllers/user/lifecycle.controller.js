// Customer deactivation / reactivation and permanent deletion of users (company only).
// Distributor and channel-partner deactivation stays in management.controller.js.
import licenseModel from "../../models/license.model.js";
import Transaction from "../../models/transaction.model.js";
import User from "../../models/user.model.js";
import RefreshToken from "../../models/refreshToken.model.js";
import { PartnerProgram } from "../../models/partnerProgram.model.js";
import SuspensionRequest from "../../models/suspensionRequest.model.js";
import ApiError from "../../utils/ApiError.js";
import sendResponse from "../../utils/ApiResponse.js";
import catchAsync from "../../utils/catchAsync.js";
import { afterCommit } from "../../utils/transaction.js";
import { recordAudit } from "../../services/audit.service.js";
import { emitForLicenses } from "../../services/webhook.service.js";
import { sendSuspensionEmail, sendReactivationEmail } from "../../services/email/email.service.js";
import mongoose from "mongoose";
import logger from "../../config/logger.config.js";

const MANAGED_ROLES = ["distributor", "channel_partner", "customer"];
const CUSTOMER_SUSPENSION_REASON = "Customer account deactivated";
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deactivating a customer: blocks sign-in (ends every session) and suspends their active
 * and queued licenses, marked so that reactivating the customer restores exactly those.
 * Runs inside the caller's transaction.
 */
export const deactivateCustomer = async ({ req, res, session, currentUser, customer }) => {
  const now = new Date();
  const licenses = await licenseModel
    .find({ ownerUserId: customer._id, status: { $in: ["active", "queued"] } })
    .populate("productId", "name")
    .session(session);

  for (const license of licenses) {
    license.previousStatus = license.status;
    license.status = "suspended";
    license.suspendedAt = now;
    license.suspendedBy = currentUser._id;
    license.suspensionReason = CUSTOMER_SUSPENSION_REASON;
    license.suspendedWithOwner = true;
    await license.save({ session });
  }

  customer.isDeleted = true;
  customer.tokenVersion = (customer.tokenVersion || 0) + 1; // ends every session
  customer.deletedAt = now;
  customer.deletedBy = currentUser._id;
  customer.activeLicenseId = [];
  await customer.save({ session });
  await RefreshToken.updateMany({ userId: customer._id, revokedAt: null }, { $set: { revokedAt: now } }, { session });

  await recordAudit({
    action: "user.deactivate",
    entityType: "user",
    entityId: customer._id,
    meta: { role: "customer", licensesSuspended: licenses.length },
    req,
  });

  afterCommit(res, async () => {
    await emitForLicenses("license.suspended", licenses, { reason: CUSTOMER_SUSPENSION_REASON });
    for (const license of licenses) {
      await sendSuspensionEmail({
        to: customer.email,
        userName: customer.name,
        productName: license.productId?.name || "Your product",
        licenseKey: license.licenseKey,
        reason: CUSTOMER_SUSPENSION_REASON,
        suspendedBy: currentUser.name,
        suspendedAt: now,
      }).catch((err) => logger.error("Customer suspension email failed", { error: err.message }));
    }
  });

  sendResponse(res, 200, "Customer deactivated", {
    user: { id: customer._id, name: customer.name, email: customer.email, role: customer.role },
    licensesSuspended: licenses.length,
    message: licenses.length
      ? `${licenses.length} license(s) suspended. Reactivating the customer restores them.`
      : "The customer had no active licenses.",
  });
};

/**
 * Reactivating a customer: restores the licenses suspended with them, extending each end
 * date by the days it was suspended (the same rule as reactivating one license).
 */
export const restoreCustomerLicenses = async ({ customer, currentUser, session }) => {
  const now = new Date();
  const licenses = await licenseModel
    .find({ ownerUserId: customer._id, status: "suspended", suspendedWithOwner: true })
    .populate("productId", "name")
    .session(session);

  const restored = [];
  for (const license of licenses) {
    const days = license.suspendedAt ? Math.ceil((now - license.suspendedAt) / DAY_MS) : 0;
    const endDate = new Date(license.endDate);
    endDate.setDate(endDate.getDate() + days);
    license.endDate = endDate;
    license.status = now > endDate ? "expired" : license.previousStatus || "active";
    license.previousStatus = "suspended";
    license.suspendedWithOwner = false;
    license.reactivatedAt = now;
    license.reactivatedBy = currentUser._id;
    license.suspendedDays = (license.suspendedDays || 0) + days;
    await license.save({ session });
    restored.push(license);
  }

  const active = restored.filter((l) => l.status === "active").map((l) => l._id);
  if (active.length) await User.updateOne({ _id: customer._id }, { $addToSet: { activeLicenseId: { $each: active } } }, { session });
  return restored;
};

export const afterCustomerRestored = (res, { customer, currentUser, restored }) =>
  afterCommit(res, async () => {
    await emitForLicenses("license.reactivated", restored, { reason: "Customer account reactivated" });
    for (const license of restored.filter((l) => l.status === "active")) {
      await sendReactivationEmail({
        to: customer.email,
        userName: customer.name,
        productName: license.productId?.name || "Your product",
        licenseKey: license.licenseKey,
        reactivatedBy: currentUser.name,
        reactivatedAt: new Date(),
        expiryDate: license.endDate,
      }).catch((err) => logger.error("Customer reactivation email failed", { error: err.message }));
    }
  });

/**
 * Why a user can't be erased: anything that history, invoices or the partner tree points
 * at. Users with none of these were created by mistake and can be deleted for good.
 */
export const deletionBlockers = async (userId) => {
  const [licenses, payments, children, requests] = await Promise.all([
    licenseModel.countDocuments({ $or: [{ ownerUserId: userId }, { createdBy: userId }] }),
    Transaction.countDocuments({ userId }),
    User.countDocuments({ parentDistributor: userId }),
    SuspensionRequest.countDocuments({ requestedBy: userId }),
  ]);
  const blockers = [];
  if (licenses) blockers.push(`${licenses} license${licenses === 1 ? "" : "s"}`);
  if (payments) blockers.push(`${payments} payment${payments === 1 ? "" : "s"}`);
  if (children) blockers.push(`${children} channel partner${children === 1 ? "" : "s"} under them`);
  if (requests) blockers.push(`${requests} suspension request${requests === 1 ? "" : "s"}`);
  return blockers;
};

// DELETE /api/user/:userId — permanent; only for users with no history (else deactivate)
export const deleteUser = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.userId)) return next(new ApiError(400, "Invalid user ID"));
  const user = await User.findById(req.params.userId);
  if (!user) return next(new ApiError(404, "User not found"));
  if (!MANAGED_ROLES.includes(user.role)) {
    return next(new ApiError(400, "Only distributors, channel partners and customers can be deleted here"));
  }

  const blockers = await deletionBlockers(user._id);
  if (blockers.length) {
    return next(
      new ApiError(
        409,
        `${user.name} can't be deleted permanently because they have ${blockers.join(", ")}. Deactivate them instead; their records are kept for invoices and history.`
      )
    );
  }

  await RefreshToken.deleteMany({ userId: user._id });
  // An accepted partner application keeps its record, without the link to the erased account
  await PartnerProgram.updateMany({ userId: user._id }, { $set: { userId: null } });
  await User.deleteOne({ _id: user._id });

  await recordAudit({
    action: "user.delete",
    entityType: "user",
    entityId: user._id,
    before: { name: user.name, email: user.email, role: user.role },
    req,
  });

  sendResponse(res, 200, `${user.name} was deleted permanently`, { deletedId: user._id });
});
