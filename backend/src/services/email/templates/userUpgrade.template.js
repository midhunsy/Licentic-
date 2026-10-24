/**
 * User Limit Upgrade Email Template
 * Sent when a customer upgrades their user limit
 */

export const getUserUpgradeTemplate = ({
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
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
          background-color: #f4f4f4;
        }
        .container {
          max-width: 600px;
          margin: 20px auto;
          background-color: #ffffff;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        }
        .header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 40px 30px;
          text-align: center;
        }
        .header h1 {
          margin: 0;
          font-size: 28px;
          font-weight: 600;
        }
        .header .icon {
          font-size: 48px;
          margin-bottom: 10px;
        }
        .content {
          padding: 40px 30px;
        }
        .greeting {
          font-size: 18px;
          color: #333;
          margin-bottom: 20px;
        }
        .upgrade-summary {
          background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
          border-radius: 8px;
          padding: 25px;
          margin: 25px 0;
          text-align: center;
        }
        .upgrade-comparison {
          display: flex;
          justify-content: space-around;
          align-items: center;
          margin: 20px 0;
        }
        .upgrade-box {
          text-align: center;
          flex: 1;
        }
        .upgrade-box .label {
          font-size: 12px;
          color: #666;
          text-transform: uppercase;
          letter-spacing: 1px;
          margin-bottom: 5px;
        }
        .upgrade-box .value {
          font-size: 32px;
          font-weight: 700;
          color: #667eea;
        }
        .upgrade-box.old .value {
          color: #999;
          text-decoration: line-through;
        }
        .arrow {
          font-size: 24px;
          color: #667eea;
          margin: 0 10px;
        }
        .new-badge {
          display: inline-block;
          background-color: #10b981;
          color: white;
          padding: 4px 12px;
          border-radius: 12px;
          font-size: 12px;
          font-weight: 600;
          margin-left: 10px;
        }
        .info-box {
          background-color: #f8fafc;
          border-left: 4px solid #667eea;
          padding: 20px;
          margin: 20px 0;
          border-radius: 4px;
        }
        .info-row {
          display: flex;
          justify-content: space-between;
          padding: 10px 0;
          border-bottom: 1px solid #e2e8f0;
        }
        .info-row:last-child {
          border-bottom: none;
        }
        .info-label {
          color: #64748b;
          font-weight: 500;
        }
        .info-value {
          color: #1e293b;
          font-weight: 600;
          text-align: right;
        }
        .highlight {
          background-color: #fef3c7;
          padding: 2px 6px;
          border-radius: 3px;
          font-weight: 600;
        }
        .button {
          display: inline-block;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 14px 32px;
          text-decoration: none;
          border-radius: 6px;
          font-weight: 600;
          margin: 20px 0;
          text-align: center;
        }
        .button:hover {
          opacity: 0.9;
        }
        .features-list {
          background-color: #f0fdf4;
          border-radius: 8px;
          padding: 20px;
          margin: 20px 0;
        }
        .features-list h3 {
          color: #15803d;
          margin-top: 0;
          display: flex;
          align-items: center;
        }
        .features-list ul {
          margin: 10px 0;
          padding-left: 20px;
        }
        .features-list li {
          color: #166534;
          margin: 8px 0;
        }
        .footer {
          background-color: #f8fafc;
          padding: 30px;
          text-align: center;
          color: #64748b;
          font-size: 14px;
          border-top: 1px solid #e2e8f0;
        }
        .footer a {
          color: #667eea;
          text-decoration: none;
        }
        @media only screen and (max-width: 600px) {
          .container {
            margin: 0;
            border-radius: 0;
          }
          .content {
            padding: 20px;
          }
          .upgrade-comparison {
            flex-direction: column;
          }
          .arrow {
            transform: rotate(90deg);
            margin: 10px 0;
          }
        }
      </style>
    </head>
    <body>
      <div class="container">
        <!-- Header -->
        <div class="header">
          <div class="icon">📈</div>
          <h1>User Limit Upgraded!</h1>
        </div>

        <!-- Content -->
        <div class="content">
          <p class="greeting">Hi ${userName},</p>
          
          <p>
            Great news! Your user limit for <strong>${productName}</strong> has been 
            successfully upgraded. You can now add more team members to your account.
          </p>

          <!-- Upgrade Summary -->
          <div class="upgrade-summary">
            <div class="upgrade-comparison">
              <div class="upgrade-box old">
                <div class="label">Previous Limit</div>
                <div class="value">${oldUserLimit}</div>
                <div style="color: #999; font-size: 14px;">users</div>
              </div>
              
              <div class="arrow">→</div>
              
              <div class="upgrade-box">
                <div class="label">New Limit</div>
                <div class="value">${newUserLimit}</div>
                <div style="color: #667eea; font-size: 14px; font-weight: 600;">users</div>
              </div>
            </div>
            
            <p style="margin: 20px 0 0 0; color: #10b981; font-size: 18px; font-weight: 600;">
              🎉 +${additionalUsers} additional user${additionalUsers > 1 ? 's' : ''} added!
            </p>
          </div>

          <!-- License Details -->
          <div class="info-box">
            <div class="info-row">
              <span class="info-label">📋 License Key:</span>
              <span class="info-value">${licenseKey}</span>
            </div>
            <div class="info-row">
              <span class="info-label">📦 Product:</span>
              <span class="info-value">${productName}</span>
            </div>
            <div class="info-row">
              <span class="info-label">👥 User Limit:</span>
              <span class="info-value">${newUserLimit} users <span class="new-badge">NEW</span></span>
            </div>
            <div class="info-row">
              <span class="info-label">📅 Valid Until:</span>
              <span class="info-value">${expiryDate}</span>
            </div>
            <div class="info-row">
              <span class="info-label">💰 Amount Paid:</span>
              <span class="info-value">₹${amountPaid}</span>
            </div>
            <div class="info-row">
              <span class="info-label">🧾 Transaction ID:</span>
              <span class="info-value" style="font-size: 12px;">${transactionId}</span>
            </div>
          </div>

          <!-- What's Next -->
          <div class="features-list">
            <h3>✨ What You Can Do Now:</h3>
            <ul>
              <li>Invite up to ${newUserLimit} team members to your account</li>
              <li>Manage user permissions and roles from your dashboard</li>
              <li>Collaborate more effectively with your expanded team</li>
              <li>Track usage and monitor team activity</li>
            </ul>
          </div>

          <p>
            Your upgrade is effective immediately. You can start inviting additional 
            users to your account right away from your dashboard.
          </p>

          ${invoiceUrl ? `
          <center>
            <a href="${invoiceUrl}" class="button">Download Invoice</a>
          </center>
          ` : ''}

          <p style="margin-top: 30px;">
            If you have any questions or need assistance with adding users to your account, 
            our support team is here to help.
          </p>

          <p>
            Best regards,<br>
            <strong>The Support Team</strong>
          </p>
        </div>

        <!-- Footer -->
        <div class="footer">
          <p>
            <strong>Need help?</strong><br>
            Contact us at <a href="mailto:support@example.com">support@example.com</a>
          </p>
          <p style="margin-top: 20px; font-size: 12px; color: #94a3b8;">
            This is an automated email. Please do not reply directly to this message.
          </p>
        </div>
      </div>
    </body>
    </html>
  `;
};