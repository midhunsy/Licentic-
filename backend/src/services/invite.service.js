/**
 * Account invitations: how people get into an account someone else created.
 *
 * Nobody is sent a password. A new account gets a password nobody knows, plus a one-time link
 * (stored only as a SHA-256 hash, valid for INVITE_TTL_HOURS, 72 by default). Opening the link
 * lets the person choose their own password, which also proves they own the email address.
 * Sending a new link cancels the previous one.
 */
import crypto from "crypto";
import User from "../models/user.model.js";
import Organization from "../models/organization.model.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";
import { sendInviteEmail } from "./email/email.service.js";
import { recordAudit } from "./audit.service.js";
import logger from "../config/logger.config.js";

export const inviteTtlHours = () => {
  const hours = Number(process.env.INVITE_TTL_HOURS);
  return Number.isFinite(hours) && hours >= 1 && hours <= 720 ? hours : 72;
};

const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

// A password nobody knows: the account can't be signed into until the invitation is accepted
export const unusablePassword = () => crypto.randomBytes(48).toString("base64url");

const dashboardUrl = () => String(process.env.FRONTEND_URL || process.env.CLIENT_URL || "").replace(/\/+$/, "");

/** Where an invitation stands, from the account's `invite` fields. */
export const inviteStatus = (user, now = new Date()) => {
  const invite = user?.invite;
  if (!invite?.sentAt) return null;
  if (invite.acceptedAt) return "accepted";
  return invite.expiresAt && new Date(invite.expiresAt) > now ? "pending" : "expired";
};

/**
 * Added from the dashboard with a password nobody was told (older versions made a random one and
 * emailed nothing): never invited, never changed a password. Self sign-ups have no `addedBy`.
 */
export const neverChosePassword = (user) =>
  !inviteStatus(user) && !user?.passwordChangedAt && !!user?.addedBy && !user?.isDefaultPassword;

/**
 * Issues a fresh link for an account and emails it. Returns the link too, so the person who
 * invited them can pass it on if the email doesn't arrive (it works once, and only until it expires).
 */
export const issueInvite = async (userOrId, { invitedBy = null, reason = "account", req = null } = {}) => {
  const user = await withoutTenantScope(() =>
    User.findById(userOrId?._id || userOrId).select("name email role tenantId invite passwordChangedAt")
  );
  if (!user) throw new Error("Account not found for invitation");

  const token = crypto.randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + inviteTtlHours() * 60 * 60 * 1000);
  await withoutTenantScope(() =>
    User.updateOne(
      { _id: user._id },
      {
        $set: {
          "invite.tokenHash": hashToken(token),
          "invite.expiresAt": expiresAt,
          "invite.sentAt": now,
          "invite.invitedBy": invitedBy || user.invite?.invitedBy || null,
          "invite.reason": reason,
          "invite.acceptedAt": null,
        },
        $inc: { "invite.sentCount": 1 },
      }
    )
  );

  const url = `${dashboardUrl()}/accept-invite/${token}`;
  const org = await withoutTenantScope(() => Organization.findById(user.tenantId).select("name").lean());
  let emailed = false;
  try {
    await sendInviteEmail({ to: user.email, name: user.name, role: user.role, organizationName: org?.name, url, expiresAt, reason });
    emailed = true;
  } catch (err) {
    logger.error("Invitation email failed", { userId: String(user._id), error: err.message });
  }

  await recordAudit({
    action: (user.invite?.sentCount || 0) > 0 ? "user.invite_resent" : "user.invite_sent",
    entityType: "user",
    entityId: user._id,
    tenantId: user.tenantId,
    entityLabel: user.email,
    meta: { reason, expiresAt, emailed },
    subjectUserIds: [user._id],
    req,
  });
  return { url, expiresAt, emailed };
};

/** The account behind a link that is still good, or null. */
export const findByInviteToken = async (token) => {
  if (!token || String(token).length < 20 || String(token).length > 100) return null;
  const user = await withoutTenantScope(() =>
    User.findOne({ "invite.tokenHash": hashToken(token), "invite.acceptedAt": null, isDeleted: { $ne: true } }).select(
      "name email role tenantId isActive invite.tokenHash invite.expiresAt invite.sentAt invite.sentCount invite.invitedBy invite.reason invite.acceptedAt"
    )
  );
  if (!user || !user.invite?.expiresAt || new Date(user.invite.expiresAt) <= new Date()) return null;
  return user;
};
