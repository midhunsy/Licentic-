/**
 * User Deactivation Email Template (Company → Distributor/CP)
 */
export const getUserDeactivationTemplate = ({
  userName,
  role,
  deactivatedBy,
  deactivatedAt = new Date(),
  licensesRevoked = 0,
  contactEmail = process.env.SUPPORT_EMAIL || 'support@averlon.com',
}) => {
  const roleLabel = role === 'channel_partner' ? 'Channel Partner' : 'Distributor';
  const formattedDate = new Date(deactivatedAt).toLocaleString('en-IN', {
    dateStyle: 'long', timeStyle: 'short',
  });

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Account Deactivated</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
            <td align="center" style="padding: 40px 0;">
                <table role="presentation" style="width: 600px; border-collapse: collapse; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.1); border-radius: 8px; overflow: hidden;">

                    <!-- Header -->
                    <tr>
                        <td style="background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); padding: 40px; text-align: center;">
                            <div style="background-color: rgba(255,255,255,0.2); width: 80px; height: 80px; border-radius: 50%; margin: 0 auto 20px; display: flex; align-items: center; justify-content: center;">
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="12" cy="12" r="10" stroke="white" stroke-width="2"/>
                                    <path d="M15 9L9 15M9 9L15 15" stroke="white" stroke-width="2" stroke-linecap="round"/>
                                </svg>
                            </div>
                            <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 600;">
                                🔴 Account Deactivated
                            </h1>
                            <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 14px;">
                                Your ${roleLabel} account has been deactivated
                            </p>
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${userName}</strong>,
                            </p>

                            <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 20px; margin: 20px 0; border-radius: 4px;">
                                <p style="color: #991b1b; font-size: 15px; margin: 0; font-weight: 600;">
                                    ⚠️ Your ${roleLabel} account has been deactivated by the company.
                                </p>
                                <p style="color: #7f1d1d; font-size: 14px; margin: 10px 0 0; line-height: 1.5;">
                                    You will no longer be able to log in or access the partner portal.
                                </p>
                            </div>

                            <!-- Deactivation Details -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 24px 0;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">
                                    📋 Deactivation Details
                                </h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Account Role:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${roleLabel}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Deactivated By:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${deactivatedBy}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Deactivated At:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${formattedDate}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Licenses Revoked:</td>
                                        <td style="padding: 8px 0; color: #dc2626; font-size: 14px; font-weight: 600;">${licensesRevoked}</td>
                                    </tr>
                                </table>
                            </div>

                            <!-- What Happened -->
                            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 20px; margin: 24px 0; border-radius: 4px;">
                                <h4 style="color: #92400e; margin: 0 0 8px; font-size: 15px; font-weight: 600;">
                                    ℹ️ What happened to your licenses?
                                </h4>
                                <p style="color: #78350f; font-size: 14px; line-height: 1.6; margin: 0;">
                                    All licenses assigned to you have been revoked and your remaining units have been reclaimed. 
                                    Your downstream customers have been reassigned to the company for continued service.
                                </p>
                            </div>

                            <p style="color: #374151; font-size: 14px; line-height: 1.6; margin: 24px 0;">
                                If you believe this is a mistake or would like to appeal, please contact our support team at 
                                <a href="mailto:${contactEmail}" style="color: #dc2626;">${contactEmail}</a>.
                            </p>

                            <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 24px 0 0;">
                                Best regards,<br>
                                <strong style="color: #374151;">The Averlon License Management Team</strong>
                            </p>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="background-color: #f9fafb; padding: 24px; text-align: center; border-top: 1px solid #e5e7eb;">
                            <p style="color: #9ca3af; font-size: 12px; margin: 0 0 8px;">
                                This is an automated notification from Averlon License Management System
                            </p>
                            <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                                © ${new Date().getFullYear()} Averlon. All rights reserved.
                            </p>
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>
  `;
};

/**
 * User Reactivation Email Template (Company → Distributor/CP)
 */
export const getUserReactivationTemplate = ({
  userName,
  role,
  reactivatedBy,
  reactivatedAt = new Date(),
  contactEmail = process.env.SUPPORT_EMAIL || 'support@averlon.com',
  loginUrl = process.env.FRONTEND_URL || 'https://lisence-system-1.onrender.com',
}) => {
  const roleLabel = role === 'channel_partner' ? 'Channel Partner' : 'Distributor';
  const formattedDate = new Date(reactivatedAt).toLocaleString('en-IN', {
    dateStyle: 'long', timeStyle: 'short',
  });

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Account Reactivated</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
            <td align="center" style="padding: 40px 0;">
                <table role="presentation" style="width: 600px; border-collapse: collapse; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.1); border-radius: 8px; overflow: hidden;">

                    <!-- Header -->
                    <tr>
                        <td style="background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); padding: 40px; text-align: center;">
                            <div style="background-color: rgba(255,255,255,0.2); width: 80px; height: 80px; border-radius: 50%; margin: 0 auto 20px; display: flex; align-items: center; justify-content: center;">
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="12" cy="12" r="10" stroke="white" stroke-width="2"/>
                                    <path d="M8 12L11 15L16 9" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </div>
                            <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 600;">
                                🟢 Account Reactivated
                            </h1>
                            <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 14px;">
                                Your ${roleLabel} account is active again
                            </p>
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${userName}</strong>,
                            </p>

                            <div style="background-color: #f0fdf4; border-left: 4px solid #16a34a; padding: 20px; margin: 20px 0; border-radius: 4px;">
                                <p style="color: #166534; font-size: 15px; margin: 0; font-weight: 600;">
                                    ✅ Great news! Your ${roleLabel} account has been reactivated.
                                </p>
                                <p style="color: #166534; font-size: 14px; margin: 10px 0 0; line-height: 1.5;">
                                    You can now log in and access the partner portal again.
                                </p>
                            </div>

                            <!-- Reactivation Details -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 24px 0;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">
                                    📋 Reactivation Details
                                </h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Account Role:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${roleLabel}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Reactivated By:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${reactivatedBy}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Reactivated At:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${formattedDate}</td>
                                    </tr>
                                </table>
                            </div>

                            <!-- Next Steps -->
                            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 20px; margin: 24px 0; border-radius: 4px;">
                                <h4 style="color: #92400e; margin: 0 0 8px; font-size: 15px; font-weight: 600;">
                                    ℹ️ Starting fresh
                                </h4>
                                <p style="color: #78350f; font-size: 14px; line-height: 1.6; margin: 0;">
                                    Your account starts with 0 licenses. Please contact the company to have new licenses allocated to you before serving your customers.
                                </p>
                            </div>

                            <center>
                                <a href="${loginUrl}" style="display: inline-block; padding: 14px 36px; background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); color: white; text-decoration: none; border-radius: 6px; font-size: 15px; font-weight: 600; margin: 16px 0;">
                                    Login to Partner Portal
                                </a>
                            </center>

                            <p style="color: #374151; font-size: 14px; line-height: 1.6; margin: 24px 0;">
                                If you have any questions, contact us at 
                                <a href="mailto:${contactEmail}" style="color: #16a34a;">${contactEmail}</a>.
                            </p>

                            <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 24px 0 0;">
                                Best regards,<br>
                                <strong style="color: #374151;">The Averlon License Management Team</strong>
                            </p>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="background-color: #f9fafb; padding: 24px; text-align: center; border-top: 1px solid #e5e7eb;">
                            <p style="color: #9ca3af; font-size: 12px; margin: 0 0 8px;">
                                This is an automated notification from Averlon License Management System
                            </p>
                            <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                                © ${new Date().getFullYear()} Averlon. All rights reserved.
                            </p>
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>
  `;
};

/**
 * Company Notification — User Deactivated
 */
export const getCompanyUserDeactivationNotificationTemplate = ({
  companyUserName,
  targetUserName,
  targetUserEmail,
  role,
  deactivatedAt = new Date(),
  licensesRevoked = 0,
  customersReassigned = 0,
  unitsReclaimed = 0,
}) => {
  const roleLabel = role === 'channel_partner' ? 'Channel Partner' : 'Distributor';
  const formattedDate = new Date(deactivatedAt).toLocaleString('en-IN', {
    dateStyle: 'long', timeStyle: 'short',
  });

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>User Deactivated — Company Notification</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
            <td align="center" style="padding: 40px 0;">
                <table role="presentation" style="width: 600px; border-collapse: collapse; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.1); border-radius: 8px; overflow: hidden;">

                    <!-- Header -->
                    <tr>
                        <td style="background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); padding: 40px; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 600;">
                                🔴 ${roleLabel} Deactivated
                            </h1>
                            <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 14px;">
                                Summary of actions taken automatically
                            </p>
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${companyUserName}</strong>,
                            </p>
                            <p style="color: #374151; font-size: 15px; line-height: 1.6; margin: 0 0 24px;">
                                This is a confirmation that the following ${roleLabel} account has been successfully deactivated from Averlon.
                            </p>

                            <!-- User Details -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 0 0 24px;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">👤 Deactivated User</h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Name:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${targetUserName}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Email:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${targetUserEmail}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Role:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${roleLabel}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Deactivated At:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${formattedDate}</td>
                                    </tr>
                                </table>
                            </div>

                            <!-- Impact Summary -->
                            <div style="background-color: #fef2f2; border-radius: 8px; padding: 24px; margin: 0 0 24px; border: 1px solid #fecaca;">
                                <h3 style="color: #991b1b; margin: 0 0 16px; font-size: 16px; font-weight: 600;">📊 Impact Summary</h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 10px 0; color: #6b7280; font-size: 14px; width: 60%;">Licenses Revoked:</td>
                                        <td style="padding: 10px 0; color: #dc2626; font-size: 16px; font-weight: 700;">${licensesRevoked}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 10px 0; color: #6b7280; font-size: 14px;">Units Reclaimed to Company:</td>
                                        <td style="padding: 10px 0; color: #16a34a; font-size: 16px; font-weight: 700;">${unitsReclaimed}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 10px 0; color: #6b7280; font-size: 14px;">Downstream Customers Reassigned:</td>
                                        <td style="padding: 10px 0; color: #2563eb; font-size: 16px; font-weight: 700;">${customersReassigned}</td>
                                    </tr>
                                </table>
                            </div>

                            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 20px; border-radius: 4px;">
                                <p style="color: #78350f; font-size: 14px; line-height: 1.6; margin: 0;">
                                    Reassigned customers are now under Averlon account. You can reallocate them to another ${roleLabel} from the license management section at any time.
                                </p>
                            </div>

                            <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 32px 0 0;">
                                Best regards,<br>
                                <strong style="color: #374151;">The Averlon License Management Team</strong>
                            </p>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="background-color: #f9fafb; padding: 24px; text-align: center; border-top: 1px solid #e5e7eb;">
                            <p style="color: #9ca3af; font-size: 12px; margin: 0 0 8px;">
                                This is an automated notification from Averlon License Management System
                            </p>
                            <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                                © ${new Date().getFullYear()} Averlon. All rights reserved.
                            </p>
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>
  `;
};

/**
 * Company Notification — User Reactivated
 */
export const getCompanyUserReactivationNotificationTemplate = ({
  companyUserName,
  targetUserName,
  targetUserEmail,
  role,
  reactivatedAt = new Date(),
}) => {
  const roleLabel = role === 'channel_partner' ? 'Channel Partner' : 'Distributor';
  const formattedDate = new Date(reactivatedAt).toLocaleString('en-IN', {
    dateStyle: 'long', timeStyle: 'short',
  });

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>User Reactivated — Company Notification</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
            <td align="center" style="padding: 40px 0;">
                <table role="presentation" style="width: 600px; border-collapse: collapse; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0,0,0,0.1); border-radius: 8px; overflow: hidden;">

                    <!-- Header -->
                    <tr>
                        <td style="background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); padding: 40px; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 600;">
                                🟢 ${roleLabel} Reactivated
                            </h1>
                            <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 14px;">
                                Account is live again with 0 licenses
                            </p>
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${companyUserName}</strong>,
                            </p>
                            <p style="color: #374151; font-size: 15px; line-height: 1.6; margin: 0 0 24px;">
                                This is a confirmation that the following ${roleLabel} account has been successfully reactivated.
                            </p>

                            <!-- User Details -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 0 0 24px;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">👤 Reactivated User</h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Name:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${targetUserName}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Email:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${targetUserEmail}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Role:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${roleLabel}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Reactivated At:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${formattedDate}</td>
                                    </tr>
                                </table>
                            </div>

                            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 20px; border-radius: 4px;">
                                <p style="color: #78350f; font-size: 14px; line-height: 1.6; margin: 0;">
                                    This user's account starts with <strong>0 licenses</strong>. Remember to allocate new licenses from the license management section so they can resume serving their customers.
                                </p>
                            </div>

                            <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 32px 0 0;">
                                Best regards,<br>
                                <strong style="color: #374151;">The Averlon License Management Team</strong>
                            </p>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="background-color: #f9fafb; padding: 24px; text-align: center; border-top: 1px solid #e5e7eb;">
                            <p style="color: #9ca3af; font-size: 12px; margin: 0 0 8px;">
                                This is an automated notification from Averlon License Management System
                            </p>
                            <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                                © ${new Date().getFullYear()} Averlon. All rights reserved.
                            </p>
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>
  `;
};

export default {
  getUserDeactivationTemplate,
  getUserReactivationTemplate,
  getCompanyUserDeactivationNotificationTemplate,
  getCompanyUserReactivationNotificationTemplate,
};