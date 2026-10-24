export const getAllocationConfirmedTemplate = ({
  userName,
  productName,
  recipientName,
  recipientRole,
  units,
  remainingUnits,
  expiryDate,
}) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>License Allocation Confirmed</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #1a1a1a;
      background: #f5f5f5;
      padding: 40px 20px;
    }
    .email-wrapper {
      max-width: 600px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    }
    .header-banner {
      background: #2563eb;
      padding: 40px;
      text-align: center;
    }
    .success-icon {
      width: 64px;
      height: 64px;
      background: rgba(255, 255, 255, 0.15);
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 16px;
      font-size: 32px;
    }
    .header-title {
      color: #ffffff;
      font-size: 28px;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .header-subtitle {
      color: rgba(255, 255, 255, 0.9);
      font-size: 15px;
    }
    .status-badge {
      display: inline-block;
      background: rgba(255, 255, 255, 0.2);
      color: #ffffff;
      padding: 6px 16px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
      margin-top: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .content-body {
      padding: 40px;
    }
    .greeting {
      font-size: 15px;
      color: #4b5563;
      margin-bottom: 20px;
      line-height: 1.6;
    }
    .greeting strong {
      color: #1a1a1a;
      font-weight: 600;
    }
    .info-card {
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      padding: 24px;
      margin: 24px 0;
    }
    .info-card-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 1px solid #e5e7eb;
    }
    .info-card-icon {
      font-size: 20px;
    }
    .info-card-title {
      font-size: 16px;
      font-weight: 600;
      color: #1a1a1a;
    }
    .info-grid {
      display: grid;
      gap: 12px;
    }
    .info-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    .info-item:last-child {
      border-bottom: none;
      padding-bottom: 0;
    }
    .info-label {
      font-size: 14px;
      font-weight: 500;
      color: #6b7280;
    }
    .info-value {
      font-size: 14px;
      font-weight: 600;
      color: #1a1a1a;
      text-align: right;
    }
    .stats-container {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin: 24px 0;
    }
    .stat-card {
      background: #ffffff;
      border: 2px solid #e5e7eb;
      border-radius: 8px;
      padding: 24px;
      text-align: center;
    }
    .stat-label {
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #6b7280;
      margin-bottom: 8px;
    }
    .stat-number {
      font-size: 36px;
      font-weight: 700;
      line-height: 1;
      color: #2563eb;
    }
    .stat-card.remaining .stat-number {
      color: #059669;
    }
    .insight-box {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      background: #fef3c7;
      border-left: 3px solid #f59e0b;
      border-radius: 6px;
      padding: 16px;
      margin: 24px 0;
    }
    .insight-icon {
      font-size: 20px;
      margin-top: 2px;
    }
    .insight-content {
      flex: 1;
    }
    .insight-title {
      font-size: 14px;
      font-weight: 600;
      color: #92400e;
      margin-bottom: 4px;
    }
    .insight-text {
      font-size: 13px;
      color: #78350f;
      line-height: 1.5;
    }
    .cta-container {
      text-align: center;
      margin: 32px 0;
    }
    .cta-button {
      display: inline-block;
      background: #2563eb;
      color: #ffffff !important;
      text-decoration: none;
      padding: 14px 32px;
      border-radius: 6px;
      font-weight: 600;
      font-size: 14px;
      box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2);
      transition: all 0.2s ease;
    }
    .cta-button:hover {
      background: #1d4ed8;
      box-shadow: 0 4px 8px rgba(37, 99, 235, 0.3);
    }
    .support-section {
      background: #f0f9ff;
      border-radius: 6px;
      padding: 20px;
      text-align: center;
      border: 1px solid #bae6fd;
    }
    .support-title {
      font-size: 14px;
      font-weight: 600;
      color: #0c4a6e;
      margin-bottom: 8px;
    }
    .support-text {
      font-size: 13px;
      color: #075985;
      line-height: 1.5;
    }
    .support-text a {
      color: #0284c7;
      text-decoration: none;
      font-weight: 600;
    }
    .support-text a:hover {
      text-decoration: underline;
    }
    .footer {
      background: #f9fafb;
      padding: 24px 40px;
      text-align: center;
      border-top: 1px solid #e5e7eb;
    }
    .footer-text {
      font-size: 12px;
      color: #6b7280;
      line-height: 1.5;
      margin-bottom: 4px;
    }
    .footer-copyright {
      font-size: 12px;
      color: #9ca3af;
    }
    @media only screen and (max-width: 640px) {
      body {
        padding: 20px 10px;
      }
      .header-banner {
        padding: 32px 24px;
      }
      .header-title {
        font-size: 24px;
      }
      .content-body {
        padding: 32px 24px;
      }
      .info-card {
        padding: 20px;
      }
      .stats-container {
        grid-template-columns: 1fr;
        gap: 12px;
      }
      .stat-number {
        font-size: 32px;
      }
      .footer {
        padding: 20px 24px;
      }
    }
  </style>
</head>
<body>
  <div class="email-wrapper">
    <div class="header-banner">
      <div class="success-icon">✅</div>
      <h1 class="header-title">Allocation Confirmed</h1>
      <p class="header-subtitle">Your license allocation has been processed</p>
      <div class="status-badge">Successfully Completed</div>
    </div>

    <div class="content-body">
      <p class="greeting">Hi <strong>${userName}</strong>,</p>
      <p class="greeting">
        Your license allocation has been completed successfully. You've allocated 
        <strong>${units}</strong> ${units === 1 ? 'license' : 'licenses'} to 
        <strong>${recipientName}</strong>.
      </p>

      <div class="info-card">
        <div class="info-card-header">
          <span class="info-card-icon">📋</span>
          <h2 class="info-card-title">Allocation Summary</h2>
        </div>
        
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 10px;">
        <tr>
            <td style="padding: 8px 0; font-size: 14px; color: #6b7280;">
            Product
            </td>
            <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #1a1a1a;" align="right">
            ${productName}
            </td>
        </tr>

        <tr>
            <td style="padding: 8px 0; font-size: 14px; color: #6b7280;">
            Allocated To
            </td>
            <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #1a1a1a;" align="right">
            ${recipientName} (${recipientRole})
            </td>
        </tr>

        <tr>
            <td style="padding: 8px 0; font-size: 14px; color: #6b7280;">
            Units Allocated
            </td>
            <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #1a1a1a;" align="right">
            ${units}
            </td>
        </tr>

        <tr>
            <td style="padding: 8px 0; font-size: 14px; color: #6b7280;">
            Valid Until
            </td>
            <td style="padding: 8px 0; font-size: 14px; font-weight: 600; color: #1a1a1a;" align="right">
            ${expiryDate}
            </td>
        </tr>
        </table>
      </div>

      <div class="stats-container">
        <div class="stat-card">
          <div class="stat-label">Units Allocated</div>
          <div class="stat-number">${units}</div>
        </div>
        <div class="stat-card remaining">
          <div class="stat-label">Units Remaining</div>
          <div class="stat-number">${remainingUnits}</div>
        </div>
      </div>

      <div class="insight-box">
        <span class="insight-icon">💡</span>
        <div class="insight-content">
          <div class="insight-title">Pro Tip</div>
          <div class="insight-text">
            Track all your allocations and view comprehensive usage reports directly 
            from your dashboard.
          </div>
        </div>
      </div>

      <div class="support-section">
        <div class="support-title">Questions?</div>
        <p class="support-text">
          Our support team is ready to assist. Contact us at
          <a href="mailto:${process.env.SUPPORT_EMAIL || 'info@averlonworld.com'}">
            ${process.env.SUPPORT_EMAIL || 'info@averlonworld.com'}
          </a>
        </p>
      </div>
    </div>

    <div class="footer">
      <p class="footer-text">This is an automated confirmation. Please do not reply to this email.</p>
      <p class="footer-copyright">
        &copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || 'Averlon'}. All rights reserved.
      </p>
    </div>
  </div>
</body>
</html>
  `;
};