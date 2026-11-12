/**
 * Email delivery health, for the platform's operators (System Settings → Email delivery).
 *
 *   GET  /api/system/email          is email set up, outbox counts, recent failures with a fix
 *   POST /api/system/email/test     { to? } one real email right now; Microsoft's answer as is
 *   POST /api/system/email/retry    retry the waiting emails now instead of on schedule
 *
 * Email goes out through Microsoft Graph as EMAIL_FROM. A failed email is kept in the outbox and
 * retried for about 8 hours (services/email/transporter.js).
 */
import EmailOutbox from "../models/emailOutbox.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import sendResponse from "../utils/ApiResponse.js";
import { recordAudit } from "../services/audit.service.js";
import { deliverNow, emailErrorText, processEmailOutbox } from "../services/email/transporter.js";

const SETTINGS = ["MICROSOFT_TENANT_ID", "MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET", "EMAIL_FROM"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What a Microsoft error means and what to do about it. */
export const explainEmailError = (text = "") => {
  const t = String(text);
  const rules = [
    [/Missing required environment variable: (\w+)/, (m) => `${m[1]} is not set in the server's backend/.env. Add it and restart the API.`],
    [/AADSTS7000215|AADSTS7000222|invalid_client|client secret/i, () => "The Microsoft client secret is wrong or has expired. Create a new secret in Azure (App registrations → Certificates & secrets), put it in MICROSOFT_CLIENT_SECRET and restart."],
    [/AADSTS700016|application.*not found/i, () => "MICROSOFT_CLIENT_ID doesn't match an app in this Microsoft 365 tenant."],
    [/AADSTS90002|AADSTS900023|tenant.*not found/i, () => "MICROSOFT_TENANT_ID is wrong."],
    [/MailboxNotEnabledForRESTAPI|MailboxNotHostedInExchangeOnline/i, () => "The sender (EMAIL_FROM) has no Exchange Online mailbox. Give that user a licence with Exchange Online, or use a shared mailbox."],
    [/ErrorInvalidUser|ResourceNotFound|Request_ResourceNotFound|user.*not.*(found|exist)/i, () => "The sender address (EMAIL_FROM) doesn't exist in this Microsoft 365 tenant. Use a real mailbox or shared mailbox of your domain."],
    [/ErrorAccessDenied|Access is denied|Authorization_RequestDenied|HTTP 403/i, () => "Microsoft refused to send as EMAIL_FROM. In Azure, the app needs the Mail.Send *application* permission with admin consent; if your Exchange admin set an application access policy, it must include this mailbox."],
    [/ErrorSendAsDenied/i, () => "The app may not send as this address. Use the mailbox's own address in EMAIL_FROM."],
    [/ErrorQuotaExceeded|ErrorMessageSizeExceeded/i, () => "The sender mailbox is full or the message is too large."],
    [/HTTP 429|ApplicationThrottled|TooManyRequests/i, () => "Microsoft is throttling for a moment. Waiting emails are retried automatically."],
    [/ENOTFOUND|ETIMEDOUT|ECONNREFUSED|ECONNRESET|EAI_AGAIN|fetch failed|network/i, () => "The server couldn't reach Microsoft (login.microsoftonline.com, graph.microsoft.com). Check its internet access, DNS and firewall."],
  ];
  for (const [re, hint] of rules) {
    const m = t.match(re);
    if (m) return hint(m);
  }
  return null;
};

const configured = () => Object.fromEntries(SETTINGS.map((k) => [k, !!process.env[k]]));

export const emailStatus = catchAsync(async (req, res) => {
  const day = new Date(Date.now() - 86_400_000);
  const [counts, problems, recentSent] = await Promise.all([
    EmailOutbox.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    EmailOutbox.find({ status: { $in: ["pending", "sending", "failed"] } })
      .select("to subject status attempts lastError nextAttemptAt createdAt")
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
    EmailOutbox.countDocuments({ status: "sent", sentAt: { $gte: day } }),
  ]);
  const byStatus = Object.fromEntries(counts.map((c) => [c._id, c.count]));
  const settings = configured();
  const missing = SETTINGS.filter((k) => !settings[k]);
  const latestError = problems.find((p) => p.lastError)?.lastError || null;
  sendResponse(res, 200, "Email delivery", {
    sender: process.env.EMAIL_FROM || null,
    senderName: process.env.EMAIL_FROM_NAME || null,
    settings,
    missing,
    // "ok" until something is waiting or has failed
    state: missing.length ? "not_configured" : (byStatus.failed || 0) + (byStatus.pending || 0) > 0 ? "problems" : "ok",
    outbox: { waiting: (byStatus.pending || 0) + (byStatus.sending || 0), failed: byStatus.failed || 0, deliveredAfterRetry24h: recentSent },
    latestError,
    latestHint: explainEmailError(latestError) || (missing.length ? `${missing.join(", ")} not set in the server's backend/.env.` : null),
    problems: problems.map((p) => ({ ...p, hint: explainEmailError(p.lastError) })),
  });
});

export const sendTestEmail = catchAsync(async (req, res, next) => {
  const to = String(req.body?.to || "").trim().toLowerCase();
  if (!EMAIL.test(to)) return next(new ApiError(400, "Enter the email address to send the test to"));
  const at = new Date().toLocaleString("en-IN", { timeZone: process.env.TIMEZONE || "Asia/Kolkata" });
  try {
    await deliverNow({
      to,
      subject: "Licentic test email",
      html: `<p>This is a test email from Licentic, sent ${at}.</p><p>If you can read this, invitations, license emails and invoices can reach your customers.</p>`,
    });
    await recordAudit({ action: "email.test", entityType: "email", entityLabel: to, outcome: "success", req });
    sendResponse(res, 200, `Sent to ${to}. If it doesn't arrive within a few minutes, check the spam folder.`, { sent: true, to });
  } catch (err) {
    const error = emailErrorText(err);
    await recordAudit({ action: "email.test", entityType: "email", entityLabel: to, outcome: "failed", meta: { error }, req });
    // 200 with sent:false: the request worked, the email didn't, and the page shows why
    sendResponse(res, 200, "Microsoft didn't accept the email", { sent: false, to, error, hint: explainEmailError(error) });
  }
});

export const retryEmailsNow = catchAsync(async (req, res) => {
  // Everything waiting becomes due now, then one pass of the retry job
  await EmailOutbox.updateMany({ status: "pending" }, { $set: { nextAttemptAt: new Date() } });
  const result = await processEmailOutbox({ limit: 200 });
  sendResponse(res, 200, `${result.sent} sent, ${result.retried} still failing${result.failed ? `, ${result.failed} given up` : ""}`, result);
});
