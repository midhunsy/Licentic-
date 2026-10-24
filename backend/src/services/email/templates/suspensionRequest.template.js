// templates/suspensionRequest.template.js

/**
 * Suspension Request Email Template (Distributor/CP → Company)
 */
export const getSuspensionRequestTemplate = ({
  companyUserName,
  requesterName,
  requesterRole,
  reason,
  licenseOwner,
  licenseOwnerEmail,
  product,
  licenseType,
  licenseId,
  contactEmail = process.env.SUPPORT_EMAIL || 'support@averlon.com',
}) => {
  const roleLabel = requesterRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Suspension Request</title>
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
                                    <path d="M12 8V12" stroke="white" stroke-width="2" stroke-linecap="round"/>
                                    <circle cx="12" cy="16" r="1" fill="white"/>
                                </svg>
                            </div>
                            <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 600;">
                                🔴 Suspension Request
                            </h1>
                            <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 14px;">
                                Action required — please review and approve or reject
                            </p>
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td style="padding: 40px;">

                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${companyUserName}</strong>,
                            </p>

                            <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 20px; margin: 20px 0; border-radius: 4px;">
                                <p style="color: #991b1b; font-size: 15px; margin: 0; font-weight: 600;">
                                    ⚠️ A ${roleLabel} has requested suspension of a customer license.
                                </p>
                                <p style="color: #7f1d1d; font-size: 14px; margin: 10px 0 0; line-height: 1.5;">
                                    Please log in to the admin panel to approve or reject this request.
                                </p>
                            </div>

                            <!-- Request Details -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 24px 0;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">
                                    📋 Request Details
                                </h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Requested By:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${requesterName} (${roleLabel})</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License Owner:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${licenseOwner}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Owner Email:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${licenseOwnerEmail}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Product:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${product}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License Type:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${licenseType}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License ID:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-family: 'Courier New', monospace;">${licenseId}</td>
                                    </tr>
                                </table>
                            </div>

                            <!-- Reason -->
                            <div style="background-color: #fef2f2; border-radius: 8px; padding: 24px; margin: 24px 0; border: 1px solid #fecaca;">
                                <h3 style="color: #991b1b; margin: 0 0 12px; font-size: 16px; font-weight: 600;">
                                    🔴 Reason for Suspension Request
                                </h3>
                                <p style="color: #7f1d1d; font-size: 15px; line-height: 1.6; margin: 0;">
                                    ${reason}
                                </p>
                            </div>

                            <!-- Action Notice -->
                            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 20px; margin: 24px 0; border-radius: 4px;">
                                <h4 style="color: #92400e; margin: 0 0 8px; font-size: 15px; font-weight: 600;">
                                    ℹ️ No automatic action has been taken
                                </h4>
                                <p style="color: #78350f; font-size: 14px; line-height: 1.6; margin: 0;">
                                    The license is still active. You must approve this request from the admin panel for the suspension to take effect.
                                </p>
                            </div>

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
 * Reactivation Request Email Template (Distributor/CP → Company)
 */
export const getReactivationRequestTemplate = ({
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
  const roleLabel = requesterRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Reactivation Request</title>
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
                                🟢 Reactivation Request
                            </h1>
                            <p style="color: rgba(255,255,255,0.85); margin: 10px 0 0; font-size: 14px;">
                                Action required — please review and approve or reject
                            </p>
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td style="padding: 40px;">

                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${companyUserName}</strong>,
                            </p>

                            <div style="background-color: #f0fdf4; border-left: 4px solid #16a34a; padding: 20px; margin: 20px 0; border-radius: 4px;">
                                <p style="color: #166534; font-size: 15px; margin: 0; font-weight: 600;">
                                    ✅ A ${roleLabel} has requested reactivation of a suspended customer license.
                                </p>
                                <p style="color: #166534; font-size: 14px; margin: 10px 0 0; line-height: 1.5;">
                                    Please log in to the admin panel to approve or reject this request.
                                </p>
                            </div>

                            <!-- Request Details -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 24px 0;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">
                                    📋 Request Details
                                </h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Requested By:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${requesterName} (${roleLabel})</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License Owner:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${licenseOwner}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Owner Email:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${licenseOwnerEmail}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Product:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${product}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License Type:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${licenseType}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License ID:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-family: 'Courier New', monospace;">${licenseId}</td>
                                    </tr>
                                </table>
                            </div>

                            <!-- Original Suspension Reason -->
                            <div style="background-color: #fef2f2; border-radius: 8px; padding: 24px; margin: 24px 0; border: 1px solid #fecaca;">
                                <h3 style="color: #991b1b; margin: 0 0 12px; font-size: 16px; font-weight: 600;">
                                    🔴 Original Suspension Reason
                                </h3>
                                <p style="color: #7f1d1d; font-size: 15px; line-height: 1.6; margin: 0;">
                                    ${suspensionReason || 'No reason recorded'}
                                </p>
                            </div>

                            <!-- Action Notice -->
                            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 20px; margin: 24px 0; border-radius: 4px;">
                                <h4 style="color: #92400e; margin: 0 0 8px; font-size: 15px; font-weight: 600;">
                                    ℹ️ No automatic action has been taken
                                </h4>
                                <p style="color: #78350f; font-size: 14px; line-height: 1.6; margin: 0;">
                                    The license remains suspended. You must approve this request from the admin panel for reactivation to take effect.
                                </p>
                            </div>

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

export default {
  getSuspensionRequestTemplate,
  getReactivationRequestTemplate,
};