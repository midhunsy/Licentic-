export const getAllocationReceivedTemplate = ({
  userName,
  productName,
  licenseKey,
  expiryDate,
  allocatedBy,
  allocatorRole,
  units,
  recipientRole,
}) => {
  // Role-specific messaging
  const isCustomer = recipientRole === "customer";
  const canReallocate = ["distributor", "channel_partner"].includes(recipientRole);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>License Allocated Successfully</title>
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
      border-bottom: 3px solid #4CAF50;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #4CAF50;
      margin: 0;
      font-size: 28px;
    }
    .icon {
      font-size: 48px;
      margin-bottom: 10px;
    }
    .badge {
      display: inline-block;
      background: #4CAF50;
      color: white;
      padding: 6px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
      margin: 10px 0;
      text-transform: uppercase;
    }
    .content {
      margin: 20px 0;
    }
    .license-box {
      background: #f8f9fa;
      border-left: 4px solid #4CAF50;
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
      border: 1px dashed #4CAF50;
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
    .cta-button {
      display: inline-block;
      background: #4CAF50;
      color: white !important;
      padding: 14px 30px;
      text-decoration: none;
      border-radius: 5px;
      margin: 20px 0;
      font-weight: 600;
      text-align: center;
    }
    .cta-button:hover {
      background: #45a049;
    }
    .action-box {
      background: #e8f5e9;
      padding: 20px;
      border-radius: 8px;
      margin: 20px 0;
    }
    .action-box h3 {
      color: #2e7d32;
      margin-top: 0;
    }
    .action-box ul {
      margin: 10px 0;
      padding-left: 20px;
    }
    .action-box li {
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
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="icon">🎉</div>
      <h1>License Allocated Successfully!</h1>
      <span class="badge">${units} ${units === 1 ? 'Unit' : 'Units'} Received</span>
    </div>

    <div class="content">
      <p>Hi <strong>${userName}</strong>,</p>
      
      <p>Great news! You've been allocated ${units} ${units === 1 ? 'license' : 'licenses'} for <strong>${productName}</strong> by ${allocatedBy} (${allocatorRole}).</p>

      <div class="license-box">
        <h3>📋 License Details</h3>
        
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 10px;">
        <tr>
          <td style="padding: 8px 0; font-weight: 600; color: #555; width: 40%;">
            Product:
          </td>
          <td style="padding: 8px 0; color: #2c3e50; width: 60%;">
            ${productName}
          </td>
        </tr>

        <tr>
          <td style="padding: 8px 0; font-weight: 600; color: #555;">
            Units Allocated:
          </td>
          <td style="padding: 8px 0; color: #2c3e50;">
            ${units}
          </td>
        </tr>

        <tr>
          <td style="padding: 8px 0; font-weight: 600; color: #555;">
            Allocated By:
          </td>
          <td style="padding: 8px 0; color: #2c3e50;">
            ${allocatedBy}
          </td>
        </tr>

        <tr>
          <td style="padding: 8px 0; font-weight: 600; color: #555;">
            Valid Until:
          </td>
          <td style="padding: 8px 0; color: #2c3e50;">
            ${expiryDate}
          </td>
        </tr>
      </table>

        ${isCustomer ? `
        <h3 style="margin-top: 20px; margin-bottom: 10px;">License Key:</h3>
        <div class="license-key">${licenseKey}</div>
        <p style="font-size: 12px; color: #666; margin-top: 10px;">
          ⚠️ Keep this key safe and secure. You'll need it to activate your product.
        </p>
        ` : ''}
      </div>

      ${canReallocate ? `
      <div class="action-box">
        <h3>✨ What's Next?</h3>
        <ul>
          <li>You can now allocate these licenses to your ${recipientRole === 'distributor' ? 'channel partners or customers' : 'customers'}</li>
          <li>Manage your allocations from the dashboard</li>
          <li>Track usage and remaining units in real-time</li>
          ${recipientRole === 'distributor' ? '<li>Monitor your distribution network</li>' : ''}
        </ul>
      </div>
      ` : `
      <div class="action-box">
        <h3>✨ Getting Started</h3>
        <ul>
          <li>Use your license key to activate the product</li>
          <li>Access all features included in your plan</li>
          <li>View your license details in the dashboard</li>
          <li>Contact support if you need any assistance</li>
        </ul>
      </div>
      `}

      <div class="support">
        <p style="margin: 5px 0;"><strong>Need Help?</strong></p>
        <p style="margin: 5px 0; font-size: 14px;">
          Contact our support team at
          <a href="mailto:${process.env.SUPPORT_EMAIL || 'info@averlonworld.com'}" style="color: #4CAF50;">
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