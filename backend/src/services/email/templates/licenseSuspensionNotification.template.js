// ============================================================================
// Company Notification — Customer License Suspended
// ============================================================================
export const getCompanyLicenseSuspensionNotificationTemplate = ({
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
  const formattedDate = new Date(suspendedAt).toLocaleString('en-IN', {
    dateStyle: 'long', timeStyle: 'short',
  });
  const allocatorLabel = allocatorRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Customer License Suspended</title>
</head>
<body style="margin:0;padding:0;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background-color:#f5f5f5;">
  <table role="presentation" style="width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:40px 0;">
        <table role="presentation" style="width:600px;border-collapse:collapse;background-color:#ffffff;box-shadow:0 4px 6px rgba(0,0,0,0.1);border-radius:8px;overflow:hidden;">

          <tr>
            <td style="background:linear-gradient(135deg,#dc2626 0%,#991b1b 100%);padding:40px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:26px;font-weight:600;">⚠️ Customer License Suspended</h1>
              <p style="color:rgba(255,255,255,0.85);margin:10px 0 0;font-size:14px;">For your records — no action required</p>
            </td>
          </tr>

          <tr>
            <td style="padding:40px;">
              <p style="color:#374151;font-size:16px;line-height:1.6;margin:0 0 20px;">Dear <strong>${companyUserName}</strong>,</p>
              <p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 24px;">
                A customer license has been suspended. Here is a full summary:
              </p>

              <div style="background-color:#f9fafb;border-radius:8px;padding:24px;margin:0 0 24px;">
                <h3 style="color:#111827;margin:0 0 16px;font-size:16px;font-weight:600;">👤 Customer Details</h3>
                <table style="width:100%;border-collapse:collapse;">
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;width:40%;">Name:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${customerName}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Email:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${customerEmail}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Product:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${productName}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">License Key:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-family:'Courier New',monospace;">${licenseKey}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Suspended By:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${suspendedBy}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Suspended At:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${formattedDate}</td></tr>
                  ${allocatorName ? `
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Allocated By:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${allocatorName} (${allocatorLabel})</td></tr>
                  ` : ''}
                </table>
              </div>

              <div style="background-color:#fef2f2;border-radius:8px;padding:20px;margin:0 0 24px;border:1px solid #fecaca;">
                <h4 style="color:#991b1b;margin:0 0 8px;font-size:15px;font-weight:600;">🔴 Suspension Reason</h4>
                <p style="color:#7f1d1d;font-size:14px;line-height:1.6;margin:0;">${reason}</p>
              </div>

              <p style="color:#6b7280;font-size:14px;line-height:1.6;margin:24px 0 0;">
                Best regards,<br><strong style="color:#374151;">The Averlon License Management Team</strong>
              </p>
            </td>
          </tr>

          <tr>
            <td style="background-color:#f9fafb;padding:24px;text-align:center;border-top:1px solid #e5e7eb;">
              <p style="color:#9ca3af;font-size:12px;margin:0 0 8px;">This is an automated notification from Averlon License Management System</p>
              <p style="color:#9ca3af;font-size:12px;margin:0;">© ${new Date().getFullYear()} Averlon. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

// ============================================================================
// Allocator Notification — Customer License Suspended
// ============================================================================
export const getAllocatorLicenseSuspensionNotificationTemplate = ({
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
  const formattedDate = new Date(suspendedAt).toLocaleString('en-IN', {
    dateStyle: 'long', timeStyle: 'short',
  });
  const roleLabel = allocatorRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Customer's License Suspended</title>
</head>
<body style="margin:0;padding:0;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background-color:#f5f5f5;">
  <table role="presentation" style="width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:40px 0;">
        <table role="presentation" style="width:600px;border-collapse:collapse;background-color:#ffffff;box-shadow:0 4px 6px rgba(0,0,0,0.1);border-radius:8px;overflow:hidden;">

          <tr>
            <td style="background:linear-gradient(135deg,#d97706 0%,#92400e 100%);padding:40px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:26px;font-weight:600;">⚠️ Customer License Suspended</h1>
              <p style="color:rgba(255,255,255,0.85);margin:10px 0 0;font-size:14px;">One of your customer's licenses has been suspended</p>
            </td>
          </tr>

          <tr>
            <td style="padding:40px;">
              <p style="color:#374151;font-size:16px;line-height:1.6;margin:0 0 20px;">Dear <strong>${allocatorName}</strong> (${roleLabel}),</p>
              <p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 24px;">
                A license you allocated to one of your customers has been suspended by the company. Please review the details below.
              </p>

              <div style="background-color:#f9fafb;border-radius:8px;padding:24px;margin:0 0 24px;">
                <h3 style="color:#111827;margin:0 0 16px;font-size:16px;font-weight:600;">📋 Suspension Details</h3>
                <table style="width:100%;border-collapse:collapse;">
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;width:40%;">Customer Name:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${customerName}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Customer Email:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${customerEmail}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Product:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${productName}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">License Key:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-family:'Courier New',monospace;">${licenseKey}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Suspended By:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${suspendedBy}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Suspended At:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${formattedDate}</td></tr>
                </table>
              </div>

              <div style="background-color:#fef2f2;border-radius:8px;padding:20px;margin:0 0 24px;border:1px solid #fecaca;">
                <h4 style="color:#991b1b;margin:0 0 8px;font-size:15px;font-weight:600;">🔴 Reason</h4>
                <p style="color:#7f1d1d;font-size:14px;line-height:1.6;margin:0;">${reason}</p>
              </div>

              <div style="background-color:#fffbeb;border-left:4px solid #f59e0b;padding:16px;border-radius:4px;margin:0 0 24px;">
                <p style="color:#78350f;font-size:14px;line-height:1.6;margin:0;">
                  If you believe this suspension was made in error, please contact the company to request a reactivation.
                </p>
              </div>

              <p style="color:#6b7280;font-size:14px;line-height:1.6;margin:0;">
                Best regards,<br><strong style="color:#374151;">The Averlon License Management Team</strong>
              </p>
            </td>
          </tr>

          <tr>
            <td style="background-color:#f9fafb;padding:24px;text-align:center;border-top:1px solid #e5e7eb;">
              <p style="color:#9ca3af;font-size:12px;margin:0 0 8px;">This is an automated notification from Averlon License Management System</p>
              <p style="color:#9ca3af;font-size:12px;margin:0;">© ${new Date().getFullYear()} Averlon. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

// ============================================================================
// Company Notification — Customer License Reactivated
// ============================================================================
export const getCompanyLicenseReactivationNotificationTemplate = ({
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
  const formattedDate = new Date(reactivatedAt).toLocaleString('en-IN', {
    dateStyle: 'long', timeStyle: 'short',
  });
  const allocatorLabel = allocatorRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Customer License Reactivated</title>
</head>
<body style="margin:0;padding:0;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background-color:#f5f5f5;">
  <table role="presentation" style="width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:40px 0;">
        <table role="presentation" style="width:600px;border-collapse:collapse;background-color:#ffffff;box-shadow:0 4px 6px rgba(0,0,0,0.1);border-radius:8px;overflow:hidden;">

          <tr>
            <td style="background:linear-gradient(135deg,#16a34a 0%,#15803d 100%);padding:40px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:26px;font-weight:600;">✅ Customer License Reactivated</h1>
              <p style="color:rgba(255,255,255,0.85);margin:10px 0 0;font-size:14px;">For your records — no action required</p>
            </td>
          </tr>

          <tr>
            <td style="padding:40px;">
              <p style="color:#374151;font-size:16px;line-height:1.6;margin:0 0 20px;">Dear <strong>${companyUserName}</strong>,</p>
              <p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 24px;">A previously suspended customer license has been reactivated.</p>

              <div style="background-color:#f9fafb;border-radius:8px;padding:24px;margin:0 0 24px;">
                <h3 style="color:#111827;margin:0 0 16px;font-size:16px;font-weight:600;">👤 Customer Details</h3>
                <table style="width:100%;border-collapse:collapse;">
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;width:40%;">Name:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${customerName}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Email:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${customerEmail}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Product:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${productName}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">License Key:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-family:'Courier New',monospace;">${licenseKey}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Reactivated By:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${reactivatedBy}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Reactivated At:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${formattedDate}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">New Expiry Date:</td><td style="padding:8px 0;color:#16a34a;font-size:14px;font-weight:600;">${newExpiryDate || 'N/A'}</td></tr>
                  ${allocatorName ? `
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Allocated By:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${allocatorName} (${allocatorLabel})</td></tr>
                  ` : ''}
                </table>
              </div>

              <div style="background-color:#f0fdf4;border-left:4px solid #16a34a;padding:16px;border-radius:4px;margin:0 0 24px;">
                <p style="color:#166534;font-size:14px;line-height:1.6;margin:0;">
                  The license expiry has been automatically extended to compensate for the suspension period.
                </p>
              </div>

              <p style="color:#6b7280;font-size:14px;line-height:1.6;margin:0;">
                Best regards,<br><strong style="color:#374151;">The Averlon License Management Team</strong>
              </p>
            </td>
          </tr>

          <tr>
            <td style="background-color:#f9fafb;padding:24px;text-align:center;border-top:1px solid #e5e7eb;">
              <p style="color:#9ca3af;font-size:12px;margin:0 0 8px;">This is an automated notification from Averlon License Management System</p>
              <p style="color:#9ca3af;font-size:12px;margin:0;">© ${new Date().getFullYear()} Averlon. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

// ============================================================================
// Allocator Notification — Customer License Reactivated
// ============================================================================
export const getAllocatorLicenseReactivationNotificationTemplate = ({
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
  const formattedDate = new Date(reactivatedAt).toLocaleString('en-IN', {
    dateStyle: 'long', timeStyle: 'short',
  });
  const roleLabel = allocatorRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Customer License Reactivated</title>
</head>
<body style="margin:0;padding:0;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background-color:#f5f5f5;">
  <table role="presentation" style="width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:40px 0;">
        <table role="presentation" style="width:600px;border-collapse:collapse;background-color:#ffffff;box-shadow:0 4px 6px rgba(0,0,0,0.1);border-radius:8px;overflow:hidden;">

          <tr>
            <td style="background:linear-gradient(135deg,#16a34a 0%,#15803d 100%);padding:40px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:26px;font-weight:600;">✅ Customer License Reactivated</h1>
              <p style="color:rgba(255,255,255,0.85);margin:10px 0 0;font-size:14px;">One of your customer's licenses is active again</p>
            </td>
          </tr>

          <tr>
            <td style="padding:40px;">
              <p style="color:#374151;font-size:16px;line-height:1.6;margin:0 0 20px;">Dear <strong>${allocatorName}</strong> (${roleLabel}),</p>
              <p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 24px;">
                A previously suspended license for one of your customers has been reactivated.
              </p>

              <div style="background-color:#f9fafb;border-radius:8px;padding:24px;margin:0 0 24px;">
                <h3 style="color:#111827;margin:0 0 16px;font-size:16px;font-weight:600;">📋 Reactivation Details</h3>
                <table style="width:100%;border-collapse:collapse;">
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;width:40%;">Customer Name:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${customerName}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Customer Email:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${customerEmail}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Product:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${productName}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">License Key:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-family:'Courier New',monospace;">${licenseKey}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Reactivated By:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${reactivatedBy}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Reactivated At:</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:500;">${formattedDate}</td></tr>
                  <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">New Expiry Date:</td><td style="padding:8px 0;color:#16a34a;font-size:14px;font-weight:600;">${newExpiryDate || 'N/A'}</td></tr>
                </table>
              </div>

              <div style="background-color:#f0fdf4;border-left:4px solid #16a34a;padding:16px;border-radius:4px;margin:0 0 24px;">
                <p style="color:#166534;font-size:14px;line-height:1.6;margin:0;">
                  The customer can now access their license again. The expiry has been extended to cover the suspension period.
                </p>
              </div>

              <p style="color:#6b7280;font-size:14px;line-height:1.6;margin:0;">
                Best regards,<br><strong style="color:#374151;">The Averlon License Management Team</strong>
              </p>
            </td>
          </tr>

          <tr>
            <td style="background-color:#f9fafb;padding:24px;text-align:center;border-top:1px solid #e5e7eb;">
              <p style="color:#9ca3af;font-size:12px;margin:0 0 8px;">This is an automated notification from Averlon License Management System</p>
              <p style="color:#9ca3af;font-size:12px;margin:0;">© ${new Date().getFullYear()} Averlon. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

export default {
  getCompanyLicenseSuspensionNotificationTemplate,
  getAllocatorLicenseSuspensionNotificationTemplate,
  getCompanyLicenseReactivationNotificationTemplate,
  getAllocatorLicenseReactivationNotificationTemplate,
};