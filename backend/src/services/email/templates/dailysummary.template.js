/**
 * Daily Summary Email Template
 * Beautiful HTML email for daily license management summary
 */

export const getDailySummaryTemplate = (metrics, date) => {
  const criticalAlerts = [];

  if (metrics.expiringToday > 0) {
    criticalAlerts.push(`⚠️ ${metrics.expiringToday} license(s) expiring TODAY`);
  }

  if (metrics.expiredYesterday.length > 0) {
    criticalAlerts.push(`🔴 ${metrics.expiredYesterday.length} license(s) expired YESTERDAY`);
  }

  if (metrics.pendingSuspensionRequests > 0) {
    criticalAlerts.push(`⏸️ ${metrics.pendingSuspensionRequests} pending suspension request(s)`);
  }

  if (metrics.pendingReactivationRequests > 0) {
    criticalAlerts.push(`▶️ ${metrics.pendingReactivationRequests} pending reactivation request(s)`);
  }

  if (metrics.failedTransactions > 0) {
    criticalAlerts.push(`❌ ${metrics.failedTransactions} failed transaction(s) yesterday`);
  }

  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body {
      font-family: Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 900px;
      margin: 0 auto;
      padding: 20px;
      background-color: #f5f5f5;
    }
    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      border-radius: 10px;
      margin-bottom: 30px;
      text-align: center;
    }
    .header h1 {
      margin: 0;
      font-size: 28px;
    }
    .header p {
      margin: 10px 0 0 0;
      opacity: 0.9;
      font-size: 16px;
    }
    .alert-box {
      background: #fff3cd;
      border-left: 4px solid #ffc107;
      padding: 15px;
      margin-bottom: 20px;
      border-radius: 5px;
    }
    .alert-box.critical {
      background: #f8d7da;
      border-left-color: #dc3545;
    }
    .alert-box h3 {
      margin: 0 0 10px 0;
      color: #333;
    }
    .alert-box p {
      margin: 5px 0;
    }
    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 20px;
      margin-bottom: 30px;
    }
    .metric-card {
      background: white;
      border: 1px solid #e0e0e0;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .metric-card h3 {
      margin: 0 0 10px 0;
      font-size: 13px;
      color: #666;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .metric-card .value {
      font-size: 36px;
      font-weight: bold;
      color: #667eea;
      margin: 10px 0;
    }
    .metric-card .subtext {
      font-size: 12px;
      color: #999;
    }
    .metric-card.warning .value {
      color: #ffc107;
    }
    .metric-card.danger .value {
      color: #dc3545;
    }
    .metric-card.success .value {
      color: #28a745;
    }
    .metric-card.info .value {
      color: #17a2b8;
    }
    .section {
      background: white;
      border: 1px solid #e0e0e0;
      padding: 25px;
      border-radius: 8px;
      margin-bottom: 20px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.05);
    }
    .section h2 {
      margin: 0 0 20px 0;
      color: #667eea;
      font-size: 20px;
      border-bottom: 2px solid #667eea;
      padding-bottom: 10px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
    }
    th, td {
      padding: 12px;
      text-align: left;
      border-bottom: 1px solid #e0e0e0;
    }
    th {
      background: #f8f9fa;
      font-weight: bold;
      color: #333;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .footer {
      text-align: center;
      padding: 20px;
      color: #666;
      font-size: 12px;
      margin-top: 30px;
      border-top: 1px solid #e0e0e0;
    }
    .badge {
      display: inline-block;
      padding: 5px 10px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: bold;
      text-transform: uppercase;
    }
    .badge-monthly { background: #e3f2fd; color: #1976d2; }
    .badge-quarterly { background: #e8f5e9; color: #388e3c; }
    .badge-half-yearly { background: #fff3e0; color: #f57c00; }
    .badge-yearly { background: #f3e5f5; color: #7b1fa2; }
  </style>
</head>
<body>
  <div class="header">
    <h1>📊 Daily License Summary</h1>
    <p>${date.toDateString()}</p>
  </div>

  ${
    criticalAlerts.length > 0
      ? `
  <div class="alert-box critical">
    <h3>🚨 Critical Alerts Requiring Attention</h3>
    ${criticalAlerts.map((alert) => `<p>${alert}</p>`).join("")}
  </div>
  `
      : ""
  }

  <div class="metrics-grid">
    <div class="metric-card success">
      <h3>Active Licenses</h3>
      <div class="value">${metrics.totalActive}</div>
      <div class="subtext">${metrics.utilizationRate}% utilization</div>
    </div>
    
    <div class="metric-card danger">
      <h3>Expired Licenses</h3>
      <div class="value">${metrics.totalExpired}</div>
      <div class="subtext">${metrics.expiredYesterday.length} expired yesterday</div>
    </div>
    
    <div class="metric-card warning">
      <h3>Expiring in 7 Days</h3>
      <div class="value">${metrics.expiringIn7Days}</div>
      <div class="subtext">${metrics.expiringToday} expiring today</div>
    </div>
    
    <div class="metric-card info">
      <h3>Suspended</h3>
      <div class="value">${metrics.totalSuspended}</div>
      <div class="subtext">${metrics.suspensionsYesterday} suspended yesterday</div>
    </div>

    <div class="metric-card">
      <h3>Queued Licenses</h3>
      <div class="value">${metrics.totalQueued}</div>
      <div class="subtext">Awaiting activation</div>
    </div>
    
    <div class="metric-card success">
      <h3>New Licenses (24h)</h3>
      <div class="value">${metrics.newLicensesLast24h}</div>
      <div class="subtext">${metrics.upgradesLast24h} upgrades, ${metrics.renewalsLast24h} renewals</div>
    </div>

    <div class="metric-card">
      <h3>Total Users</h3>
      <div class="value">${metrics.totalUsers}</div>
      <div class="subtext">${metrics.newUsersLast24h} new users</div>
    </div>

    <div class="metric-card success">
      <h3>Daily Revenue</h3>
      <div class="value">₹${metrics.dailyRevenue.toFixed(2)}</div>
      <div class="subtext">${metrics.dailyTransactions} transactions</div>
    </div>
  </div>

  ${
    metrics.expiringSoonDetails && metrics.expiringSoonDetails.length > 0
      ? `
  <div class="section">
    <h2>⏰ Licenses Expiring Soon (Next 7 Days)</h2>
    <table>
      <thead>
        <tr>
          <th>License Key</th>
          <th>Owner</th>
          <th>Product</th>
          <th>Plan</th>
          <th>Billing</th>
          <th>Expires</th>
        </tr>
      </thead>
      <tbody>
        ${metrics.expiringSoonDetails
          .map(
            (license) => `
          <tr>
            <td><code>${license.licenseKey || "N/A"}</code></td>
            <td>${license.ownerUserId?.name || "Unknown"}<br/><small>${license.ownerUserId?.email || ""}</small></td>
            <td>${license.productId?.name || "N/A"}</td>
            <td>${license.licenseTypeId?.name || "N/A"}</td>
            <td><span class="badge badge-${license.billingPeriod || "monthly"}">${license.billingPeriod || "monthly"}</span></td>
            <td>${new Date(license.endDate).toLocaleDateString()}</td>
          </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
  </div>
  `
      : ""
  }

  ${
    metrics.byType && metrics.byType.length > 0
      ? `
  <div class="section">
    <h2>📈 Active Licenses by Plan Type</h2>
    <table>
      <thead>
        <tr>
          <th>Plan Name</th>
          <th>Active Licenses</th>
        </tr>
      </thead>
      <tbody>
        ${metrics.byType
          .map(
            (type) => `
          <tr>
            <td><strong>${type._id || "Unknown"}</strong></td>
            <td>${type.count}</td>
          </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
  </div>
  `
      : ""
  }

  ${
    metrics.byProduct && metrics.byProduct.length > 0
      ? `
  <div class="section">
    <h2>📦 Active Licenses by Product</h2>
    <table>
      <thead>
        <tr>
          <th>Product Name</th>
          <th>Active Licenses</th>
        </tr>
      </thead>
      <tbody>
        ${metrics.byProduct
          .map(
            (product) => `
          <tr>
            <td><strong>${product._id || "Unknown"}</strong></td>
            <td>${product.count}</td>
          </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
  </div>
  `
      : ""
  }

  <div class="section">
    <h2>💰 Financial Summary</h2>
    <table>
      <tbody>
        <tr>
          <td><strong>Revenue (Last 24h)</strong></td>
          <td style="color: #28a745; font-weight: bold;">₹${metrics.dailyRevenue.toFixed(2)}</td>
        </tr>
        <tr>
          <td><strong>Transactions Processed</strong></td>
          <td>${metrics.dailyTransactions}</td>
        </tr>
        <tr>
          <td><strong>Average Transaction Value</strong></td>
          <td>₹${metrics.avgTransactionValue.toFixed(2)}</td>
        </tr>
        <tr>
          <td><strong>Potential Revenue at Risk (7 days)</strong></td>
          <td style="color: #dc3545; font-weight: bold;">₹${metrics.potentialRevenueLoss.toFixed(2)}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <h2>📋 Comprehensive Statistics</h2>
    <table>
      <tbody>
        <tr>
          <td><strong>Total Licenses</strong></td>
          <td>${metrics.totalLicenses}</td>
        </tr>
        <tr>
          <td><strong>Active</strong></td>
          <td style="color: #28a745;">${metrics.totalActive}</td>
        </tr>
        <tr>
          <td><strong>Expired</strong></td>
          <td style="color: #dc3545;">${metrics.totalExpired}</td>
        </tr>
        <tr>
          <td><strong>Suspended</strong></td>
          <td style="color: #ffc107;">${metrics.totalSuspended}</td>
        </tr>
        <tr>
          <td><strong>Queued</strong></td>
          <td style="color: #17a2b8;">${metrics.totalQueued}</td>
        </tr>
        <tr>
          <td><strong>Direct Purchases</strong></td>
          <td>${metrics.directPurchases}</td>
        </tr>
        <tr>
          <td><strong>Allocated Licenses</strong></td>
          <td>${metrics.allocatedLicenses}</td>
        </tr>
        <tr>
          <td><strong>Auto-Renew Enabled</strong></td>
          <td>${metrics.autoRenewEnabled}</td>
        </tr>
      </tbody>
    </table>
  </div>

  ${
    (metrics.pendingSuspensionRequests > 0 || metrics.pendingReactivationRequests > 0)
      ? `
  <div class="section">
    <h2>⏸️ Pending Requests</h2>
    <table>
      <tbody>
        <tr>
          <td><strong>Pending Suspension Requests</strong></td>
          <td style="color: #ffc107; font-weight: bold;">${metrics.pendingSuspensionRequests}</td>
        </tr>
        <tr>
          <td><strong>Pending Reactivation Requests</strong></td>
          <td style="color: #17a2b8; font-weight: bold;">${metrics.pendingReactivationRequests}</td>
        </tr>
      </tbody>
    </table>
  </div>
  `
      : ""
  }

  <div class="footer">
    <p>This is an automated daily summary from your License Management System</p>
    <p>Generated at ${new Date().toLocaleString()}</p>
    <p style="margin-top: 10px;">
      <small>Utilization: ${metrics.utilizationRate}% | Users: ${metrics.totalUsers} | Licenses: ${metrics.totalLicenses}</small>
    </p>
  </div>
</body>
</html>
  `;
};