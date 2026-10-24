// ============================================================================
// TEMPLATE 1: MANUAL RENEWAL SUCCESS
// Triggered when: User manually renews and payment is successful
// ============================================================================
export const getManualRenewalSuccessTemplate = ({
  userName,
  productName,
  licenseType,
  licenseKey,
  oldExpiryDate,
  newExpiryDate,
  amountPaid,
  billingCycle,
  transactionId,
  invoiceUrl,
}) => {
  const primaryColor = '#10b981';
  const bgColor = '#d1fae5';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Renewal Successful</title>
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
      animation: scaleIn 0.5s ease-out;
    }
    .content {
      margin: 20px 0;
    }
    @keyframes scaleIn {
      from { transform: scale(0); }
      to { transform: scale(1); }
    }
    .success-badge {
      display: inline-block;
      background: white;
      color: ${primaryColor};
      padding: 10px 24px;
      border-radius: 25px;
      font-size: 16px;
      font-weight: 700;
      margin-top: 15px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    .content {
      padding: 40px 30px;
    }
    .greeting {
      font-size: 18px;
      margin-bottom: 20px;
      color: #2c3e50;
    }
    .message {
      font-size: 16px;
      color: #555;
      margin-bottom: 30px;
      line-height: 1.8;
    }
    .info-box {
      background: #f8fafb;
      border: 2px solid ${bgColor};
      border-radius: 10px;
      padding: 25px;
      margin: 25px 0;
    }
    .info-box h3 {
      margin-top: 0;
      margin-bottom: 20px;
      color: #2c3e50;
      font-size: 18px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      padding: 12px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    .info-row:last-child {
      border-bottom: none;
    }
    .info-label {
      font-weight: 600;
      color: #6b7280;
      font-size: 14px;
    }
    .info-value {
      color: #111827;
      font-weight: 500;
      text-align: right;
      font-size: 14px;
    }
    .license-key {
      font-family: 'Courier New', monospace;
      background: #f3f4f6;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 13px;
    }
    .highlight-box {
      background: ${bgColor};
      border-left: 4px solid ${primaryColor};
      padding: 20px;
      margin: 25px 0;
      border-radius: 6px;
    }
    .highlight-box strong {
      color: #065f46;
      font-size: 16px;
    }
    .cta-section {
      text-align: center;
      margin: 35px 0;
    }
    .cta-button {
      display: inline-block;
      background: ${primaryColor};
      color: white !important;
      padding: 14px 32px;
      text-decoration: none;
      border-radius: 8px;
      margin: 8px 5px;
      font-weight: 600;
      font-size: 15px;
      box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
      transition: all 0.3s ease;
    }
    .cta-button:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(16, 185, 129, 0.4);
    }
    .cta-button.secondary {
      background: #6366f1;
      box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
    }
    .transaction-box {
      background: #fef3c7;
      border: 1px solid #fbbf24;
      padding: 15px;
      border-radius: 6px;
      text-align: center;
      margin: 20px 0;
    }
    .transaction-box strong {
      color: #92400e;
      font-size: 14px;
    }
    .tip-box {
      background: #e0e7ff;
      border-left: 4px solid #6366f1;
      padding: 20px;
      border-radius: 6px;
      margin: 25px 0;
    }
    .tip-box p {
      margin: 5px 0;
      color: #3730a3;
      font-size: 14px;
    }
    .footer {
      background: #f9fafb;
      padding: 30px;
      text-align: center;
      border-top: 1px solid #e5e7eb;
    }
    .footer p {
      margin: 8px 0;
      color: #6b7280;
      font-size: 13px;
    }
    @media only screen and (max-width: 600px) {
      body { padding: 10px; }
      .content { padding: 25px 20px; }
      .header { padding: 30px 20px; }
      .header h1 { font-size: 24px; }
      .icon { font-size: 48px; }
      .info-row { flex-direction: column; gap: 5px; }
      .info-value { text-align: left; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="icon">🎉</div>
      <h1>Renewal Successful!</h1>
      <div class="success-badge">✓ License Activated</div>
    </div>

    <div class="content">
      <p class="greeting">Hi <strong>${userName}</strong>,</p>
      
      <p class="message">
        Great news! Your <strong>${productName}</strong> license has been successfully renewed. 
        Thank you for your continued trust in our services. Your license is now active and ready to use!
      </p>

      <div class="info-box">
        <h3>📋 Renewal Details</h3>
        
        <div class="info-row">
          <span class="info-label">Product</span>
          <span class="info-value">${productName}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">License Type</span>
          <span class="info-value">${licenseType}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">License Key</span>
          <span class="info-value"><span class="license-key">${licenseKey}</span></span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Billing Cycle</span>
          <span class="info-value">${billingCycle.charAt(0).toUpperCase() + billingCycle.slice(1)}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Previous Expiry</span>
          <span class="info-value">${new Date(oldExpiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">New Expiry Date</span>
          <span class="info-value" style="color: ${primaryColor}; font-weight: 700;">${new Date(newExpiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Amount Paid</span>
          <span class="info-value" style="font-size: 16px; font-weight: 700;">₹${amountPaid}</span>
        </div>
      </div>

      <div class="transaction-box">
        <strong>📝 Transaction ID:</strong> ${transactionId}
      </div>

      <div class="cta-section">
        <a href="${invoiceUrl || '#'}" class="cta-button">📄 Download Invoice</a>
      </div>

      <div class="tip-box">
        <p><strong>💡 Pro Tip:</strong> Enable Auto-Renewal to never worry about license expiration again!</p>
      </div>
    </div>

    <div class="footer">
      <p><strong>Need help?</strong> Contact us at ${process.env.SUPPORT_EMAIL || 'support@lms.com'}</p>
      <p>&copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || 'Averlon'}. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `;
};

// ============================================================================
// TEMPLATE 2: AUTO-RENEWAL REMINDER (3 days before)
// Triggered when: License with auto-renew enabled is 3 days from expiry
// ============================================================================
export const getAutoRenewalReminderTemplate = ({
  userName,
  productName,
  licenseType,
  licenseKey,
  expiryDate,
  renewalDate,
  estimatedAmount,
  billingCycle,
  paymentMethod,
}) => {
  const primaryColor = '#f59e0b';
  const bgColor = '#fef3c7';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Auto-Renewal Scheduled</title>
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
      margin: 0;
      font-size: 28px;
      font-weight: 700;
    }
    .icon {
      font-size: 64px;
      margin-bottom: 15px;
      animation: bell 1s ease-in-out infinite;
    }
    @keyframes bell {
      0%, 100% { transform: rotate(0deg); }
      25% { transform: rotate(15deg); }
      75% { transform: rotate(-15deg); }
    }
    .reminder-badge {
      display: inline-block;
      background: white;
      color: ${primaryColor};
      padding: 10px 24px;
      border-radius: 25px;
      font-size: 16px;
      font-weight: 700;
      margin-top: 15px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    .content {
      padding: 40px 30px;
    }
    .greeting {
      font-size: 18px;
      margin-bottom: 20px;
      color: #2c3e50;
    }
    .message {
      font-size: 16px;
      color: #555;
      margin-bottom: 30px;
      line-height: 1.8;
    }
    .info-box {
      background: #f8fafb;
      border: 2px solid ${bgColor};
      border-radius: 10px;
      padding: 25px;
      margin: 25px 0;
    }
    .info-box h3 {
      margin-top: 0;
      margin-bottom: 20px;
      color: #2c3e50;
      font-size: 18px;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      padding: 12px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    .info-row:last-child {
      border-bottom: none;
    }
    .info-label {
      font-weight: 600;
      color: #6b7280;
      font-size: 14px;
    }
    .info-value {
      color: #111827;
      font-weight: 500;
      text-align: right;
      font-size: 14px;
    }
    .license-key {
      font-family: 'Courier New', monospace;
      background: #f3f4f6;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 13px;
    }
    .warning-box {
      background: ${bgColor};
      border: 2px solid ${primaryColor};
      padding: 20px;
      margin: 25px 0;
      border-radius: 8px;
      text-align: center;
    }
    .warning-box p {
      margin: 5px 0;
      color: #92400e;
      font-size: 15px;
    }
    .warning-box strong {
      font-size: 17px;
      color: #78350f;
    }
    .payment-info {
      background: #e0e7ff;
      border-left: 4px solid #6366f1;
      padding: 20px;
      border-radius: 6px;
      margin: 25px 0;
    }
    .payment-info p {
      margin: 5px 0;
      color: #3730a3;
      font-size: 14px;
    }
    .cta-section {
      text-align: center;
      margin: 35px 0;
    }
    .cta-button {
      display: inline-block;
      background: ${primaryColor};
      color: white !important;
      padding: 14px 32px;
      text-decoration: none;
      border-radius: 8px;
      margin: 8px 5px;
      font-weight: 600;
      font-size: 15px;
      box-shadow: 0 4px 12px rgba(245, 158, 11, 0.3);
      transition: all 0.3s ease;
    }
    .cta-button:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(245, 158, 11, 0.4);
    }
    .cta-button.secondary {
      background: #6b7280;
      box-shadow: 0 4px 12px rgba(107, 114, 128, 0.3);
    }
    .footer {
      background: #f9fafb;
      padding: 30px;
      text-align: center;
      border-top: 1px solid #e5e7eb;
    }
    .footer p {
      margin: 8px 0;
      color: #6b7280;
      font-size: 13px;
    }
    @media only screen and (max-width: 600px) {
      body { padding: 10px; }
      .content { padding: 25px 20px; }
      .header { padding: 30px 20px; }
      .header h1 { font-size: 24px; }
      .icon { font-size: 48px; }
      .info-row { flex-direction: column; gap: 5px; }
      .info-value { text-align: left; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="icon">🔔</div>
      <h1>Auto-Renewal Scheduled</h1>
      <div class="reminder-badge">⏰ Renewal in 3 Days</div>
    </div>

    <div class="content">
      <p class="greeting">Hi <strong>${userName}</strong>,</p>
      
      <p class="message">
        This is a friendly reminder that your <strong>${productName}</strong> license has auto-renewal enabled 
        and will be automatically renewed on <strong>${new Date(renewalDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</strong>.
      </p>

      <div class="info-box">
        <h3>🔄 Auto-Renewal Details</h3>
        
        <div class="info-row">
          <span class="info-label">Product</span>
          <span class="info-value">${productName}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">License Type</span>
          <span class="info-value">${licenseType}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">License Key</span>
          <span class="info-value"><span class="license-key">${licenseKey}</span></span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Current Expiry</span>
          <span class="info-value">${new Date(expiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Scheduled Renewal</span>
          <span class="info-value" style="color: ${primaryColor}; font-weight: 700;">${new Date(renewalDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Billing Cycle</span>
          <span class="info-value">${billingCycle.charAt(0).toUpperCase() + billingCycle.slice(1)}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Payment Method</span>
          <span class="info-value">${paymentMethod}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Amount to be Charged</span>
          <span class="info-value" style="font-size: 16px; font-weight: 700;">₹${estimatedAmount}</span>
        </div>
      </div>

      <div class="warning-box">
        <p><strong>⚠️ Important Reminder</strong></p>
        <p>Please ensure your payment method has sufficient funds for the automatic renewal.</p>
      </div>

      <div class="payment-info">
        <p><strong>💳 Payment will be charged to:</strong></p>
        <p style="font-size: 16px; margin-top: 10px; font-weight: 600;">${paymentMethod}</p>
      </div>

      <div class="cta-section">
        <a href="${process.env.DASHBOARD_URL || '#'}/licenses/${licenseKey}" class="cta-button">📋 View License Details</a>
        <a href="${process.env.DASHBOARD_URL || '#'}/licenses/${licenseKey}/auto-renew" class="cta-button secondary">⚙️ Manage Auto-Renewal</a>
      </div>

      <p style="margin-top: 30px; font-size: 14px; color: #6b7280; text-align: center;">
        <strong>Don't want auto-renewal?</strong> You can disable it anytime from your dashboard before the renewal date.
      </p>
    </div>

    <div class="footer">
      <p><strong>Questions?</strong> Contact us at ${process.env.SUPPORT_EMAIL || 'support@lms.com'}</p>
      <p>&copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || 'Averlon'}. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `;
};

// ============================================================================
// TEMPLATE 3: AUTO-RENEWAL SUCCESS
// Triggered when: Auto-renewal payment is processed successfully
// ============================================================================
export const getAutoRenewalSuccessTemplate = ({
  userName,
  productName,
  licenseType,
  licenseKey,
  oldExpiryDate,
  newExpiryDate,
  amountCharged,
  billingCycle,
  transactionId,
  paymentMethod,
  invoiceUrl,
}) => {
  const primaryColor = '#10b981';
  const bgColor = '#d1fae5';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Auto-Renewal Successful</title>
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
      margin: 0;
      font-size: 28px;
      font-weight: 700;
    }
    .header-subtitle {
      margin: 10px 0 0 0;
      font-size: 15px;
      opacity: 0.95;
    }
    .icon {
      font-size: 64px;
      margin-bottom: 15px;
      animation: checkmark 0.6s ease-out;
    }
    @keyframes checkmark {
      0% { transform: scale(0) rotate(0deg); }
      50% { transform: scale(1.2) rotate(180deg); }
      100% { transform: scale(1) rotate(360deg); }
    }
    .success-badge {
      display: inline-block;
      background: white;
      color: ${primaryColor};
      padding: 10px 24px;
      border-radius: 25px;
      font-size: 18px;
      font-weight: 700;
      margin-top: 15px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    .content {
      padding: 40px 30px;
    }
    .greeting {
      font-size: 18px;
      margin-bottom: 20px;
      color: #2c3e50;
    }
    .message {
      font-size: 16px;
      color: #555;
      margin-bottom: 30px;
      line-height: 1.8;
    }
    .info-box {
      background: #f8fafb;
      border: 2px solid ${bgColor};
      border-radius: 10px;
      padding: 25px;
      margin: 25px 0;
    }
    .info-box h3 {
      margin-top: 0;
      margin-bottom: 20px;
      color: #2c3e50;
      font-size: 18px;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      padding: 12px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    .info-row:last-child {
      border-bottom: none;
    }
    .info-label {
      font-weight: 600;
      color: #6b7280;
      font-size: 14px;
    }
    .info-value {
      color: #111827;
      font-weight: 500;
      text-align: right;
      font-size: 14px;
    }
    .license-key {
      font-family: 'Courier New', monospace;
      background: #f3f4f6;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 13px;
    }
    .highlight-box {
      background: ${bgColor};
      border-left: 4px solid ${primaryColor};
      padding: 20px;
      margin: 25px 0;
      border-radius: 6px;
    }
    .highlight-box p {
      margin: 5px 0;
      color: #065f46;
      font-size: 15px;
    }
    .highlight-box strong {
      color: #064e3b;
      font-size: 16px;
    }
    .next-renewal-box {
      background: #e0e7ff;
      border: 2px solid #6366f1;
      padding: 20px;
      border-radius: 8px;
      margin: 25px 0;
      text-align: center;
    }
    .next-renewal-box p {
      margin: 5px 0;
      color: #3730a3;
    }
    .next-renewal-box strong {
      font-size: 18px;
      color: #312e81;
    }
    .cta-section {
      text-align: center;
      margin: 35px 0;
    }
    .cta-button {
      display: inline-block;
      background: ${primaryColor};
      color: white !important;
      padding: 14px 32px;
      text-decoration: none;
      border-radius: 8px;
      margin: 8px 5px;
      font-weight: 600;
      font-size: 15px;
      box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
      transition: all 0.3s ease;
    }
    .cta-button:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(16, 185, 129, 0.4);
    }
    .cta-button.secondary {
      background: #6366f1;
      box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
    }
    .transaction-box {
      background: #fef3c7;
      border: 1px solid #fbbf24;
      padding: 15px;
      border-radius: 6px;
      text-align: center;
      margin: 20px 0;
    }
    .transaction-box strong {
      color: #92400e;
      font-size: 14px;
    }
    .footer {
      background: #f9fafb;
      padding: 30px;
      text-align: center;
      border-top: 1px solid #e5e7eb;
    }
    .footer p {
      margin: 8px 0;
      color: #6b7280;
      font-size: 13px;
    }
    @media only screen and (max-width: 600px) {
      body { padding: 10px; }
      .content { padding: 25px 20px; }
      .header { padding: 30px 20px; }
      .header h1 { font-size: 24px; }
      .icon { font-size: 48px; }
      .info-row { flex-direction: column; gap: 5px; }
      .info-value { text-align: left; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="icon">✅</div>
      <h1>Auto-Renewal Successful!</h1>
      <p class="header-subtitle">Your license has been automatically renewed</p>
      <div class="success-badge">🔄 Renewed Automatically</div>
    </div>

    <div class="content">
      <p class="greeting">Hi <strong>${userName}</strong>,</p>
      
      <p class="message">
        Great news! Your <strong>${productName}</strong> license has been automatically renewed. 
        Your payment was processed successfully and your license has been extended. 
        Thank you for staying with us!
      </p>

      <div class="highlight-box">
        <p><strong>✨ Hassle-Free Renewal!</strong></p>
        <p>Your license was automatically renewed without any interruption to your service.</p>
      </div>

      <div class="info-box">
        <h3>📋 Renewal Details</h3>
        
        <div class="info-row">
          <span class="info-label">Product</span>
          <span class="info-value">${productName}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">License Type</span>
          <span class="info-value">${licenseType}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">License Key</span>
          <span class="info-value"><span class="license-key">${licenseKey}</span></span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Billing Cycle</span>
          <span class="info-value">${billingCycle.charAt(0).toUpperCase() + billingCycle.slice(1)}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Previous Expiry</span>
          <span class="info-value">${new Date(oldExpiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">New Expiry Date</span>
          <span class="info-value" style="color: ${primaryColor}; font-weight: 700;">${new Date(newExpiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Payment Method</span>
          <span class="info-value">${paymentMethod}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Amount Charged</span>
          <span class="info-value" style="font-size: 16px; font-weight: 700;">₹${amountCharged}</span>
        </div>
      </div>

      <div class="transaction-box">
        <strong>📝 Transaction ID:</strong> ${transactionId}
      </div>

      <div class="next-renewal-box">
        <p><strong>🔄 Next Auto-Renewal</strong></p>
        <p style="font-size: 16px; margin-top: 10px; font-weight: 600;">
          ${new Date(newExpiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
        <p style="margin-top: 10px; font-size: 14px;">
          Your license will automatically renew again 3 days before expiry
        </p>
      </div>

      <div class="cta-section">
        <a href="${invoiceUrl || '#'}" class="cta-button">📄 Download Invoice</a>
      </div>

      <div style="background: #f3f4f6; padding: 20px; border-radius: 6px; margin: 25px 0;">
        <p style="margin: 5px 0; color: #6b7280; font-size: 14px; text-align: center;">
          <strong>Want to manage your auto-renewal settings?</strong>
        </p>
      </div>
    </div>

    <div class="footer">
      <p><strong>Need help?</strong> Contact us at ${process.env.SUPPORT_EMAIL || 'support@lms.com'}</p>
      <p>&copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || 'Averlon'}. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `;
};


// ============================================================================
// TEMPLATE 4: AUTO-RENEWAL FAILED
// Triggered when: Auto-renewal payment fails
// ============================================================================
export const getAutoRenewalFailedTemplate = ({
  userName,
  productName,
  licenseType,
  licenseKey,
  expiryDate,
  failureReason,
  amountDue,
  billingCycle,
  paymentMethod,
  retryDate,
}) => {
  const primaryColor = '#ef4444';
  const bgColor = '#fee2e2';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Auto-Renewal Failed</title>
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
      overflow: hidden;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header {
      background: linear-gradient(135deg, ${primaryColor} 0%, #dc2626 100%);
      color: white;
      padding: 40px 30px;
      text-align: center;
    }
    .header h1 {
      margin: 0;
      font-size: 28px;
      font-weight: 700;
    }
    .header-subtitle {
      margin: 10px 0 0 0;
      font-size: 15px;
      opacity: 0.95;
    }
    .icon {
      font-size: 64px;
      margin-bottom: 15px;
      animation: shake 0.5s ease-in-out;
    }
    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      25% { transform: translateX(-10px); }
      75% { transform: translateX(10px); }
    }
    .alert-badge {
      display: inline-block;
      background: white;
      color: grey;
      padding: 10px 24px;
      border-radius: 25px;
      font-size: 16px;
      font-weight: 700;
      margin-top: 15px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.15);
    }
    .content {
      padding: 40px 30px;
    }
    .greeting {
      font-size: 18px;
      margin-bottom: 20px;
      color: #2c3e50;
    }
    .message {
      font-size: 16px;
      color: #555;
      margin-bottom: 30px;
      line-height: 1.8;
    }
    .error-box {
      background: ${bgColor};
      border: 2px solid ${primaryColor};
      border-radius: 8px;
      padding: 20px;
      margin: 25px 0;
    }
    .error-box p {
      margin: 5px 0;
      color: #991b1b;
      font-size: 15px;
    }
    .error-box strong {
      color: #7f1d1d;
      font-size: 16px;
    }
    .info-box {
      background: #f8fafb;
      border: 2px solid #e5e7eb;
      border-radius: 10px;
      padding: 25px;
      margin: 25px 0;
    }
    .info-box h3 {
      margin-top: 0;
      margin-bottom: 20px;
      color: #2c3e50;
      font-size: 18px;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      padding: 12px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    .info-row:last-child {
      border-bottom: none;
    }
    .info-label {
      font-weight: 600;
      color: #6b7280;
      font-size: 14px;
    }
    .info-value {
      color: #111827;
      font-weight: 500;
      text-align: right;
      font-size: 14px;
    }
    .license-key {
      font-family: 'Courier New', monospace;
      background: #f3f4f6;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 13px;
    }
    .action-box {
      background: #fef3c7;
      border: 3px solid #f59e0b;
      border-radius: 10px;
      padding: 25px;
      margin: 25px 0;
      text-align: center;
    }
    .action-box h3 {
      margin-top: 0;
      color: #92400e;
      font-size: 20px;
    }
    .action-box p {
      margin: 15px 0;
      color: #78350f;
      font-size: 15px;
    }
    .action-box .options {
      margin: 20px 0;
      text-align: left;
      display: inline-block;
    }
    .action-box .options div {
      margin: 10px 0;
      padding: 10px 0;
      color: #92400e;
      font-size: 14px;
    }
    .cta-section {
      text-align: center;
      margin: 35px 0;
    }
    .cta-button {
      display: inline-block;
      background: #10b981;
      color: black !important;
      padding: 14px 32px;
      text-decoration: none;
      border-radius: 8px;
      margin: 8px 5px;
      font-weight: 600;
      font-size: 15px;
      box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
      transition: all 0.3s ease;
    }
    .cta-button:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(16, 185, 129, 0.4);
    }
    .cta-button.secondary {
      background: ${primaryColor};
      box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3);
    }
    .retry-box {
      background: #e0e7ff;
      border-left: 4px solid #6366f1;
      padding: 20px;
      border-radius: 6px;
      margin: 25px 0;
    }
    .retry-box p {
      margin: 5px 0;
      color: #3730a3;
      font-size: 14px;
    }
    .warning-box {
      background: ${bgColor};
      border-left: 4px solid ${primaryColor};
      padding: 20px;
      border-radius: 6px;
      margin: 25px 0;
    }
    .warning-box p {
      margin: 5px 0;
      color: #991b1b;
      font-size: 14px;
    }
    .footer {
      background: #f9fafb;
      padding: 30px;
      text-align: center;
      border-top: 1px solid #e5e7eb;
    }
    .footer p {
      margin: 8px 0;
      color: #6b7280;
      font-size: 13px;
    }
    @media only screen and (max-width: 600px) {
      body { padding: 10px; }
      .content { padding: 25px 20px; }
      .header { padding: 30px 20px; }
      .header h1 { font-size: 24px; }
      .icon { font-size: 48px; }
      .info-row { flex-direction: column; gap: 5px; }
      .info-value { text-align: left; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="icon">⚠️</div>
      <h1>Auto-Renewal Failed</h1>
      <p class="header-subtitle">Immediate action required</p>
      <div class="alert-badge">❌ Payment Failed</div>
    </div>

    <div class="content">
      <p class="greeting">Hi <strong>${userName}</strong>,</p>
      
      <p class="message">
        We attempted to automatically renew your <strong>${productName}</strong> license, 
        but unfortunately the payment could not be processed.
      </p>

      <div class="error-box">
        <p><strong>❌ Failure Reason:</strong></p>
        <p style="font-size: 16px; margin-top: 10px;">${failureReason}</p>
      </div>

      <div class="info-box">
        <h3>📋 License Details</h3>
        
        <div class="info-row">
          <span class="info-label">Product</span>
          <span class="info-value">${productName}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">License Type</span>
          <span class="info-value">${licenseType}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">License Key</span>
          <span class="info-value"><span class="license-key">${licenseKey}</span></span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Expiry Date</span>
          <span class="info-value" style="color: ${primaryColor}; font-weight: 700;">${new Date(expiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Payment Method</span>
          <span class="info-value">${paymentMethod}</span>
        </div>
        
        <div class="info-row">
          <span class="info-label">Amount Due</span>
          <span class="info-value" style="font-size: 16px; font-weight: 700;">₹${amountDue}</span>
        </div>
      </div>

      <div class="action-box">
        <h3>🚨 What You Need to Do</h3>
        <p>To keep your license active, please take action before <strong>${new Date(expiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</strong></p>
        
        <div class="options">
          <div><strong>Option 1:</strong> Update your payment method and we'll retry automatically</div>
          <div><strong>Option 2:</strong> Manually renew your license now</div>
        </div>
      </div>

      <div class="warning-box">
        <p><strong>⚠️ Important:</strong></p>
        <p>If payment is not successful by the expiry date, your license will be suspended and you'll lose access to the service.</p>
      </div>

      <p style="margin-top: 30px; font-size: 14px; color: #6b7280; text-align: center;">
        Need help? Our support team is here to assist you.<br>
        <a href="mailto:${process.env.SUPPORT_EMAIL || 'support@lms.com'}" style="color: ${primaryColor}; font-weight: 600; text-decoration: none;">
          Contact Support →
        </a>
      </p>
    </div>

    <div class="footer">
      <p><strong>Questions?</strong> Contact us at ${process.env.SUPPORT_EMAIL || 'support@lms.com'}</p>
      <p>&copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || 'Averlon'}. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `;
};