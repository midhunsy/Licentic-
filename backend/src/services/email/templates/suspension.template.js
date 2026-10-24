// templates/suspension.template.js

/**
 * License Suspension Email Template
 */
export const getSuspensionTemplate = ({
  userName,
  productName,
  licenseKey,
  reason,
  suspendedBy,
  suspendedAt,
  contactEmail = process.env.SUPPORT_EMAIL || 'support@averlon.com',
  contactPhone = process.env.SUPPORT_PHONE || '+1-800-SUPPORT',
}) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>License Suspended</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
            <td align="center" style="padding: 40px 0;">
                <table role="presentation" style="width: 600px; border-collapse: collapse; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); border-radius: 8px; overflow: hidden;">
                    
                    <!-- Header with Warning -->
                    <tr>
                        <td style="background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); padding: 40px; text-align: center;">
                            <div style="background-color: rgba(255, 255, 255, 0.2); width: 80px; height: 80px; border-radius: 50%; margin: 0 auto 20px; display: flex; align-items: center; justify-content: center;">
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="12" cy="12" r="10" stroke="white" stroke-width="2"/>
                                    <path d="M12 8V12" stroke="white" stroke-width="2" stroke-linecap="round"/>
                                    <circle cx="12" cy="16" r="1" fill="white"/>
                                </svg>
                            </div>
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 600;">
                                License Suspended
                            </h1>
                        </td>
                    </tr>

                    <!-- Main Content -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${userName}</strong>,
                            </p>

                            <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 20px; margin: 20px 0; border-radius: 4px;">
                                <p style="color: #991b1b; font-size: 15px; margin: 0 0 10px; font-weight: 600;">
                                    ⚠️ Your license has been suspended
                                </p>
                                <p style="color: #7f1d1d; font-size: 14px; margin: 0; line-height: 1.5;">
                                    As of <strong>${new Date(suspendedAt).toLocaleString('en-US', { 
                                        month: 'long', 
                                        day: 'numeric', 
                                        year: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit'
                                    })}</strong>, your access to the licensed services has been temporarily suspended.
                                </p>
                            </div>

                            <!-- License Details -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 24px 0;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">
                                    📋 License Details
                                </h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Product:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${productName}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License Key:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-family: 'Courier New', monospace; background-color: #fff; padding: 4px 8px; border-radius: 4px; display: inline-block;">${licenseKey}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Suspended By:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${suspendedBy}</td>
                                    </tr>
                                </table>
                            </div>

                            <!-- Suspension Reason -->
                            <div style="background-color: #fef2f2; border-radius: 8px; padding: 24px; margin: 24px 0; border: 1px solid #fecaca;">
                                <h3 style="color: #991b1b; margin: 0 0 12px; font-size: 16px; font-weight: 600;">
                                    🔴 Reason for Suspension
                                </h3>
                                <p style="color: #7f1d1d; font-size: 15px; line-height: 1.6; margin: 0;">
                                    ${reason}
                                </p>
                            </div>

                            <!-- Impact Notice -->
                            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 20px; margin: 24px 0; border-radius: 4px;">
                                <h4 style="color: #92400e; margin: 0 0 12px; font-size: 15px; font-weight: 600;">
                                    ℹ️ What This Means
                                </h4>
                                <ul style="color: #78350f; font-size: 14px; line-height: 1.6; margin: 0; padding-left: 20px;">
                                    <li style="margin-bottom: 8px;">You will no longer have access to ${productName} services</li>
                                    <li style="margin-bottom: 8px;">Any active sessions will be terminated</li>
                                    <li style="margin-bottom: 8px;">Data will be retained but temporarily inaccessible</li>
                                    <li>Child licenses (if any) are also suspended</li>
                                </ul>
                            </div>

                            <!-- Next Steps -->
                            <div style="background-color: #f0fdf4; border-radius: 8px; padding: 24px; margin: 24px 0; border: 1px solid #bbf7d0;">
                                <h3 style="color: #166534; margin: 0 0 12px; font-size: 16px; font-weight: 600;">
                                    ✅ Next Steps
                                </h3>
                                <p style="color: #166534; font-size: 14px; line-height: 1.6; margin: 0 0 12px;">
                                    To resolve this suspension and restore your access:
                                </p>
                                <ol style="color: #166534; font-size: 14px; line-height: 1.6; margin: 0; padding-left: 20px;">
                                    <li style="margin-bottom: 8px;">Review the suspension reason above</li>
                                    <li style="margin-bottom: 8px;">Contact your account administrator (${suspendedBy})</li>
                                    <li style="margin-bottom: 8px;">Resolve any outstanding issues</li>
                                    <li>Request license reactivation</li>
                                </ol>
                            </div>

                            <!-- Support Contact -->
                            <div style="text-align: center; margin: 32px 0; padding: 24px; background-color: #f9fafb; border-radius: 8px;">
                                <h4 style="color: #374151; margin: 0 0 16px; font-size: 16px; font-weight: 600;">
                                    Need Help?
                                </h4>
                                <p style="color: #6b7280; font-size: 14px; margin: 0 0 16px; line-height: 1.5;">
                                    If you believe this suspension was made in error or need assistance, please contact us:
                                </p>
                                <div style="margin: 16px 0;">
                                    <a href="mailto:${contactEmail}" style="display: inline-block; margin: 0 12px; color: #2563eb; text-decoration: none; font-size: 14px; font-weight: 500;">
                                        📧 ${contactEmail}
                                    </a>
                                    <span style="color: #d1d5db; margin: 0 4px;">|</span>
                                    <a href="tel:${contactPhone}" style="display: inline-block; margin: 0 12px; color: #2563eb; text-decoration: none; font-size: 14px; font-weight: 500;">
                                        📞 ${contactPhone}
                                    </a>
                                </div>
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
 * License Reactivation Email Template
 */
export const getReactivationTemplate = ({
  userName,
  productName,
  licenseKey,
  reactivatedBy,
  reactivatedAt,
  expiryDate,
}) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>License Reactivated</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
            <td align="center" style="padding: 40px 0;">
                <table role="presentation" style="width: 600px; border-collapse: collapse; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); border-radius: 8px; overflow: hidden;">
                    
                    <!-- Header with Success -->
                    <tr>
                        <td style="background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); padding: 40px; text-align: center;">
                            <div style="background-color: rgba(255, 255, 255, 0.2); width: 80px; height: 80px; border-radius: 50%; margin: 0 auto 20px; display: flex; align-items: center; justify-content: center;">
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="12" cy="12" r="10" stroke="white" stroke-width="2"/>
                                    <path d="M8 12L11 15L16 9" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </div>
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 600;">
                                🎉 License Reactivated!
                            </h1>
                        </td>
                    </tr>

                    <!-- Main Content -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${userName}</strong>,
                            </p>

                            <div style="background-color: #f0fdf4; border-left: 4px solid #16a34a; padding: 20px; margin: 20px 0; border-radius: 4px;">
                                <p style="color: #166534; font-size: 16px; margin: 0; font-weight: 600;">
                                    ✅ Great news! Your license has been successfully reactivated.
                                </p>
                                <p style="color: #166534; font-size: 14px; margin: 12px 0 0; line-height: 1.5;">
                                    You now have full access to all your licensed services and features.
                                </p>
                            </div>

                            <!-- License Details -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 24px 0;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">
                                    📋 License Details
                                </h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Product:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${productName}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License Key:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-family: 'Courier New', monospace; background-color: #fff; padding: 4px 8px; border-radius: 4px; display: inline-block;">${licenseKey}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Reactivated By:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${reactivatedBy}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Reactivated On:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${new Date(reactivatedAt).toLocaleString('en-US', { 
                                            month: 'long', 
                                            day: 'numeric', 
                                            year: 'numeric',
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        })}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Valid Until:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${new Date(expiryDate).toLocaleDateString('en-US', { 
                                            month: 'long', 
                                            day: 'numeric', 
                                            year: 'numeric'
                                        })}</td>
                                    </tr>
                                </table>
                            </div>

                            <!-- Access Restored -->
                            <div style="background-color: #eff6ff; border-radius: 8px; padding: 24px; margin: 24px 0; border: 1px solid #bfdbfe;">
                                <h3 style="color: #1e40af; margin: 0 0 12px; font-size: 16px; font-weight: 600;">
                                    🔓 Access Restored
                                </h3>
                                <ul style="color: #1e40af; font-size: 14px; line-height: 1.6; margin: 0; padding-left: 20px;">
                                    <li style="margin-bottom: 8px;">Full access to ${productName} services</li>
                                    <li style="margin-bottom: 8px;">All features and functionalities enabled</li>
                                    <li style="margin-bottom: 8px;">Previous data and settings preserved</li>
                                    <li>Child licenses (if any) are also reactivated</li>
                                </ul>
                            </div>

                            <!-- Important Notice -->
                            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 20px; margin: 24px 0; border-radius: 4px;">
                                <h4 style="color: #92400e; margin: 0 0 12px; font-size: 15px; font-weight: 600;">
                                    📌 Important Notice
                                </h4>
                                <p style="color: #78350f; font-size: 14px; line-height: 1.6; margin: 0;">
                                    Your license is now active and will remain valid until <strong>${new Date(expiryDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</strong>. Please ensure timely renewal to avoid service interruption.
                                </p>
                            </div>

                            <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 24px 0 0;">
                                Thank you for being with us!<br>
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
 * Request Approved Email Template (sent to CP/Distributor)
 */
export const getRequestApprovedTemplate = ({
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
  newExpiryDate = null,
  contactEmail = process.env.SUPPORT_EMAIL || 'support@averlon.com',
}) => {
  const requestTypeLabel = requestType === 'suspension' ? 'Suspension' : 'Reactivation';
  const roleLabel = requesterRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';
  const isReactivation = requestType === 'reactivation';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Request Approved</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
            <td align="center" style="padding: 40px 0;">
                <table role="presentation" style="width: 600px; border-collapse: collapse; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); border-radius: 8px; overflow: hidden;">

                    <!-- Header -->
                    <tr>
                        <td style="background: linear-gradient(135deg, ${isReactivation ? '#16a34a 0%, #15803d 100%' : '#f59e0b 0%, #d97706 100%'}); padding: 40px; text-align: center;">
                            <div style="background-color: rgba(255,255,255,0.2); width: 80px; height: 80px; border-radius: 50%; margin: 0 auto 20px; display: flex; align-items: center; justify-content: center;">
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="12" cy="12" r="10" stroke="white" stroke-width="2"/>
                                    <path d="M8 12L11 15L16 9" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </div>
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 600;">
                                ✅ ${requestTypeLabel} Request Approved
                            </h1>
                        </td>
                    </tr>

                    <!-- Main Content -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${userName}</strong> (${roleLabel}),
                            </p>

                            <div style="background-color: ${isReactivation ? '#f0fdf4' : '#fffbeb'}; border-left: 4px solid ${isReactivation ? '#16a34a' : '#f59e0b'}; padding: 20px; margin: 20px 0; border-radius: 4px;">
                                <p style="color: ${isReactivation ? '#166534' : '#92400e'}; font-size: 15px; margin: 0; font-weight: 600;">
                                    ${isReactivation ? '✅' : '⚠️'} Your ${requestTypeLabel.toLowerCase()} request has been <strong>approved</strong> by the company admin.
                                </p>
                                <p style="color: ${isReactivation ? '#166534' : '#92400e'}; font-size: 14px; margin: 10px 0 0; line-height: 1.5;">
                                    The action has been executed on the customer's license immediately.
                                </p>
                            </div>

                            <!-- Details Table -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 24px 0;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">
                                    📋 Request Details
                                </h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Product:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${productName}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License Key:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-family: 'Courier New', monospace;">${licenseKey}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Customer:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${customerName} (${customerEmail})</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Request Type:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${requestTypeLabel}</td>
                                    </tr>
                                    ${reason ? `
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Reason:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px;">${reason}</td>
                                    </tr>` : ''}
                                    ${newExpiryDate ? `
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">New Expiry Date:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${new Date(newExpiryDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</td>
                                    </tr>` : ''}
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Approved By:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${approvedBy}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Approved At:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px;">${new Date(approvedAt).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                                    </tr>
                                </table>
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
 * Request Rejected Email Template (sent to CP/Distributor)
 */
export const getRequestRejectedTemplate = ({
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
  contactEmail = process.env.SUPPORT_EMAIL || 'support@averlon.com',
}) => {
  const requestTypeLabel = requestType === 'suspension' ? 'Suspension' : 'Reactivation';
  const roleLabel = requesterRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Request Rejected</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f5f5f5;">
    <table role="presentation" style="width: 100%; border-collapse: collapse;">
        <tr>
            <td align="center" style="padding: 40px 0;">
                <table role="presentation" style="width: 600px; border-collapse: collapse; background-color: #ffffff; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); border-radius: 8px; overflow: hidden;">

                    <!-- Header -->
                    <tr>
                        <td style="background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); padding: 40px; text-align: center;">
                            <div style="background-color: rgba(255,255,255,0.2); width: 80px; height: 80px; border-radius: 50%; margin: 0 auto 20px; display: flex; align-items: center; justify-content: center;">
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <circle cx="12" cy="12" r="10" stroke="white" stroke-width="2"/>
                                    <path d="M8 8L16 16M16 8L8 16" stroke="white" stroke-width="2" stroke-linecap="round"/>
                                </svg>
                            </div>
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 600;">
                                ❌ ${requestTypeLabel} Request Rejected
                            </h1>
                        </td>
                    </tr>

                    <!-- Main Content -->
                    <tr>
                        <td style="padding: 40px;">
                            <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
                                Dear <strong>${userName}</strong> (${roleLabel}),
                            </p>

                            <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 20px; margin: 20px 0; border-radius: 4px;">
                                <p style="color: #991b1b; font-size: 15px; margin: 0; font-weight: 600;">
                                    ❌ Your ${requestTypeLabel.toLowerCase()} request has been <strong>rejected</strong> by the company admin.
                                </p>
                                <p style="color: #7f1d1d; font-size: 14px; margin: 10px 0 0; line-height: 1.5;">
                                    No changes have been made to the customer's license.
                                </p>
                            </div>

                            <!-- Details Table -->
                            <div style="background-color: #f9fafb; border-radius: 8px; padding: 24px; margin: 24px 0;">
                                <h3 style="color: #111827; margin: 0 0 16px; font-size: 16px; font-weight: 600;">
                                    📋 Request Details
                                </h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 40%;">Product:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${productName}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">License Key:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-family: 'Courier New', monospace;">${licenseKey}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Customer:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${customerName} (${customerEmail})</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Request Type:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${requestTypeLabel}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Rejected By:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 500;">${rejectedBy}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Rejected At:</td>
                                        <td style="padding: 8px 0; color: #111827; font-size: 14px;">${new Date(rejectedAt).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                                    </tr>
                                </table>
                            </div>

                            <!-- Rejection Reason -->
                            <div style="background-color: #fef2f2; border-radius: 8px; padding: 24px; margin: 24px 0; border: 1px solid #fecaca;">
                                <h3 style="color: #991b1b; margin: 0 0 12px; font-size: 16px; font-weight: 600;">
                                    🔴 Reason for Rejection
                                </h3>
                                <p style="color: #7f1d1d; font-size: 15px; line-height: 1.6; margin: 0;">
                                    ${rejectionReason || 'No reason provided'}
                                </p>
                            </div>

                            <!-- Next Steps -->
                            <div style="background-color: #eff6ff; border-radius: 8px; padding: 24px; margin: 24px 0; border: 1px solid #bfdbfe;">
                                <h3 style="color: #1e40af; margin: 0 0 12px; font-size: 16px; font-weight: 600;">
                                    ℹ️ What You Can Do
                                </h3>
                                <ul style="color: #1e40af; font-size: 14px; line-height: 1.6; margin: 0; padding-left: 20px;">
                                    <li style="margin-bottom: 8px;">Review the rejection reason above</li>
                                    <li style="margin-bottom: 8px;">Contact the company admin for clarification</li>
                                    <li style="margin-bottom: 8px;">Submit a new request with additional details if needed</li>
                                    <li>Reach out to support at <a href="mailto:${contactEmail}" style="color: #2563eb;">${contactEmail}</a></li>
                                </ul>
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
  getSuspensionTemplate,
  getReactivationTemplate,
  getRequestApprovedTemplate,
  getRequestRejectedTemplate,
};