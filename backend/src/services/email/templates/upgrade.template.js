export const getUpgradeTemplate = ({
  userName,
  productName,
  licenseKey,
  expiryDate,
  creditApplied = 0,
}) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>License Upgraded</title>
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
      border-bottom: 3px solid #2196F3;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #2196F3;
      margin: 0;
      font-size: 28px;
    }
    .icon {
      font-size: 48px;
      margin-bottom: 10px;
    }
    .content {
      margin: 20px 0;
    }
    .upgrade-badge {
      display: inline-block;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 8px 16px;
      border-radius: 20px;
      font-size: 14px;
      font-weight: 600;
      margin: 10px 0;
    }
    .license-box {
      background: #f8f9fa;
      border-left: 4px solid #2196F3;
      padding: 20px;
      margin: 25px 0;
      border-radius: 4px;
    }
    .license-box h3 {
      margin-top: 0;
      color: #2c3e50;
      font-size: 16px;
    }
    .license-key {
      font-family: 'Courier New', monospace;
      font-size: 18px;
      font-weight: bold;
      color: #2c3e50;
      background: white;
      padding: 12px;
      border-radius: 4px;
      border: 1px dashed #2196F3;
      text-align: center;
      margin: 10px 0;
      letter-spacing: 1px;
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
    .savings-box {
      background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);
      color: white;
      padding: 20px;
      border-radius: 8px;
      text-align: center;
      margin: 20px 0;
    }
    .savings-amount {
      font-size: 32px;
      font-weight: bold;
      margin: 10px 0;
    }
    .cta-button {
      display: inline-block;
      background: #2196F3;
      color: white !important;
      padding: 14px 30px;
      text-decoration: none;
      border-radius: 5px;
      margin: 20px 0;
      font-weight: 600;
      text-align: center;
    }
    .cta-button:hover {
      background: #1976D2;
    }
    .features-box {
      background: #e8f5e9;
      padding: 20px;
      border-radius: 8px;
      margin: 20px 0;
    }
    .features-box h3 {
      color: #2e7d32;
      margin-top: 0;
    }
    .features-box ul {
      margin: 10px 0;
      padding-left: 20px;
    }
    .features-box li {
      margin: 8px 0;
      color: #1b5e20;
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
      background: #e3f2fd;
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
      .license-key {
        font-size: 14px;
      }
      .savings-amount {
        font-size: 24px;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="icon">🎉</div>
      <h1>Your License Has Been Upgraded!</h1>
      <span class="upgrade-badge">⬆️ UPGRADE SUCCESSFUL</span>
    </div>

    <div class="content">
      <p>Hi <strong>${userName}</strong>,</p>
      
      <p>Congratulations! You've successfully upgraded to <strong>${productName}</strong>. Your new license is now active and ready to use.</p>

      ${creditApplied > 0 ? `
      <div class="savings-box">
        <div>💰 You Saved</div>
        <div class="savings-amount">₹${creditApplied.toFixed(2)}</div>
        <div>on this upgrade with pro-rated credit from your previous plan!</div>
      </div>
      ` : ''}

      <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8f9fa; border-left:4px solid #2196F3; padding:20px; margin:25px 0; border-radius:4px;">
        <tr>
          <td colspan="2" style="font-size:16px; font-weight:600; color:#2c3e50; padding-bottom:15px;">
            Your New License Details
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
            Valid Until:
          </td>
          <td style="padding:10px 0; color:#2c3e50;">
            ${expiryDate}
          </td>
        </tr>

        <tr>
          <td colspan="2" style="padding-top:20px; font-weight:600; color:#2c3e50;">
            License Key:
          </td>
        </tr>

        <tr>
          <td colspan="2" align="center" style="
            font-family: 'Courier New', monospace;
            font-size:18px;
            font-weight:bold;
            color:#2c3e50;
            background:#ffffff;
            padding:12px;
            border:1px dashed #2196F3;
            letter-spacing:1px;
            margin-top:10px;
          ">
            ${licenseKey}
          </td>
        </tr>

        <tr>
          <td colspan="2" style="padding-top:10px; font-size:12px; color:#666;">
            ⚠️ This is your new license key. Your old license has been deactivated.
          </td>
        </tr>
      </table>

      <div class="features-box">
        <h3>✨ What's New in Your Upgraded Plan?</h3>
        <ul>
          <li>Enhanced features and capabilities</li>
          <li>Increased usage limits</li>
          <li>Priority support access</li>
          <li>Advanced analytics and reporting</li>
        </ul>
      </div>

      <div class="support">
        <p style="margin: 5px 0;"><strong>Need Help Getting Started?</strong></p>
        <p style="margin: 5px 0; font-size: 14px;">
          Our team is here to help! Contact us at 
          <a href="mailto:${process.env.SUPPORT_EMAIL || 'info@averlonworld.com'}" style="color: #2196F3;">
            ${process.env.SUPPORT_EMAIL || 'info@averlonworld.com'}
          </a>
        </p>
      </div>
    </div>

    <div class="footer">
      <p>This is an automated message. Please do not reply to this email.</p>
      <p>&copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || 'Averlon'}. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `;
};