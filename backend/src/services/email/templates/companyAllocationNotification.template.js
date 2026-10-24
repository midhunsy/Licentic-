export const getCompanyAllocationNotificationTemplate = ({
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
  const roleLabel = allocatorRole === 'channel_partner' ? 'Channel Partner' : 'Distributor';
  const roleColor = allocatorRole === 'channel_partner' ? '#059669' : '#7c3aed';
  const roleBg    = allocatorRole === 'channel_partner' ? '#d1fae5' : '#ede9fe';

  const isDistributorRecipient = recipientRole === 'distributor';
  const badgeText = isDistributorRecipient ? 'Distributor Notification' : 'Company Notification';
  const greetingText = isDistributorRecipient
    ? 'This is an automated notification to inform you that your Channel Partner has allocated a license to a customer under your network.'
    : 'This is an automated notification to inform you that a license has been allocated to a customer by one of your partners. Please review the details below.';
  const infoBoxText = isDistributorRecipient
    ? `This allocation was made by your Channel Partner and is now active. You can review the full hierarchy and all allocations from the <strong>Hierarchy</strong> section of your dashboard.`
    : `This allocation was made by your ${roleLabel} and is now active. You can review the full hierarchy and all partner allocations from the <strong>Hierarchy</strong> section of your dashboard.`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Partner Allocation Notification</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #1a1a1a;
      background: #f0f4f8;
      padding: 40px 20px;
    }
    .email-wrapper {
      max-width: 620px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 4px 20px rgba(0,0,0,0.10);
    }

    /* ── HEADER ── */
    .header-banner {
      background: linear-gradient(135deg, #1B3A5C 0%, #234B73 100%);
      padding: 44px 40px 36px;
      text-align: center;
    }
    .header-icon {
      font-size: 48px;
      margin-bottom: 14px;
      display: block;
    }
    .header-title {
      color: #ffffff;
      font-size: 26px;
      font-weight: 700;
      margin-bottom: 6px;
      letter-spacing: -0.3px;
    }
    .header-subtitle {
      color: rgba(255,255,255,0.75);
      font-size: 14px;
    }
    .header-badge {
      display: inline-block;
      margin-top: 14px;
      background: rgba(255,255,255,0.15);
      border: 1px solid rgba(255,255,255,0.25);
      color: #ffffff;
      padding: 5px 18px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.6px;
      text-transform: uppercase;
    }

    /* ── BODY ── */
    .content-body { padding: 40px; }
    .greeting {
      font-size: 15px;
      color: #374151;
      margin-bottom: 22px;
      line-height: 1.7;
    }
    .greeting strong { color: #111827; }

    /* ── FLOW BANNER ── */
    .flow-banner {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 20px 16px;
      margin: 24px 0;
    }
    .flow-node {
      text-align: center;
      flex: 1;
    }
    .flow-node-icon {
      font-size: 28px;
      margin-bottom: 6px;
      display: block;
    }
    .flow-node-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #6b7280;
      margin-bottom: 4px;
    }
    .flow-node-name {
      font-size: 14px;
      font-weight: 700;
      color: #111827;
    }
    .flow-node-role {
      display: inline-block;
      margin-top: 5px;
      padding: 2px 10px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 600;
    }
    .flow-arrow {
      font-size: 22px;
      color: #94a3b8;
      flex-shrink: 0;
      padding: 0 8px;
    }

    /* ── INFO CARD ── */
    .info-card {
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 24px;
      margin: 24px 0;
    }
    .info-card-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 18px;
      padding-bottom: 14px;
      border-bottom: 1px solid #e5e7eb;
    }
    .info-card-icon { font-size: 20px; }
    .info-card-title {
      font-size: 15px;
      font-weight: 700;
      color: #111827;
    }
    .info-table { width: 100%; border-collapse: collapse; }
    .info-table tr td {
      padding: 10px 0;
      font-size: 14px;
      border-bottom: 1px solid #f3f4f6;
    }
    .info-table tr:last-child td { border-bottom: none; }
    .info-table .td-label { color: #6b7280; font-weight: 500; width: 45%; }
    .info-table .td-value { color: #111827; font-weight: 600; text-align: right; }

    /* ── HIGHLIGHT BOX ── */
    .highlight-box {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      background: #eff6ff;
      border-left: 4px solid #2563eb;
      border-radius: 8px;
      padding: 18px;
      margin: 24px 0;
    }
    .highlight-icon { font-size: 22px; margin-top: 2px; }
    .highlight-title {
      font-size: 14px;
      font-weight: 700;
      color: #1e40af;
      margin-bottom: 4px;
    }
    .highlight-text { font-size: 13px; color: #1d4ed8; line-height: 1.5; }

    /* ── FOOTER ── */
    .footer {
      background: #f9fafb;
      border-top: 1px solid #e5e7eb;
      padding: 24px 40px;
      text-align: center;
    }
    .footer-text { font-size: 12px; color: #6b7280; margin-bottom: 4px; }
    .footer-copy { font-size: 12px; color: #9ca3af; }
  </style>
</head>
<body>
  <div class="email-wrapper">

    <!-- HEADER -->
    <div class="header-banner">
      <span class="header-icon">🔔</span>
      <h1 class="header-title">Partner Allocation Alert</h1>
      <p class="header-subtitle">A partner has allocated a license to a customer</p>
      <span class="header-badge">${badgeText}</span>
    </div>

    <!-- BODY -->
    <div class="content-body">
      <p class="greeting">Hi <strong>${companyUserName}</strong>,</p>
      <p class="greeting">
        ${greetingText}
      </p>

      <!-- FLOW: Allocator → Customer -->
      <div class="flow-banner">
        <div class="flow-node">
          <span class="flow-node-icon">${allocatorRole === 'channel_partner' ? '🏪' : '🚚'}</span>
          <div class="flow-node-label">Allocated By</div>
          <div class="flow-node-name">${allocatorName}</div>
          <span class="flow-node-role" style="background:${roleBg}; color:${roleColor};">
            ${roleLabel}
          </span>
        </div>

        <div class="flow-arrow">→</div>

        <div class="flow-node">
          <span class="flow-node-icon">👤</span>
          <div class="flow-node-label">Allocated To</div>
          <div class="flow-node-name">${customerName}</div>
          <span class="flow-node-role" style="background:#fef3c7; color:#92400e;">
            Customer
          </span>
        </div>
      </div>

      <!-- LICENSE DETAILS -->
      <div class="info-card">
        <div class="info-card-header">
          <span class="info-card-icon">📋</span>
          <span class="info-card-title">License Details</span>
        </div>
        <table class="info-table">
          <tr>
            <td class="td-label">Product</td>
            <td class="td-value">${productName}</td>
          </tr>
          <tr>
            <td class="td-label">License Key</td>
            <td class="td-value" style="font-family: monospace; font-size: 13px;">${licenseKey}</td>
          </tr>
          <tr>
            <td class="td-label">Billing Period</td>
            <td class="td-value" style="text-transform: capitalize;">${billingPeriod}</td>
          </tr>
          <tr>
            <td class="td-label">Valid Until</td>
            <td class="td-value">${expiryDate}</td>
          </tr>
          <tr>
            <td class="td-label">Units Allocated</td>
            <td class="td-value">${units}</td>
          </tr>
          <tr>
            <td class="td-label">Customer Email</td>
            <td class="td-value">${customerEmail}</td>
          </tr>
          <tr>
            <td class="td-label">Allocated By</td>
            <td class="td-value">${allocatorName} <span style="color:#6b7280; font-weight:400;">(${roleLabel})</span></td>
          </tr>
        </table>
      </div>

      <!-- INFO BOX -->
      <div class="highlight-box">
        <span class="highlight-icon">ℹ️</span>
        <div>
          <div class="highlight-title">What does this mean?</div>
          <div class="highlight-text">
            ${infoBoxText}
          </div>
        </div>
      </div>
    </div>

    <!-- FOOTER -->
    <div class="footer">
      <p class="footer-text">This is an automated notification. Please do not reply to this email.</p>
      <p class="footer-copy">
        &copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || 'Averlon'}. All rights reserved.
      </p>
    </div>

  </div>
</body>
</html>
  `;
};