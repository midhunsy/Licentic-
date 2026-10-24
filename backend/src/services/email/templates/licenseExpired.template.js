export const getLicenseExpiredTemplate = ({
  userName,
  productName,
  licenseKey,
  expiredDate,
}) => {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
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
          box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        .header {
          background: linear-gradient(135deg, #dc3545 0%, #c82333 100%);
          color: white;
          padding: 30px;
          text-align: center;
        }
        .header h1 {
          margin: 0;
          font-size: 28px;
          font-weight: 600;
        }
        .header-icon {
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
        .message {
          font-size: 16px;
          color: #555;
          line-height: 1.8;
          margin-bottom: 25px;
        }
        .alert-box {
          background-color: #fff3cd;
          border-left: 4px solid #ffc107;
          padding: 20px;
          margin: 25px 0;
          border-radius: 4px;
        }
        .alert-box strong {
          color: #856404;
          display: block;
          margin-bottom: 10px;
          font-size: 16px;
        }
        .alert-box p {
          margin: 5px 0;
          color: #856404;
        }
        .license-details {
          background-color: #f8f9fa;
          border: 1px solid #dee2e6;
          border-radius: 6px;
          padding: 20px;
          margin: 25px 0;
        }
        .license-details h3 {
          margin-top: 0;
          color: #495057;
          font-size: 16px;
          border-bottom: 2px solid #dee2e6;
          padding-bottom: 10px;
          margin-bottom: 15px;
        }
        .detail-row {
          display: flex;
          justify-content: space-between;
          padding: 10px 0;
          border-bottom: 1px solid #e9ecef;
        }
        .detail-row:last-child {
          border-bottom: none;
        }
        .detail-label {
          font-weight: 600;
          color: #6c757d;
        }
        .detail-value {
          color: #333;
          font-weight: 500;
        }
        .expired-badge {
          background-color: #dc3545;
          color: white;
          padding: 4px 12px;
          border-radius: 12px;
          font-size: 12px;
          font-weight: 600;
        }
        .cta-section {
          text-align: center;
          margin: 30px 0;
        }
        .cta-button {
          display: inline-block;
          padding: 14px 32px;
          background: linear-gradient(135deg, #28a745 0%, #218838 100%);
          color: white;
          text-decoration: none;
          border-radius: 6px;
          font-weight: 600;
          font-size: 16px;
          transition: all 0.3s ease;
          box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        .cta-button:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 8px rgba(0,0,0,0.15);
        }
        .features-section {
          background-color: #e7f3ff;
          border-left: 4px solid #007bff;
          padding: 20px;
          margin: 25px 0;
          border-radius: 4px;
        }
        .features-section h3 {
          margin-top: 0;
          color: #004085;
          font-size: 16px;
        }
        .features-list {
          list-style: none;
          padding: 0;
          margin: 15px 0 0 0;
        }
        .features-list li {
          padding: 8px 0;
          color: #004085;
          position: relative;
          padding-left: 25px;
        }
        .features-list li:before {
          content: "✓";
          position: absolute;
          left: 0;
          color: #28a745;
          font-weight: bold;
          font-size: 18px;
        }
        .help-section {
          background-color: #f8f9fa;
          border-radius: 6px;
          padding: 20px;
          margin: 25px 0;
          text-align: center;
        }
        .help-section p {
          margin: 5px 0;
          color: #6c757d;
        }
        .help-section a {
          color: #007bff;
          text-decoration: none;
          font-weight: 600;
        }
        .footer {
          background-color: #f8f9fa;
          padding: 25px 30px;
          text-align: center;
          border-top: 1px solid #dee2e6;
        }
        .footer p {
          margin: 5px 0;
          color: #6c757d;
          font-size: 14px;
        }
        .footer a {
          color: #007bff;
          text-decoration: none;
        }
        @media only screen and (max-width: 600px) {
          .container {
            margin: 10px;
          }
          .content {
            padding: 25px 20px;
          }
          .header {
            padding: 25px 20px;
          }
          .detail-row {
            flex-direction: column;
          }
          .detail-value {
            margin-top: 5px;
          }
        }
      </style>
    </head>
    <body>
      <div class="container">
        <!-- Header -->
        <div class="header">
          <div class="header-icon">⏰</div>
          <h1>License Expired</h1>
        </div>

        <!-- Content -->
        <div class="content">
          <p class="greeting">Hello ${userName},</p>

          <p class="message">
            We wanted to inform you that your license for <strong>${productName}</strong> 
            has expired as of <strong>${expiredDate}</strong>.
          </p>

          <!-- Alert Box -->
          <div class="alert-box">
            <strong>⚠️ Important Notice</strong>
            <p>Your access to <strong>${productName}</strong> features has been suspended.</p>
            <p>To continue using our services without interruption, please renew your license.</p>
          </div>

          <!-- License Details -->
          <div class="license-details">
            <h3>License Information</h3>
            <div class="detail-row">
              <span class="detail-label">Product:</span>
              <span class="detail-value">${productName}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">License Key:</span>
              <span class="detail-value">${licenseKey}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Expiration Date:</span>
              <span class="detail-value">${expiredDate}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Status:</span>
              <span class="detail-value"><span class="expired-badge">EXPIRED</span></span>
            </div>
          </div>

          <!-- Features Section -->
          <div class="features-section">
            <h3>Why Renew Your License?</h3>
            <ul class="features-list">
              <li>Continue accessing all premium features</li>
              <li>Receive priority customer support</li>
              <li>Get the latest updates and improvements</li>
              <li>Maintain your data and settings</li>
              <li>Enjoy uninterrupted service</li>
            </ul>
          </div>

          <!-- Help Section -->
          <div class="help-section">
            <p>Need assistance with renewal?</p>
            <p>Contact our support team at <a href="mailto:support@lms.com">support@lms.com</a></p>
            <p>or call us at <strong>+1 (800) 123-4567</strong></p>
          </div>

          <p class="message">
            Thank you for being a valued customer. We look forward to continuing to serve you.
          </p>

          <p style="margin-top: 30px; color: #6c757d;">
            Best regards,<br>
            <strong>The Support Team</strong>
          </p>
        </div>

        <!-- Footer -->
        <div class="footer">
          <p>This is an automated notification from our License Management System.</p>
          <p>© ${new Date().getFullYear()} Averlon. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;
};