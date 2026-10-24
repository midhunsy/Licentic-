import { createTransporter } from './transporter.js';
import { getActivationTemplate } from './templates/activation.template.js';
import { getUpgradeTemplate } from './templates/upgrade.template.js';
import { getExpiryReminderTemplate, getExpiryReminderAdminTemplate } from './templates/expiryReminder.template.js';
import { getLicenseExpiredTemplate } from './templates/licenseExpired.template.js';
import { getAllocationReceivedTemplate } from './templates/allocationReceived.template.js';
import { getAllocationConfirmedTemplate } from './templates/allocationConfirmed.template.js';
import { getPasswordResetTemplate } from './templates/passwordReset.template.js';
import { getSuspensionTemplate, getReactivationTemplate, getRequestApprovedTemplate, getRequestRejectedTemplate } from './templates/suspension.template.js';
import { getUserDeactivationTemplate, getUserReactivationTemplate, getCompanyUserDeactivationNotificationTemplate, getCompanyUserReactivationNotificationTemplate } from './templates/userDeactivation.template.js';
import {
  getCompanyLicenseSuspensionNotificationTemplate,
  getAllocatorLicenseSuspensionNotificationTemplate,
  getCompanyLicenseReactivationNotificationTemplate,
  getAllocatorLicenseReactivationNotificationTemplate,
} from './templates/licenseSuspensionNotification.template.js';
import { getUserUpgradeTemplate } from './templates/userUpgrade.template.js';
import { getDailySummaryTemplate } from "./templates/dailysummary.template.js";
import { 
  getManualRenewalSuccessTemplate,
  getAutoRenewalReminderTemplate,
  getAutoRenewalSuccessTemplate,
  getAutoRenewalFailedTemplate
} from './templates/renewal.template.js';
import logger from '../../config/logger.config.js';


const DEFAULT_SENDER = {
  name: process.env.EMAIL_FROM_NAME,
  address: process.env.EMAIL_FROM,
};

// ============================================================================
// LICENSE ACTIVATION & UPGRADE EMAILS
// ============================================================================

/**
 * Send license activation / upgrade / queued email
 */
export const sendLicenseActivatedEmail = async ({
  to,
  userName,
  productName,
  licenseKey,
  expiryDate,
  isUpgrade = false,
  scheduledStartDate = null,
  creditApplied = 0,
}) => {
  try {
    const transporter = createTransporter();

    let htmlContent;
    let subject;

    if (isUpgrade && scheduledStartDate) {
      // QUEUED LICENSE (Customer already has active license)
      htmlContent = getUpgradeTemplate({
        userName,
        productName,
        licenseKey,
        expiryDate,
        scheduledStartDate,
        creditApplied,
        isQueued: true,
      });
      subject = `📋 Your ${productName} License is Queued`;
    } else if (isUpgrade) {
      // UPGRADE (Immediate activation with upgrade benefits)
      htmlContent = getUpgradeTemplate({
        userName,
        productName,
        licenseKey,
        expiryDate,
        creditApplied,
        isQueued: false,
      });
      subject = `🎉 Your ${productName} License Has Been Upgraded!`;
    } else {
      // NORMAL ACTIVATION (First-time customer)
      htmlContent = getActivationTemplate({
        userName,
        productName,
        licenseKey,
        expiryDate,
      });
      subject = `✅ Your ${productName} License Is Activated`;
    }

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject,
      html: htmlContent,
    });

    logger.info(`✅ License activation email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send license activation email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// LICENSE EXPIRY REMINDER EMAILS
// ============================================================================

/**
 * Send license expiry reminder (for non-auto-renewal licenses)
 */
export const sendLicenseExpiryReminder = async ({
  to,
  userName,
  productName,
  licenseKey,
  expiryDate,
  daysRemaining,
}) => {
  try {
    const transporter = createTransporter();

    const urgencyText =
      daysRemaining === 1 ? 'CRITICAL' :
      daysRemaining <= 3 ? 'URGENT' :
      daysRemaining <= 7 ? 'WARNING' :
      'REMINDER';

    // Better subject line for 1 day
    const expiryText = 
      daysRemaining === 1 ? 'Expires Tomorrow' :
      `Expires in ${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'}`;

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `⚠️ ${urgencyText}: Your ${productName} License ${expiryText}`,
      html: getExpiryReminderTemplate({
        userName,
        productName,
        licenseKey,
        expiryDate,
        daysRemaining,
      }),
    });

    logger.info(`✅ Expiry reminder email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send expiry reminder email: ${error.message}`);
    throw error;
  }
};

/**
 * Send license expiry reminder to company admin
 */
export const sendLicenseExpiryReminderAdmin = async ({
  to,
  adminName,
  customerName,
  customerEmail,
  productName,
  licenseKey,
  expiryDate,
  daysRemaining,
}) => {
  try {
    const transporter = createTransporter();

    const urgencyText =
      daysRemaining === 1 ? 'CRITICAL' :
      daysRemaining <= 3 ? 'URGENT' : 'WARNING';

    const expiryText =
      daysRemaining === 1 ? 'Expires Tomorrow' :
      `Expires in ${daysRemaining} Days`;

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `${urgencyText}: Customer License ${expiryText} — ${productName}`,
      html: getExpiryReminderAdminTemplate({
        adminName,
        customerName,
        customerEmail,
        productName,
        licenseKey,
        expiryDate,
        daysRemaining,
      }),
    });

    logger.info(`✅ Admin expiry reminder sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send admin expiry reminder: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// LICENSE EXPIRED EMAIL
// ============================================================================

/**
 * Send license expired notification
 */
export const sendLicenseExpiredEmail = async ({
  to,
  userName,
  productName,
  licenseKey,
  expiredDate,
}) => {
  try {
    const transporter = createTransporter();

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🔴 License Expired - ${productName}`,
      html: getLicenseExpiredTemplate({
        userName,
        productName,
        licenseKey,
        expiredDate,
      }),
    });

    logger.info(`✅ License expired email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send license expired email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// LICENSE ALLOCATION EMAILS
// ============================================================================

/**
 * Send allocation received email to recipient
 */
export const sendAllocationReceivedEmail = async ({
  to,
  userName,
  productName,
  licenseKey,
  expiryDate,
  allocatedBy,
  allocatorRole,
  units,
  recipientRole,
}) => {
  try {
    const transporter = createTransporter();

    const htmlContent = getAllocationReceivedTemplate({
      userName,
      productName,
      licenseKey,
      expiryDate,
      allocatedBy,
      allocatorRole,
      units,
      recipientRole,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🎉 License Allocated Successfully - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Allocation received email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send allocation received email: ${error.message}`);
    throw error;
  }
};

/**
 * Send allocation confirmation email to allocator
 */
export const sendAllocationConfirmedEmail = async ({
  to,
  userName,
  productName,
  recipientName,
  recipientRole,
  units,
  remainingUnits,
  expiryDate,
}) => {
  try {
    const transporter = createTransporter();

    const htmlContent = getAllocationConfirmedTemplate({
      userName,
      productName,
      recipientName,
      recipientRole,
      units,
      remainingUnits,
      expiryDate,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `✅ License Allocation Confirmed - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Allocation confirmation email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send allocation confirmation email: ${error.message}`);
    throw error;
  }
};

/**
 * Send both allocation emails (2-way automation)
 */
export const sendAllocationEmails = async ({
  allocatorEmail,
  allocatorName,
  allocatorRole,
  
  recipientEmail,
  recipientName,
  recipientRole,
  
  productName,
  licenseKey,
  expiryDate,
  units,
  remainingUnits,
}) => {
  try {
    logger.info('\n📧 SENDING 2-WAY ALLOCATION EMAILS...');
    
    // Email 1: To Recipient
    logger.info(`📨 Sending "Allocated Successfully" email to: ${recipientEmail}`);
    await sendAllocationReceivedEmail({
      to: recipientEmail,
      userName: recipientName,
      productName,
      licenseKey,
      expiryDate,
      allocatedBy: allocatorName,
      allocatorRole,
      units,
      recipientRole,
    });
    logger.info('✅ Recipient email sent');

    // Email 2: To Allocator
    logger.info(`📨 Sending "Allocation Confirmed" email to: ${allocatorEmail}`);
    await sendAllocationConfirmedEmail({
      to: allocatorEmail,
      userName: allocatorName,
      productName,
      recipientName,
      recipientRole,
      units,
      remainingUnits,
      expiryDate,
    });
    logger.info('✅ Allocator confirmation sent');

    logger.info('✅ Both allocation emails sent successfully\n');
    
    return { success: true };
  } catch (error) {
    logger.error('❌ Error sending allocation emails:', error.message);
    return { success: false, error: error.message };
  }
};

// ============================================================================
// RENEWAL EMAILS
// ============================================================================

/**
 * Send manual renewal success email
 */
export const sendManualRenewalSuccessEmail = async ({
  to,
  userName,
  productName,
  licenseType,
  licenseKey,
  oldExpiryDate,
  newExpiryDate,
  amountPaid,
  billingCycle,
  transactionId,
  invoiceUrl,
}) => {
  try {
    const transporter = createTransporter();

    const htmlContent = getManualRenewalSuccessTemplate({
      userName,
      productName,
      licenseType,
      licenseKey,
      oldExpiryDate,
      newExpiryDate,
      amountPaid,
      billingCycle,
      transactionId,
      invoiceUrl,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🎉 License Renewed Successfully - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Manual renewal success email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send manual renewal success email: ${error.message}`);
    throw error;
  }
};

/**
 * Send auto-renewal reminder (3 days before expiry)
 */
export const sendAutoRenewalReminderEmail = async ({
  to,
  userName,
  productName,
  licenseType,
  licenseKey,
  expiryDate,
  renewalDate,
  estimatedAmount,
  billingCycle,
  paymentMethod,
}) => {
  try {
    const transporter = createTransporter();

    const htmlContent = getAutoRenewalReminderTemplate({
      userName,
      productName,
      licenseType,
      licenseKey,
      expiryDate,
      renewalDate,
      estimatedAmount,
      billingCycle,
      paymentMethod,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🔔 Auto-Renewal Scheduled in 3 Days - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Auto-renewal reminder email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send auto-renewal reminder: ${error.message}`);
    throw error;
  }
};

/**
 * Send auto-renewal success email
 */
export const sendAutoRenewalSuccessEmail = async ({
  to,
  userName,
  productName,
  licenseType,
  licenseKey,
  oldExpiryDate,
  newExpiryDate,
  amountCharged,
  billingCycle,
  transactionId,
  paymentMethod,
  invoiceUrl,
}) => {
  try {
    const transporter = createTransporter();

    const htmlContent = getAutoRenewalSuccessTemplate({
      userName,
      productName,
      licenseType,
      licenseKey,
      oldExpiryDate,
      newExpiryDate,
      amountCharged,
      billingCycle,
      transactionId,
      paymentMethod,
      invoiceUrl,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `✅ Auto-Renewal Successful - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Auto-renewal success email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send auto-renewal success email: ${error.message}`);
    throw error;
  }
};

/**
 * Send auto-renewal failed email
 */
export const sendAutoRenewalFailedEmail = async ({
  to,
  userName,
  productName,
  licenseType,
  licenseKey,
  expiryDate,
  failureReason,
  amountDue,
  billingCycle,
  paymentMethod,
  retryDate = null,
}) => {
  try {
    const transporter = createTransporter();

    const htmlContent = getAutoRenewalFailedTemplate({
      userName,
      productName,
      licenseType,
      licenseKey,
      expiryDate,
      failureReason,
      amountDue,
      billingCycle,
      paymentMethod,
      retryDate,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `⚠️ Action Required: Auto-Renewal Failed - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Auto-renewal failed email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send auto-renewal failed email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// AUTHENTICATION EMAILS
// ============================================================================

/**
 * Send password reset email
 */
export const sendPasswordResetEmail = async ({
  to,
  userName,
  resetLink,
}) => {
  try {
    logger.info('📧 Attempting to send password reset email to:', to);
    logger.info('🔗 Reset link:', resetLink);
    
    const transporter = createTransporter();

    const htmlContent = getPasswordResetTemplate({
      userName,
      resetLink,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: '🔐 Reset Your LMS Account Password',
      html: htmlContent,
    });

    logger.info(`✅ Password reset email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send password reset email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// ACCOUNT DEACTIVATION / REACTIVATION EMAILS (Distributor / CP)
// ============================================================================

export const sendAccountDeactivationEmail = async ({
  to,
  userName,
  role,
  deactivatedBy,
  deactivatedAt = new Date(),
  licensesRevoked = 0,
}) => {
  try {
    const transporter = createTransporter();
    const htmlContent = getUserDeactivationTemplate({
      userName, role, deactivatedBy, deactivatedAt, licensesRevoked,
    });
    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🔴 Your ${role === 'channel_partner' ? 'Channel Partner' : 'Distributor'} Account Has Been Deactivated`,
      html: htmlContent,
    });
    logger.info(`✅ Account deactivation email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send account deactivation email: ${error.message}`);
    // Don't throw — email failure should not break the deactivation transaction
  }
};

export const sendAccountReactivationEmail = async ({
  to,
  userName,
  role,
  reactivatedBy,
  reactivatedAt = new Date(),
}) => {
  try {
    const transporter = createTransporter();
    const htmlContent = getUserReactivationTemplate({
      userName, role, reactivatedBy, reactivatedAt,
    });
    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🟢 Your ${role === 'channel_partner' ? 'Channel Partner' : 'Distributor'} Account Has Been Reactivated`,
      html: htmlContent,
    });
    logger.info(`✅ Account reactivation email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send account reactivation email: ${error.message}`);
  }
};

export const sendCompanyUserDeactivationNotificationEmail = async ({
  to,
  companyUserName,
  targetUserName,
  targetUserEmail,
  role,
  deactivatedAt = new Date(),
  licensesRevoked = 0,
  customersReassigned = 0,
  unitsReclaimed = 0,
}) => {
  try {
    const transporter = createTransporter();
    const htmlContent = getCompanyUserDeactivationNotificationTemplate({
      companyUserName, targetUserName, targetUserEmail, role,
      deactivatedAt, licensesRevoked, customersReassigned, unitsReclaimed,
    });
    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🔴 ${role === 'channel_partner' ? 'Channel Partner' : 'Distributor'} Deactivated — ${targetUserName}`,
      html: htmlContent,
    });
    logger.info(`✅ Company deactivation notification email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send company deactivation notification email: ${error.message}`);
  }
};

export const sendCompanyUserReactivationNotificationEmail = async ({
  to,
  companyUserName,
  targetUserName,
  targetUserEmail,
  role,
  reactivatedAt = new Date(),
}) => {
  try {
    const transporter = createTransporter();
    const htmlContent = getCompanyUserReactivationNotificationTemplate({
      companyUserName, targetUserName, targetUserEmail, role, reactivatedAt,
    });
    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🟢 ${role === 'channel_partner' ? 'Channel Partner' : 'Distributor'} Reactivated — ${targetUserName}`,
      html: htmlContent,
    });
    logger.info(`✅ Company reactivation notification email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send company reactivation notification email: ${error.message}`);
  }
};

// ============================================================================
// LICENSE SUSPENSION / REACTIVATION COMPANY + ALLOCATOR NOTIFICATIONS
// ============================================================================

export const sendCompanyLicenseSuspensionNotificationEmail = async ({
  to,
  companyUserName,
  customerName,
  customerEmail,
  productName,
  licenseKey,
  reason,
  suspendedBy,
  suspendedAt = new Date(),
  allocatorName = null,
  allocatorRole = null,
}) => {
  try {
    const transporter = createTransporter();
    const htmlContent = getCompanyLicenseSuspensionNotificationTemplate({
      companyUserName, customerName, customerEmail, productName,
      licenseKey, reason, suspendedBy, suspendedAt, allocatorName, allocatorRole,
    });
    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `⚠️ Customer License Suspended — ${customerName} (${productName})`,
      html: htmlContent,
    });
    logger.info(`✅ Company suspension notification email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send company suspension notification: ${error.message}`);
  }
};

export const sendAllocatorLicenseSuspensionNotificationEmail = async ({
  to,
  allocatorName,
  allocatorRole,
  customerName,
  customerEmail,
  productName,
  licenseKey,
  reason,
  suspendedBy,
  suspendedAt = new Date(),
}) => {
  try {
    const transporter = createTransporter();
    const htmlContent = getAllocatorLicenseSuspensionNotificationTemplate({
      allocatorName, allocatorRole, customerName, customerEmail,
      productName, licenseKey, reason, suspendedBy, suspendedAt,
    });
    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `⚠️ Your Customer's License Has Been Suspended — ${productName}`,
      html: htmlContent,
    });
    logger.info(`✅ Allocator suspension notification email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send allocator suspension notification: ${error.message}`);
  }
};

export const sendCompanyLicenseReactivationNotificationEmail = async ({
  to,
  companyUserName,
  customerName,
  customerEmail,
  productName,
  licenseKey,
  reactivatedBy,
  reactivatedAt = new Date(),
  newExpiryDate,
  allocatorName = null,
  allocatorRole = null,
}) => {
  try {
    const transporter = createTransporter();
    const htmlContent = getCompanyLicenseReactivationNotificationTemplate({
      companyUserName, customerName, customerEmail, productName,
      licenseKey, reactivatedBy, reactivatedAt, newExpiryDate, allocatorName, allocatorRole,
    });
    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `✅ Customer License Reactivated — ${customerName} (${productName})`,
      html: htmlContent,
    });
    logger.info(`✅ Company reactivation notification email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send company reactivation notification: ${error.message}`);
  }
};

export const sendAllocatorLicenseReactivationNotificationEmail = async ({
  to,
  allocatorName,
  allocatorRole,
  customerName,
  customerEmail,
  productName,
  licenseKey,
  reactivatedBy,
  reactivatedAt = new Date(),
  newExpiryDate,
}) => {
  try {
    const transporter = createTransporter();
    const htmlContent = getAllocatorLicenseReactivationNotificationTemplate({
      allocatorName, allocatorRole, customerName, customerEmail,
      productName, licenseKey, reactivatedBy, reactivatedAt, newExpiryDate,
    });
    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `✅ Your Customer's License Has Been Reactivated — ${productName}`,
      html: htmlContent,
    });
    logger.info(`✅ Allocator reactivation notification email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send allocator reactivation notification: ${error.message}`);
  }
};

// Send license Suspension email
export const sendSuspensionEmail = async ({ 
  to, 
  userName, 
  productName,
  licenseKey,
  reason, 
  suspendedBy,
  suspendedAt = new Date(),
}) => {
  try {
    logger.info('📧 Attempting to send suspension email to:', to);
    
    const transporter = createTransporter();

    const htmlContent = getSuspensionTemplate({
      userName,
      productName,
      licenseKey,
      reason,
      suspendedBy,
      suspendedAt,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `⚠️ License Suspended - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Suspension email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send suspension email: ${error.message}`);
    throw error;
  }
};

 //Send license reactivation email
export const sendReactivationEmail = async ({ 
  to, 
  userName, 
  productName,
  licenseKey,
  reactivatedBy,
  reactivatedAt = new Date(),
  expiryDate,
}) => {
  try {
    logger.info('📧 Attempting to send reactivation email to:', to);
    
    const transporter = createTransporter();

    const htmlContent = getReactivationTemplate({
      userName,
      productName,
      licenseKey,
      reactivatedBy,
      reactivatedAt,
      expiryDate,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `✅ License Reactivated - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Reactivation email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send reactivation email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// PARTNER PROGRAM EMAILS
// ============================================================================

/**
 * Send partner credentials email
 * Use this when a new distributor or channel partner account is created
 */
const ROLE_LABELS = {
  company: "Organization owner",
  staff: "Staff member",
  distributor: "Distributor",
  channel_partner: "Channel Partner",
  customer: "Customer",
  admin: "Platform administrator",
};

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * Invitation with a one-time password for accounts created by someone else
 * (organization owners, staff). The password must be changed at first login.
 */
export const sendAccountCredentialsEmail = async ({ email, name, role, password, loginUrl, organizationName }) => {
  const roleLabel = ROLE_LABELS[role] || "User";
  const org = organizationName ? ` for <strong>${escapeHtml(organizationName)}</strong>` : "";
  const html = `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;line-height:1.6;color:#1F2937;background:#F3F4F6;padding:24px">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:28px">
    <h2 style="margin-top:0;color:#0066CC">Your Licentic account is ready</h2>
    <p>Hello ${escapeHtml(name)},</p>
    <p>An account has been created for you${org} with the role <strong>${roleLabel}</strong>.</p>
    <table style="background:#F9FAFB;border-radius:8px;padding:12px;width:100%">
      <tr><td style="color:#6B7280">Email</td><td><strong>${escapeHtml(email)}</strong></td></tr>
      <tr><td style="color:#6B7280">Temporary password</td><td><code style="font-size:15px">${escapeHtml(password)}</code></td></tr>
    </table>
    <p style="margin:24px 0"><a href="${escapeHtml(loginUrl)}" style="background:#0066CC;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Sign in</a></p>
    <p>You'll be asked to choose your own password when you first sign in. We recommend turning on two-factor authentication from the Security page.</p>
    <p style="color:#6B7280;font-size:13px">If you weren't expecting this, ignore this email or contact your organization's administrator.</p>
  </div></body></html>`;

  const transporter = createTransporter();
  await transporter.sendMail({ from: DEFAULT_SENDER, to: email, subject: "Your Licentic account and temporary password", html });
  logger.info(`Account credentials email sent to ${email}`);
};

export const sendPartnerCredentialsEmail = async ({
  email,
  name,
  role,
  password,
  loginUrl,
}) => {
  try {
    logger.info('📧 Attempting to send partner credentials email to:', email);
    
    const transporter = createTransporter();
    
    const roleDisplay = role === "channel_partner" ? "Channel Partner" : "Distributor";

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
          }
          .container {
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
            background-color: #f9f9f9;
          }
          .header {
            background-color: #4CAF50;
            color: white;
            padding: 20px;
            text-align: center;
            border-radius: 5px 5px 0 0;
          }
          .content {
            background-color: white;
            padding: 30px;
            border-radius: 0 0 5px 5px;
          }
          .credentials-box {
            background-color: #f5f5f5;
            border-left: 4px solid #4CAF50;
            padding: 15px;
            margin: 20px 0;
          }
          .credentials-box p {
            margin: 10px 0;
          }
          .credentials-box strong {
            color: #4CAF50;
          }
          .button {
            display: inline-block;
            padding: 12px 30px;
            background-color: #4CAF50;
            color: white;
            text-decoration: none;
            border-radius: 5px;
            margin: 20px 0;
          }
          .warning {
            background-color: #fff3cd;
            border-left: 4px solid #ffc107;
            padding: 15px;
            margin: 20px 0;
          }
          .footer {
            text-align: center;
            padding: 20px;
            color: #666;
            font-size: 12px;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎉 Welcome to Our Partner Program!</h1>
          </div>
          <div class="content">
            <h2>Hello ${name},</h2>
            
            <p>
              Congratulations! Your application to join as a <strong>${roleDisplay}</strong> 
              has been approved. We're excited to have you on board!
            </p>

            <p>
              Your account has been created and you can now access the partner portal. 
              Below are your login credentials:
            </p>

            <div class="credentials-box">
              <p><strong>Login URL:</strong> ${loginUrl}</p>
              <p><strong>Email:</strong> ${email}</p>
              <p><strong>Password:</strong> ${password}</p>
              <p><strong>Role:</strong> ${roleDisplay}</p>
            </div>

            <div class="warning">
              <p><strong>⚠️ Important Security Notice:</strong></p>
              <p>
                This is a default password. You can continue using this password to access your account. 
                However, for enhanced security, we recommend changing it to a password of your choice 
                from your account settings.
              </p>
              <p>
                You can change your password anytime from your account settings.
              </p>
            </div>

            <center>
              <a href="${loginUrl}" class="button">Login to Partner Portal</a>
            </center>

            <h3>Next Steps:</h3>
            <ol>
              <li>Click the login button above or visit ${loginUrl}</li>
              <li>Enter your email and password</li>
              <li>Complete your profile information</li>
              <li>Start exploring the partner portal</li>
            </ol>

            <p>
              If you have any questions or need assistance, please don't hesitate 
              to contact our partner support team.
            </p>

            <p>
              Best regards,<br>
              <strong>The Partner Program Team</strong>
            </p>
          </div>
          <div class="footer">
            <p>
              This email contains sensitive information. Please keep your credentials secure.
            </p>
            <p>
              If you did not apply for a partner account, please contact us immediately.
            </p>
          </div>
        </div>
      </body>
      </html>
    `;

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to: email,
      subject: `🎉 Welcome to Our Partner Program - Your Account Credentials`,
      html: htmlContent,
    });

    logger.info(`✅ Partner credentials email sent to ${email}`);
    return { success: true };
  } catch (error) {
    logger.error(`❌ Failed to send partner credentials email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// USER LIMIT UPGRADE EMAIL
// ============================================================================

/**
 * Send user limit upgrade success email
 */
export const sendUserLimitUpgradeEmail = async ({
  to,
  userName,
  productName,
  licenseKey,
  oldUserLimit,
  newUserLimit,
  additionalUsers,
  expiryDate,
  amountPaid,
  transactionId,
  invoiceUrl,
}) => {
  try {
    const transporter = createTransporter();

    const htmlContent = getUserUpgradeTemplate({
      userName,
      productName,
      licenseKey,
      oldUserLimit,
      newUserLimit,
      additionalUsers,
      expiryDate,
      amountPaid,
      transactionId,
      invoiceUrl,
    });

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `✅ User Limit Upgraded Successfully - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ User limit upgrade email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send user limit upgrade email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// DAILY SUMMARY EMAIL
// ============================================================================

/**
 * Send daily summary email to admins
 * @param {Object} metrics - Daily summary metrics
 * @param {Date} date - Date of the summary
 * @returns {Promise<Object>} Result object with success status and recipients
 */
export const sendDailySummaryEmail = async (metrics, date) => {
  try {
    logger.info('📊 Preparing to send daily summary email...');

    // Validate metrics object
    if (!metrics || typeof metrics !== 'object') {
      throw new Error('Invalid metrics object provided');
    }

    // Validate date
    if (!(date instanceof Date) || isNaN(date)) {
      throw new Error('Invalid date provided');
    }

    const transporter = createTransporter();

    // Get admin emails from environment
    const adminEmails = process.env.ADMIN_EMAILS
      ? process.env.ADMIN_EMAILS.split(',').map(email => email.trim()).filter(email => email)
      : [];

    if (adminEmails.length === 0) {
      const error = new Error('No admin emails configured in ADMIN_EMAILS environment variable');
      logger.error('⚠️', error.message);
      throw error;
    }

    logger.info(`📧 Sending daily summary to ${adminEmails.length} admin(s): ${adminEmails.join(', ')}`);

    const htmlContent = getDailySummaryTemplate(metrics, date);

    // ADDED: Validate HTML content
    if (!htmlContent || htmlContent.trim().length === 0) {
      throw new Error('Generated email template is empty');
    }

    logger.info(`📧 Sending daily summary to ${adminEmails.length} admin(s): ${adminEmails.join(', ')}`);

    for (const adminEmail of adminEmails) {
      await transporter.sendMail({
        to: adminEmail,
        subject: `📊 Daily License Summary - ${date.toDateString()}`,
        html: htmlContent,
      });
      logger.info(`✅ Daily summary sent to ${adminEmail}`);
    }

    logger.info(`✅ Daily summary email sent successfully`);
    logger.info(`📧 Recipients: ${adminEmails.join(', ')}`);

    return {
      success: true,
      recipients: adminEmails,
      sentAt: new Date(),
    };
  } catch (error) {
    logger.error(`❌ Failed to send daily summary email: ${error.message}`);
    logger.error('Stack trace:', error.stack);
    
    // CHANGED: Re-throw error for proper handling in cron job
    throw error;
  }
};

// ============================================================================
// SUSPENSION REQUEST EMAIL (Distributor/CP → Company)
// ============================================================================

export const sendSuspensionRequestEmail = async ({
  to,
  companyUserName,
  requesterName,
  requesterRole,
  reason,
  licenseOwner,
  licenseOwnerEmail,
  product,
  licenseType,
  licenseId,
}) => {
  try {
    const transporter = createTransporter();

    const { getSuspensionRequestTemplate } = await import('./templates/suspensionRequest.template.js');

    const htmlContent = getSuspensionRequestTemplate({
      companyUserName,
      requesterName,
      requesterRole,
      reason,
      licenseOwner,
      licenseOwnerEmail,
      product,
      licenseType,
      licenseId,
    });

    const roleLabel = requesterRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🔴 Suspension Request from ${roleLabel} - ${product}`,
      html: htmlContent,
    });

    logger.info(`✅ Suspension request email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send suspension request email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// REACTIVATION REQUEST EMAIL (Distributor/CP → Company)
// ============================================================================

export const sendReactivationRequestEmail = async ({
  to,
  companyUserName,
  requesterName,
  requesterRole,
  licenseOwner,
  licenseOwnerEmail,
  product,
  licenseType,
  suspensionReason,
  licenseId,
}) => {
  try {
    const transporter = createTransporter();

    const { getReactivationRequestTemplate } = await import('./templates/suspensionRequest.template.js');

    const htmlContent = getReactivationRequestTemplate({
      companyUserName,
      requesterName,
      requesterRole,
      licenseOwner,
      licenseOwnerEmail,
      product,
      licenseType,
      suspensionReason,
      licenseId,
    });

    const roleLabel = requesterRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🟢 Reactivation Request from ${roleLabel} - ${product}`,
      html: htmlContent,
    });

    logger.info(`✅ Reactivation request email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send reactivation request email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// COMPANY NOTIFICATION EMAIL (Partner → Customer Allocation)
// ============================================================================

/**
 * Send notification to company when distributor/CP allocates to customer
 */
export const sendCompanyAllocationNotificationEmail = async ({
  to,
  companyUserName,
  allocatorName,
  allocatorRole,
  customerName,
  customerEmail,
  productName,
  licenseKey,
  billingPeriod,
  expiryDate,
  units,
  recipientRole = 'company',
}) => {
  try {
    const transporter = createTransporter();

    const { getCompanyAllocationNotificationTemplate } = await import('./templates/companyAllocationNotification.template.js');

    const htmlContent = getCompanyAllocationNotificationTemplate({
      companyUserName,
      allocatorName,
      allocatorRole,
      customerName,
      customerEmail,
      productName,
      licenseKey,
      billingPeriod,
      expiryDate,
      units,
      recipientRole,
    });

    const roleLabel = allocatorRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `🔔 ${roleLabel} Allocated License to Customer - ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Company allocation notification email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send company allocation notification email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// REQUEST APPROVED EMAIL (Company → CP/Distributor who raised the request)
// ============================================================================

export const sendRequestApprovedEmail = async ({
  to,
  userName,
  requesterRole,
  requestType,
  productName,
  licenseKey,
  customerName,
  customerEmail,
  reason,
  approvedBy,
  approvedAt = new Date(),
  newExpiryDate = null,
}) => {
  try {
    const transporter = createTransporter();

    const htmlContent = getRequestApprovedTemplate({
      userName,
      requesterRole,
      requestType,
      productName,
      licenseKey,
      customerName,
      customerEmail,
      reason,
      approvedBy,
      approvedAt,
      newExpiryDate,
    });

    const requestTypeLabel = requestType === 'suspension' ? 'Suspension' : 'Reactivation';

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `✅ ${requestTypeLabel} Request Approved — ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Request approved email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send request approved email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// REQUEST REJECTED EMAIL (Company → CP/Distributor who raised the request)
// ============================================================================

export const sendRequestRejectedEmail = async ({
  to,
  userName,
  requesterRole,
  requestType,
  productName,
  licenseKey,
  customerName,
  customerEmail,
  rejectionReason,
  rejectedBy,
  rejectedAt = new Date(),
}) => {
  try {
    const transporter = createTransporter();

    const htmlContent = getRequestRejectedTemplate({
      userName,
      requesterRole,
      requestType,
      productName,
      licenseKey,
      customerName,
      customerEmail,
      rejectionReason,
      rejectedBy,
      rejectedAt,
    });

    const requestTypeLabel = requestType === 'suspension' ? 'Suspension' : 'Reactivation';

    await transporter.sendMail({
      from: DEFAULT_SENDER,
      to,
      subject: `❌ ${requestTypeLabel} Request Rejected — ${productName}`,
      html: htmlContent,
    });

    logger.info(`✅ Request rejected email sent to ${to}`);
  } catch (error) {
    logger.error(`❌ Failed to send request rejected email: ${error.message}`);
    throw error;
  }
};

// ============================================================================
// EXPORTS
// ============================================================================

export default {
  // License Activation & Upgrade
  sendLicenseActivatedEmail,
  
  // License Expiry
  sendLicenseExpiryReminder,
  sendLicenseExpiryReminderAdmin,
  sendLicenseExpiredEmail,
  
  // License Allocation
  sendAllocationReceivedEmail,
  sendAllocationConfirmedEmail,
  sendAllocationEmails,
  
  // Renewals
  sendManualRenewalSuccessEmail,
  sendAutoRenewalReminderEmail,
  sendAutoRenewalSuccessEmail,
  sendAutoRenewalFailedEmail,
  
  // Authentication
  sendPasswordResetEmail,

  //Suspensions
  sendSuspensionEmail,
  sendReactivationEmail,

  sendPartnerCredentialsEmail,

  // User Limit Upgrade
  sendUserLimitUpgradeEmail,

  // Daily summary
  sendDailySummaryEmail,

  // Company Notifications
  sendCompanyAllocationNotificationEmail,

  // Suspension / Reactivation Requests
  sendSuspensionRequestEmail,
  sendReactivationRequestEmail,

  // Request Approval / Rejection Notifications (Company → CP/Distributor)
  sendRequestApprovedEmail,
  sendRequestRejectedEmail,

  // Account Deactivation / Reactivation (Distributor/CP)
  sendAccountDeactivationEmail,
  sendAccountReactivationEmail,

  // Company Notifications for Deactivation / Reactivation
  sendCompanyUserDeactivationNotificationEmail,
  sendCompanyUserReactivationNotificationEmail,

  // License Suspension / Reactivation — Company + Allocator Notifications
  sendCompanyLicenseSuspensionNotificationEmail,
  sendAllocatorLicenseSuspensionNotificationEmail,
  sendCompanyLicenseReactivationNotificationEmail,
  sendAllocatorLicenseReactivationNotificationEmail,
};