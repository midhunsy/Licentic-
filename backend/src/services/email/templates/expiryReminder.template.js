export const getExpiryReminderTemplate = ({
  userName,
  productName,
  licenseKey,
  expiryDate,
  daysRemaining,
}) => {
  // Determine urgency level
  const isCritical = daysRemaining === 1;
  const isUrgent = daysRemaining <= 3;
  const isWarning = daysRemaining <= 7 && daysRemaining > 3;
  
  // Set colors based on urgency
  const primaryColor = isCritical ? '#d32f2f' : isUrgent ? '#f44336' : isWarning ? '#ff9800' : '#4CAF50';
  const bgColor = isCritical || isUrgent ? '#ffebee' : isWarning ? '#fff3e0' : '#e8f5e9';
  const iconEmoji = isCritical ? '🚨' : isUrgent ? '🚨' : isWarning ? '⚠️' : '🔔';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>License Expiry Reminder</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
      background-color: #f4f4f4;
    }
    .container {
      background: white;
      border-radius: 8px;
      padding: 40px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header {
      text-align: center;
      border-bottom: 3px solid ${primaryColor};
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      color: ${primaryColor};
      margin: 0;
      font-size: 28px;
    }
    .icon {
      font-size: 48px;
      margin-bottom: 10px;
    }
    .urgency-badge {
      display: inline-block;
      background: ${primaryColor};
      color: white;
      padding: 8px 16px;
      border-radius: 20px;
      font-size: 14px;
      font-weight: 600;
      margin: 10px 0;
    }
    .countdown-box {
      background: ${bgColor};
      border: 2px solid ${primaryColor};
      border-radius: 8px;
      padding: 30px;
      text-align: center;
      margin: 25px 0;
    }
    .countdown-number {
      font-size: 64px;
      font-weight: bold;
      color: ${primaryColor};
      margin: 10px 0;
      line-height: 1;
    }
    .countdown-label {
      font-size: 18px;
      color: #555;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .content {
      margin: 20px 0;
    }
    .license-box {
      background: #f8f9fa;
      border-left: 4px solid ${primaryColor};
      padding: 20px;
      margin: 25px 0;
      border-radius: 4px;
    }
    .license-box h3 {
      margin-top: 0;
      color: #2c3e50;
      font-size: 16px;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      padding: 12px 0;
      border-bottom: 1px solid #e0e0e0;
    }
    .info-row:last-child {
      border-bottom: none;
    }
    .info-label {
      font-weight: 600;
      color: #555;
    }
    .info-value {
      color: #2c3e50;
    }
    .cta-button {
      display: inline-block;
      background: ${primaryColor};
      color: white !important;
      padding: 16px 40px;
      text-decoration: none;
      border-radius: 5px;
      margin: 20px 0;
      font-weight: 600;
      text-align: center;
      font-size: 16px;
    }
    .cta-button:hover {
      opacity: 0.9;
    }
    .benefits-box {
      background: #e3f2fd;
      padding: 20px;
      border-radius: 8px;
      margin: 20px 0;
    }
    .benefits-box h3 {
      color: #1976d2;
      margin-top: 0;
    }
    .benefits-box ul {
      margin: 10px 0;
      padding-left: 20px;
    }
    .benefits-box li {
      margin: 8px 0;
      color: #0d47a1;
    }
    .warning-box {
      background: ${isCritical || isUrgent ? '#ffebee' : '#fff3e0'};
      border-left: 4px solid ${primaryColor};
      padding: 15px;
      margin: 20px 0;
      border-radius: 4px;
    }
    .warning-box p {
      margin: 5px 0;
      color: ${isCritical || isUrgent ? '#c62828' : '#e65100'};
    }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #e0e0e0;
      text-align: center;
      color: #888;
      font-size: 12px;
    }
    .support {
      background: #f5f5f5;
      padding: 15px;
      border-radius: 4px;
      margin: 20px 0;
      text-align: center;
    }
    @media only screen and (max-width: 600px) {
      body {
        padding: 10px;
      }
      .container {
        padding: 20px;
      }
      .countdown-number {
        font-size: 48px;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="icon">${iconEmoji}</div>
      <h1>${isCritical ? '🚨 CRITICAL' : isUrgent ? 'URGENT' : isWarning ? 'WARNING' : 'REMINDER'}: License Expiring ${isCritical ? 'Tomorrow' : 'Soon'}</h1>
      <span class="urgency-badge">
        ${daysRemaining} ${daysRemaining === 1 ? 'DAY' : 'DAYS'} REMAINING
      </span>
    </div>

    <div class="content">
      <p>Hi <strong>${userName}</strong>,</p>
      
      <p>This is ${isCritical ? '<strong style="color: #d32f2f;">a critical alert</strong>' : isUrgent ? 'an urgent reminder' : 'a friendly reminder'} that your <strong>${productName}</strong> license will expire ${isCritical ? '<strong>tomorrow</strong>' : 'soon'}.</p>

      <div class="countdown-box">
        <div class="countdown-number">${daysRemaining}</div>
        <div class="countdown-label">${daysRemaining === 1 ? 'DAY' : 'DAYS'} LEFT</div>
      </div>

      ${isCritical || isUrgent ? `
      <div class="warning-box">
        <p><strong>⚠️ ${isCritical ? 'IMMEDIATE Action Required!' : 'Action Required Immediately!'}</strong></p>
        <p>${isCritical ? 'Your license expires <strong>tomorrow</strong>!' : `Your license will expire in ${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'}.`} Renew now to avoid service interruption.</p>
      </div>
      ` : ''}

      <table width="100%" cellpadding="0" cellspacing="0"
        style="background:#f8f9fa; border-left:4px solid ${primaryColor};
              padding:20px; margin:25px 0; border-radius:4px;">

        <tr>
          <td colspan="2"
            style="font-size:16px; font-weight:600; color:#2c3e50; padding-bottom:15px;">
            License Information
          </td>
        </tr>

        <tr>
          <td style="padding:10px 0; font-weight:600; color:#555; width:40%;">
            Product:
          </td>
          <td style="padding:10px 0; color:#2c3e50;">
            ${productName}
          </td>
        </tr>

        <tr>
          <td style="padding:10px 0; font-weight:600; color:#555;">
            License Key:
          </td>
          <td style="padding:10px 0; color:#2c3e50; font-family: monospace;">
            ${licenseKey}
          </td>
        </tr>

        <tr>
          <td style="padding:10px 0; font-weight:600; color:#555;">
            Expiry Date:
          </td>
          <td style="padding:10px 0; color:${primaryColor}; font-weight:600;">
            ${expiryDate}
          </td>
        </tr>

      </table>

      <div class="benefits-box">
        <h3>✨ Why Renew Your License?</h3>
        <ul>
          <li>Maintain uninterrupted access to all features</li>
          <li>Continue receiving updates and support</li>
          <li>Keep your data and configurations safe</li>
          <li>Avoid service disruption</li>
        </ul>
      </div>

      ${!isUrgent ? `
      <p style="text-align: center; color: #666; font-size: 14px;">
        💡 <strong>Pro Tip:</strong> Renewing early ensures continuous service without any downtime.
      </p>
      ` : ''}

      <div class="support">
        <p style="margin: 5px 0;"><strong>Need Help or Have Questions?</strong></p>
        <p style="margin: 5px 0; font-size: 14px;">
          Contact our support team at 
          <a href="mailto:${process.env.SUPPORT_EMAIL || 'info@averlonworld.com'}" style="color: ${primaryColor};">
            ${process.env.SUPPORT_EMAIL || 'info@averlonworld.com'}
          </a>
        </p>
      </div>
    </div>

    <div class="footer">
      <p>This is an automated reminder. Please do not reply to this email.</p>
      <p>You're receiving this because your license is set to expire soon.</p>
      <p>&copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || 'Averlon'}. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `;
};

export const getExpiryReminderAdminTemplate = ({
  adminName,
  customerName,
  customerEmail,
  productName,
  licenseKey,
  expiryDate,
  daysRemaining,
}) => {
  const isExpired = daysRemaining === 0;
  const isCritical = daysRemaining === 1;
  const isUrgent = daysRemaining <= 3;
  const primaryColor = isExpired ? '#6c757d' : isCritical ? '#d32f2f' : isUrgent ? '#f44336' : '#ff9800';
  const bgColor = isExpired ? '#f8f9fa' : isCritical || isUrgent ? '#ffebee' : '#fff3e0';
  const iconEmoji = isExpired ? '🔴' : isCritical ? '🚨' : isUrgent ? '⚠️' : '🔔';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Customer License Expiry Alert</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
      background-color: #f4f4f4;
    }
    .container {
      background: white;
      border-radius: 8px;
      padding: 40px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header {
      text-align: center;
      border-bottom: 3px solid ${primaryColor};
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 { color: ${primaryColor}; margin: 0; font-size: 24px; }
    .icon { font-size: 48px; margin-bottom: 10px; }
    .urgency-badge {
      display: inline-block;
      background: ${primaryColor};
      color: white;
      padding: 6px 14px;
      border-radius: 20px;
      font-size: 13px;
      font-weight: 600;
      margin: 10px 0;
    }
    .countdown-box {
      background: ${bgColor};
      border: 2px solid ${primaryColor};
      border-radius: 8px;
      padding: 20px;
      text-align: center;
      margin: 20px 0;
    }
    .countdown-number {
      font-size: 56px;
      font-weight: bold;
      color: ${primaryColor};
      line-height: 1;
    }
    .countdown-label {
      font-size: 16px;
      color: #555;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .alert-box {
      background: ${bgColor};
      border-left: 4px solid ${primaryColor};
      padding: 15px;
      border-radius: 4px;
      margin: 20px 0;
    }
    .alert-box p { margin: 5px 0; color: ${isCritical ? '#c62828' : '#e65100'}; }
    .info-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    .info-table td { padding: 12px; border-bottom: 1px solid #eee; }
    .info-table td:first-child { font-weight: 600; color: #555; width: 40%; }
    .info-table tr:last-child td { border-bottom: none; }
    .footer {
      margin-top: 30px;
      padding-top: 20px;
      border-top: 1px solid #e0e0e0;
      text-align: center;
      color: #888;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="icon">${iconEmoji}</div>
      <h1>${isExpired ? 'EXPIRED' : isCritical ? 'CRITICAL' : isUrgent ? 'URGENT' : 'WARNING'}: Customer License ${isExpired ? 'Has Expired' : `Expiring ${isCritical ? 'Tomorrow' : 'Soon'}`}</h1>
      <span class="urgency-badge">${isExpired ? 'EXPIRED' : `${daysRemaining} ${daysRemaining === 1 ? 'DAY' : 'DAYS'} REMAINING`}</span>
    </div>

    <p>Hi <strong>${adminName}</strong>,</p>
    <p>${isExpired ? 'A customer license under your platform has <strong>expired</strong>. The customer has been notified.' : 'A customer license under your platform is about to expire. Please review and take action if needed.'}</p>

    <div class="countdown-box">
      <div class="countdown-number">${daysRemaining}</div>
      <div class="countdown-label">${daysRemaining === 1 ? 'DAY' : 'DAYS'} LEFT</div>
    </div>

    ${isExpired || isCritical || isUrgent ? `
    <div class="alert-box">
      <p><strong>${isExpired ? '🔴 License Expired' : `⚠️ ${isCritical ? 'IMMEDIATE' : 'URGENT'} Action Required!`}</strong></p>
      <p>${isExpired ? 'This customer\'s license has expired. They no longer have access to the product.' : `This customer's license expires ${isCritical ? '<strong>tomorrow</strong>' : `in <strong>${daysRemaining} days</strong>`}. Consider reaching out to them.`}</p>
    </div>
    ` : ''}

    <table class="info-table">
      <tr>
        <td>Customer Name</td>
        <td>${customerName}</td>
      </tr>
      <tr>
        <td>Customer Email</td>
        <td>${customerEmail}</td>
      </tr>
      <tr>
        <td>Product</td>
        <td>${productName}</td>
      </tr>
      <tr>
        <td>License Key</td>
        <td style="font-family: monospace;">${licenseKey}</td>
      </tr>
      <tr>
        <td>Expiry Date</td>
        <td style="color: ${primaryColor}; font-weight: 600;">${expiryDate}</td>
      </tr>
      <tr>
        <td>Days Remaining</td>
        <td style="color: ${primaryColor}; font-weight: 600;">${isExpired ? 'Expired' : `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'}`}</td>
      </tr>
    </table>

    <div class="footer">
      <p>This is an automated admin alert from your License Management System.</p>
      <p>&copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || 'Averlon'}. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `;
};