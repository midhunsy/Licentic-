/**
 * Data-principal rights under India's DPDP Act 2023: a user can download the
 * personal data held about them, and a customer can have their account erased.
 *
 * Erasure anonymises the account instead of deleting records: invoices and
 * payments must be kept for 8 years under GST law (CGST Act s.36), so those
 * stay, holding only the billing snapshot printed on the invoice.
 */
import bcrypt from "bcryptjs";
import User from "../models/user.model.js";
import License from "../models/license.model.js";
import Transaction from "../models/transaction.model.js";
import CustomerSupport from "../models/customerSupport.model.js";
import RefreshToken from "../models/refreshToken.model.js";
import AuditLog from "../models/auditLog.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import { toPublicUser } from "../services/user.service.js";
import { revokeAllSessions, clearSessionCookies } from "../services/session.service.js";
import { recordAudit } from "../services/audit.service.js";

// GET /api/user/me/data-export — everything we hold about the caller, as a JSON download
export const exportMyData = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;
  const user = await User.findById(userId).lean();
  if (!user) return next(new ApiError(404, "User not found"));

  const [licenses, transactions, supportTickets, sessions, activity] = await Promise.all([
    License.find({ ownerUserId: userId })
      .select("licenseKey status billingPeriod startDate endDate maxLimits usage productId licenseTypeId createdAt")
      .populate("productId", "name")
      .populate("licenseTypeId", "name")
      .lean(),
    Transaction.find({ userId })
      .select("orderId transactionId amount subtotal gstAmount currency status billingCycle invoiceNumber invoiceDate creditNoteNumber tax refundedAt createdAt")
      .lean(),
    CustomerSupport.find({ email: user.email }).select("-__v").lean(),
    RefreshToken.find({ userId }).select("createdAt expiresAt revokedAt userAgent ip").lean(),
    AuditLog.find({ actorId: userId }).select("action entityType entityId ip createdAt").sort({ createdAt: -1 }).limit(1000).lean(),
  ]);

  await recordAudit({ action: "privacy.export", entityType: "user", entityId: userId, req });

  const profile = toPublicUser(user);
  delete profile.resetPasswordToken;
  res.setHeader("Content-Disposition", `attachment; filename=licentic-data-${userId}.json`);
  res.status(200).json({
    exportedAt: new Date().toISOString(),
    profile,
    licenses,
    transactions,
    supportTickets,
    sessions,
    activity,
  });
});

// POST /api/user/me/erase { password, confirm: "DELETE" } — customers only
export const eraseMyAccount = catchAsync(async (req, res, next) => {
  const { password, confirm } = req.body || {};
  if (confirm !== "DELETE") return next(new ApiError(400, 'Type DELETE to confirm'));
  if (req.user.role !== "customer") {
    return next(new ApiError(403, "Partner and company accounts are closed through support, as other accounts depend on them"));
  }

  const user = await User.findById(req.user.userid).select("+password");
  if (!user || user.isDeleted) return next(new ApiError(404, "User not found"));
  if (!user.password || !(await bcrypt.compare(String(password || ""), user.password))) {
    return next(new ApiError(401, "Password is incorrect"));
  }

  const live = await License.countDocuments({ ownerUserId: user._id, status: { $in: ["active", "queued", "suspended"] } });
  if (live > 0) {
    return next(
      new ApiError(409, "You still have a live license. Let it expire (turn off auto-renew) or ask support to cancel it, then try again.")
    );
  }

  const originalEmail = user.email;
  const erasedEmail = `erased-${user._id}@erased.invalid`;
  const now = new Date();

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        name: "Erased user",
        email: erasedEmail,
        orgName: null,
        gstin: null,
        stateCode: null,
        billingAddress: null,
        password: null,
        mfaEnabled: false,
        mfaSecret: null,
        mfaPendingSecret: null,
        mfaPendingName: null,
        mfaDevices: [],
        mfaBackupCodes: [],
        resetPasswordToken: null,
        resetPasswordExpires: null,
        isDeleted: true,
        isActive: false,
        deletedAt: now,
        deletedBy: user._id,
      },
      $unset: { preferences: 1, backgroundImage: 1 },
    }
  );
  await revokeAllSessions(user._id); // also invalidates outstanding access tokens
  await RefreshToken.deleteMany({ userId: user._id });
  await CustomerSupport.updateMany(
    { email: originalEmail },
    { $set: { fullName: "Erased user", email: erasedEmail, phoneNumber: null, companyName: null } }
  );

  await recordAudit({
    action: "privacy.erasure",
    entityType: "user",
    entityId: user._id,
    meta: { retained: "invoices and payments (GST record-keeping)" },
    req,
  });

  clearSessionCookies(res);
  res.status(200).json({
    success: true,
    message: "Your account has been erased. Invoices are kept for the period GST law requires.",
  });
});
