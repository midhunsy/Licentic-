import PDFDocument from 'pdfkit';
import { getCompanyDashboard } from '../services/dashboard.service.js';

export const exportDashboard = async (req, res) => {
  try {
    const { format, startDate, endDate, productId } = req.query;
    const userId = req.user.userid;

    console.log('📤 Export Request:', { format, startDate, endDate, productId });

    // ✅ Pass all parameters including date range
    const dashboardData = await getCompanyDashboard(
      userId, 
      productId || null,
      startDate || null,
      endDate || null
    );

    if (format === 'csv') {
      return exportCSV(dashboardData, res, startDate, endDate);
    } else if (format === 'pdf') {
      return exportPDF(dashboardData, res, startDate, endDate);
    } else {
      return res.status(400).json({ error: 'Invalid format' });
    }
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: 'Failed to export report' });
  }
};

// CSV Export
function exportCSV(data, res, startDate, endDate) {
  const csv = [];
  
  // Header
  csv.push('COMPANY DASHBOARD REPORT');
  csv.push(`Company Name,${data.companyName}`);
  csv.push(`Generated,${new Date().toLocaleDateString()}`);
  
  if (startDate && endDate) {
    csv.push(`Date Range,${new Date(startDate).toLocaleDateString()} - ${new Date(endDate).toLocaleDateString()}`);
  } else {
    csv.push(`Date Range,All Time`);
  }
  csv.push('');
  
  // Summary Section
  csv.push('EXECUTIVE SUMMARY');
  csv.push(`Total License Pool,${data.summary.totalLicensePool}`);
  csv.push(`Allocated Licenses,${data.summary.allocatedLicenses}`);
  csv.push(`Utilization,${data.summary.utilizationPercent}%`);
  csv.push(`Active Distributors,${data.summary.activeDistributors}`);
  csv.push(`Active Channel Partners,${data.summary.activeChannelPartners}`);
  csv.push(`Active Customers,${data.summary.activeCustomers}`);
  csv.push('');
  
  // Allocation Breakdown
  if (data.allocationBreakdown) {
    csv.push('ALLOCATION BREAKDOWN');
    csv.push(`To Distributors,${data.allocationBreakdown.toDistributors}`);
    csv.push(`To Channel Partners,${data.allocationBreakdown.toChannelPartners}`);
    csv.push(`To Customers,${data.allocationBreakdown.toCustomers}`);
    csv.push(`Total Network Allocation,${data.allocationBreakdown.total}`);
    csv.push('');
  }
  
  // Distributor Details
  if (data.distributorDetails && data.distributorDetails.length > 0) {
    csv.push('DISTRIBUTOR DETAILS');
    csv.push('Name,Email,Allocated,Used,Available,Utilization %,Channel Partners,Customers');
    data.distributorDetails.forEach(dist => {
      csv.push(`${dist.name},${dist.email},${dist.allocatedLicenses},${dist.usedLicenses},${dist.availableLicenses},${dist.utilizationPercent},${dist.channelPartners},${dist.customers}`);
    });
    csv.push('');
  }
  
  // Channel Partner Details
  if (data.channelPartnerDetails && data.channelPartnerDetails.length > 0) {
    csv.push('CHANNEL PARTNER DETAILS');
    csv.push('Name,Email,Allocated,Used,Available,Utilization %,Customers');
    data.channelPartnerDetails.forEach(cp => {
      csv.push(`${cp.name},${cp.email},${cp.allocatedLicenses},${cp.usedLicenses},${cp.availableLicenses},${cp.utilizationPercent},${cp.customers}`);
    });
    csv.push('');
  }
  
  // Product Breakdown
  if (data.productBreakdown && data.productBreakdown.length > 0) {
    csv.push('PRODUCT BREAKDOWN');
    csv.push('Product Name,Total Pool,Allocated,Available,Utilization %');
    data.productBreakdown.forEach(product => {
      const utilization = product.totalUnits > 0 
        ? Math.round((product.allocatedUnits / product.totalUnits) * 100) 
        : 0;
      csv.push(`${product.productName},${product.totalUnits},${product.allocatedUnits},${product.availableUnits},${utilization}%`);
    });
    csv.push('');
  }

  // Monthly Trend
  if (data.monthlyTrend && data.monthlyTrend.length > 0) {
    csv.push('MONTHLY TREND');
    csv.push('Month,New Allocations,To Distributors,To Channel Partners,To Customers,Total Users,Distributors,Channel Partners,Customers');
    data.monthlyTrend.forEach(month => {
      csv.push(`${month.month},${month.newAllocations || 0},${month.toDistributors || 0},${month.toChannelPartners || 0},${month.toCustomers || 0},${month.users || 0},${month.distributors || 0},${month.channelPartners || 0},${month.customers || 0}`);
    });
  }
  
  const csvContent = csv.join('\n');
  
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=dashboard-report-${new Date().toISOString().split('T')[0]}.csv`);
  res.send(csvContent);
}

// PDF Export - Comprehensive Professional Design
function exportPDF(data, res, startDate, endDate) {
  const doc = new PDFDocument({ 
    margin: 40,
    size: 'A4',
    bufferPages: true,
    info: {
      Title: 'Company Dashboard Report',
      Author: data.companyName || 'Company',
      Subject: 'License Management Dashboard'
    }
  });
  
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename=dashboard-report-${new Date().toISOString().split('T')[0]}.pdf`);
  
  doc.pipe(res);

  // ==================== HELPER FUNCTIONS ====================
  
  const drawLine = (y, color = '#E5E7EB', lineWidth = 1) => {
    doc.strokeColor(color).lineWidth(lineWidth)
       .moveTo(40, y)
       .lineTo(doc.page.width - 40, y)
       .stroke();
  };

  const drawBox = (x, y, width, height, fillColor) => {
    doc.fillColor(fillColor)
       .rect(x, y, width, height)
       .fill();
  };

  const drawStatCard = (x, y, width, height, label, value, subtitle, color) => {
    // Background with gradient effect
    doc.fillColor('#FFFFFF')
       .rect(x, y, width, height)
       .fill();
    
    // Left colored bar
    doc.fillColor(color)
       .rect(x, y, 5, height)
       .fill();
    
    // Border
    doc.strokeColor('#E5E7EB')
       .lineWidth(1)
       .rect(x, y, width, height)
       .stroke();
    
    // Label
    doc.fillColor('#6B7280')
       .fontSize(8)
       .font('Helvetica')
       .text(label.toUpperCase(), x + 12, y + 10, { width: width - 24 });
    
    // Value
    doc.fillColor(color)
       .fontSize(22)
       .font('Helvetica-Bold')
       .text(value, x + 12, y + 25);
    
    // Subtitle
    if (subtitle) {
      doc.fillColor('#9CA3AF')
         .fontSize(7)
         .font('Helvetica')
         .text(subtitle, x + 12, y + height - 18, { width: width - 24 });
    }
  };

  const drawTable = (startY, title, headers, rows, columnWidths, options = {}) => {
    let currentY = startY;
    const tableWidth = columnWidths.reduce((a, b) => a + b, 0);
    const startX = 40;
    
    // Check if table fits on page
    const estimatedHeight = 25 + (rows.length * 22) + 60;
    if (currentY + estimatedHeight > doc.page.height - 100) {
      doc.addPage();
      currentY = 60;
    }

    // Title
    if (title) {
      doc.fillColor('#1F2937')
         .fontSize(14)
         .font('Helvetica-Bold')
         .text(title, startX, currentY);
      currentY += 25;
    }

    // Header background
    doc.fillColor('#1F2937')
       .rect(startX, currentY, tableWidth, 28)
       .fill();

    // Header text
    doc.fillColor('#FFFFFF')
       .fontSize(8)
       .font('Helvetica-Bold');
    
    let headerX = startX;
    headers.forEach((header, i) => {
      doc.text(header, headerX + 6, currentY + 10, {
        width: columnWidths[i] - 12,
        align: 'left'
      });
      headerX += columnWidths[i];
    });

    currentY += 28;

    // Rows
    rows.forEach((row, rowIndex) => {
      // Check if we need a new page
      if (currentY + 22 > doc.page.height - 80) {
        doc.addPage();
        currentY = 60;
        
        // Redraw header on new page
        doc.fillColor('#1F2937')
           .rect(startX, currentY, tableWidth, 28)
           .fill();
        doc.fillColor('#FFFFFF')
           .fontSize(8)
           .font('Helvetica-Bold');
        let hX = startX;
        headers.forEach((header, i) => {
          doc.text(header, hX + 6, currentY + 10, {
            width: columnWidths[i] - 12,
            align: 'left'
          });
          hX += columnWidths[i];
        });
        currentY += 28;
      }

      // Alternate row colors
      if (rowIndex % 2 === 0) {
        doc.fillColor('#F9FAFB')
           .rect(startX, currentY, tableWidth, 22)
           .fill();
      }

      // Row border
      doc.strokeColor('#E5E7EB')
         .lineWidth(0.5)
         .rect(startX, currentY, tableWidth, 22)
         .stroke();

      doc.fillColor('#374151')
         .fontSize(8)
         .font('Helvetica');
      
      let cellX = startX;
      row.forEach((cell, i) => {
        const cellValue = cell !== null && cell !== undefined ? String(cell) : '';
        const align = (options.numericColumns && options.numericColumns.includes(i)) ? 'right' : 'left';
        
        // Highlight certain values
        if (i === headers.length - 1 && cellValue.includes('%')) {
          const percentage = parseInt(cellValue);
          if (percentage >= 90) doc.fillColor('#DC2626'); // Red
          else if (percentage >= 70) doc.fillColor('#F59E0B'); // Orange
          else doc.fillColor('#10B981'); // Green
        }
        
        doc.text(cellValue, cellX + 6, currentY + 7, {
          width: columnWidths[i] - 12,
          align: align,
          ellipsis: true
        });
        
        doc.fillColor('#374151'); // Reset color
        cellX += columnWidths[i];
      });

      currentY += 22;
    });

    return currentY + 15;
  };

  const drawProgressBar = (x, y, width, percentage, color) => {
    // Background
    doc.fillColor('#E5E7EB')
       .rect(x, y, width, 8)
       .fill();
    
    // Progress
    const progressWidth = (width * Math.min(percentage, 100)) / 100;
    doc.fillColor(color)
       .rect(x, y, progressWidth, 8)
       .fill();
    
    // Border
    doc.strokeColor('#D1D5DB')
       .lineWidth(0.5)
       .rect(x, y, width, 8)
       .stroke();
  };

  const dateStr = new Date().toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });

  // ==================== PAGE 1: COVER & EXECUTIVE SUMMARY ====================
  
  // Cover Header
  drawBox(0, 0, doc.page.width, 140, '#1F2937');
  
  doc.fillColor('#FFFFFF')
     .fontSize(32)
     .font('Helvetica-Bold')
     .text('LICENSE MANAGEMENT', 40, 30, { align: 'center' });
  
  doc.fontSize(28)
     .text('DASHBOARD REPORT', 40, 65, { align: 'center' });
  
  doc.fontSize(14)
     .font('Helvetica')
     .text(data.companyName || 'Company Name', 40, 105, { align: 'center' });

  // Report metadata box
  let yPos = 170;
  doc.fillColor('#F3F4F6')
     .rect(40, yPos, doc.page.width - 80, 80)
     .fill();
  
  doc.strokeColor('#D1D5DB')
     .lineWidth(1)
     .rect(40, yPos, doc.page.width - 80, 80)
     .stroke();
  
  doc.fillColor('#1F2937')
     .fontSize(10)
     .font('Helvetica-Bold')
     .text('Report Details', 55, yPos + 15);
  
  doc.fontSize(9)
     .font('Helvetica')
     .fillColor('#4B5563');
  
  const metadata = [
    `Generated: ${dateStr}`,
    startDate && endDate 
      ? `Period: ${new Date(startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} - ${new Date(endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
      : 'Period: All Time',
    `Total Products: ${data.summary.totalProducts || 0}`,
    `Network Size: ${(data.summary.activeDistributors || 0) + (data.summary.activeChannelPartners || 0) + (data.summary.activeCustomers || 0)} entities`
  ];
  
  metadata.forEach((line, i) => {
    doc.text(line, 55, yPos + 35 + (i * 12));
  });

  // Executive Summary Section
  yPos = 280;
  doc.fillColor('#1F2937')
     .fontSize(20)
     .font('Helvetica-Bold')
     .text('Executive Summary', 40, yPos);
  
  drawLine(yPos + 25, '#3B82F6', 2);
  
  yPos += 45;

  // Key metrics in cards - 3 columns, 2 rows
  const cardW = 170;
  const cardH = 85;
  const cardGap = 15;
  
  const metrics = [
    { 
      label: 'Total License Pool', 
      value: data.summary.totalLicensePool?.toLocaleString() || '0',
      subtitle: 'Total available licenses',
      color: '#3B82F6'
    },
    { 
      label: 'Allocated Licenses', 
      value: data.summary.allocatedLicenses?.toLocaleString() || '0',
      subtitle: `${data.summary.utilizationPercent || 0}% of total pool`,
      color: '#10B981'
    },
    { 
      label: 'Available Licenses', 
      value: ((data.summary.totalLicensePool || 0) - (data.summary.allocatedLicenses || 0)).toLocaleString(),
      subtitle: 'Ready to allocate',
      color: '#F59E0B'
    },
    { 
      label: 'Active Distributors', 
      value: String(data.summary.activeDistributors || 0),
      subtitle: `+${data.summary.newDistributorsThisMonth || 0} this month`,
      color: '#8B5CF6'
    },
    { 
      label: 'Channel Partners', 
      value: String(data.summary.activeChannelPartners || 0),
      subtitle: `+${data.summary.newChannelPartnersThisMonth || 0} this month`,
      color: '#06B6D4'
    },
    { 
      label: 'Active Customers', 
      value: String(data.summary.activeCustomers || 0),
      subtitle: `+${data.summary.newCustomersThisMonth || 0} this month`,
      color: '#EF4444'
    }
  ];

  metrics.forEach((metric, i) => {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const x = 40 + col * (cardW + cardGap);
    const y = yPos + row * (cardH + cardGap);
    
    drawStatCard(x, y, cardW, cardH, metric.label, metric.value, metric.subtitle, metric.color);
  });

  yPos += (cardH * 2) + cardGap + 30;

  // Utilization Overview
  doc.fillColor('#1F2937')
     .fontSize(14)
     .font('Helvetica-Bold')
     .text('License Utilization Overview', 40, yPos);
  
  yPos += 25;

  const utilizationPercent = data.summary.utilizationPercent || 0;
  drawProgressBar(40, yPos, doc.page.width - 80, utilizationPercent, '#3B82F6');
  
  doc.fillColor('#1F2937')
     .fontSize(11)
     .font('Helvetica-Bold')
     .text(`${utilizationPercent}%`, doc.page.width - 60, yPos - 2);
  
  yPos += 20;
  
  doc.fillColor('#6B7280')
     .fontSize(9)
     .font('Helvetica')
     .text(
       `${data.summary.allocatedLicenses?.toLocaleString() || 0} licenses allocated out of ${data.summary.totalLicensePool?.toLocaleString() || 0} total licenses`,
       40, yPos
     );

  // ==================== PAGE 2: ALLOCATION BREAKDOWN ====================
  doc.addPage();
  yPos = 60;

  doc.fillColor('#1F2937')
     .fontSize(20)
     .font('Helvetica-Bold')
     .text('License Allocation Breakdown', 40, yPos);
  
  drawLine(yPos + 25, '#3B82F6', 2);
  
  yPos += 50;

  if (data.allocationBreakdown) {
    // Network allocation visualization
    const allocBoxW = 165;
    const allocBoxH = 110;
    const allocGap = 18;

    const allocations = [
      {
        label: 'To Distributors',
        value: data.allocationBreakdown.toDistributors || 0,
        count: data.distributorDetails?.length || 0,
        entity: 'distributors',
        color: '#3B82F6',
        bg: '#EFF6FF'
      },
      {
        label: 'To Channel Partners',
        value: data.allocationBreakdown.toChannelPartners || 0,
        count: data.channelPartnerDetails?.length || 0,
        entity: 'partners',
        color: '#10B981',
        bg: '#F0FDF4'
      },
      {
        label: 'To Customers',
        value: data.allocationBreakdown.toCustomers || 0,
        count: data.summary.activeCustomers || 0,
        entity: 'customers',
        color: '#8B5CF6',
        bg: '#FDF4FF'
      }
    ];

    allocations.forEach((alloc, i) => {
      const x = 40 + i * (allocBoxW + allocGap);
      
      // Box background
      drawBox(x, yPos, allocBoxW, allocBoxH, alloc.bg);
      
      // Border
      doc.strokeColor(alloc.color)
         .lineWidth(2)
         .rect(x, yPos, allocBoxW, allocBoxH)
         .stroke();
      
      // Icon circle
      doc.fillColor(alloc.color)
         .circle(x + 20, yPos + 25, 15)
         .fill();
      
      doc.fillColor('#FFFFFF')
         .fontSize(16)
         .font('Helvetica-Bold')
         .text('⚡', x + 14, yPos + 17);
      
      // Label
      doc.fillColor('#6B7280')
         .fontSize(9)
         .font('Helvetica')
         .text(alloc.label, x + 12, yPos + 50);
      
      // Value
      doc.fillColor(alloc.color)
         .fontSize(26)
         .font('Helvetica-Bold')
         .text(alloc.value.toLocaleString(), x + 12, yPos + 65);
      
      // Percentage of total
      const percentage = data.allocationBreakdown.total > 0 
        ? ((alloc.value / data.allocationBreakdown.total) * 100).toFixed(1)
        : 0;
      
      doc.fillColor('#9CA3AF')
         .fontSize(8)
         .font('Helvetica')
         .text(`${percentage}% of total`, x + 12, yPos + 95);
    });

    yPos += allocBoxH + 30;

    // Allocation summary text
    doc.fillColor('#4B5563')
       .fontSize(10)
       .font('Helvetica')
       .text(
         `Total network allocation: ${data.allocationBreakdown.total?.toLocaleString() || 0} licenses distributed across ${(data.distributorDetails?.length || 0) + (data.channelPartnerDetails?.length || 0) + (data.summary.activeCustomers || 0)} entities.`,
         40, yPos,
         { width: doc.page.width - 80, align: 'center' }
       );
    
    yPos += 40;
  }

  // Allocation flow diagram description
  doc.fillColor('#1F2937')
     .fontSize(14)
     .font('Helvetica-Bold')
     .text('Distribution Flow', 40, yPos);
  
  yPos += 20;

  const flowSteps = [
    { level: 'Company Pool', description: 'Root license pool managed by company' },
    { level: 'Distributors', description: `${data.distributorDetails?.length || 0} distributors manage regional allocations` },
    { level: 'Channel Partners', description: `${data.channelPartnerDetails?.length || 0} partners serve local markets` },
    { level: 'End Customers', description: `${data.summary.activeCustomers || 0} active customers using licenses` }
  ];

  flowSteps.forEach((step, i) => {
    doc.fillColor('#3B82F6')
       .fontSize(10)
       .font('Helvetica-Bold')
       .text(`${i + 1}. ${step.level}`, 50, yPos);
    
    doc.fillColor('#6B7280')
       .fontSize(9)
       .font('Helvetica')
       .text(step.description, 70, yPos + 15);
    
    yPos += 35;
    
    if (i < flowSteps.length - 1) {
      doc.fillColor('#D1D5DB')
         .fontSize(14)
         .text('↓', 60, yPos - 10);
    }
  });

  // ==================== PAGE 3+: DISTRIBUTOR DETAILS ====================
  if (data.distributorDetails && data.distributorDetails.length > 0) {
    doc.addPage();
    yPos = 60;

    doc.fillColor('#1F2937')
       .fontSize(20)
       .font('Helvetica-Bold')
       .text('Distributor Performance Analysis', 40, yPos);
    
    drawLine(yPos + 25, '#3B82F6', 2);
    
    yPos += 45;

    // Summary stats
    const totalAllocated = data.distributorDetails.reduce((sum, d) => sum + (d.allocatedLicenses || 0), 0);
    const totalUsed = data.distributorDetails.reduce((sum, d) => sum + (d.usedLicenses || 0), 0);
    const avgUtilization = data.distributorDetails.length > 0
      ? (data.distributorDetails.reduce((sum, d) => sum + (d.utilizationPercent || 0), 0) / data.distributorDetails.length).toFixed(1)
      : 0;

    doc.fillColor('#4B5563')
       .fontSize(10)
       .font('Helvetica')
       .text(
         `${data.distributorDetails.length} active distributors managing ${totalAllocated.toLocaleString()} licenses with ${avgUtilization}% average utilization.`,
         40, yPos,
         { width: doc.page.width - 80 }
       );
    
    yPos += 30;

    // Detailed table
    const distRows = data.distributorDetails.map(dist => [
      dist.name.length > 25 ? dist.name.substring(0, 22) + '...' : dist.name,
      dist.email.length > 30 ? dist.email.substring(0, 27) + '...' : dist.email,
      dist.allocatedLicenses?.toLocaleString() || '0',
      dist.usedLicenses?.toLocaleString() || '0',
      dist.availableLicenses?.toLocaleString() || '0',
      `${dist.utilizationPercent || 0}%`,
      String(dist.channelPartners || 0),
      String(dist.customers || 0)
    ]);

    yPos = drawTable(
      yPos,
      'Complete Distributor List',
      ['Distributor Name', 'Email', 'Allocated', 'Used', 'Available', 'Util%', 'CPs', 'Customers'],
      distRows,
      [110, 130, 60, 50, 55, 40, 30, 40],
      { numericColumns: [2, 3, 4, 5, 6, 7] }
    );
  }

  // ==================== PAGE: CHANNEL PARTNER DETAILS ====================
  if (data.channelPartnerDetails && data.channelPartnerDetails.length > 0) {
    doc.addPage();
    yPos = 60;

    doc.fillColor('#1F2937')
       .fontSize(20)
       .font('Helvetica-Bold')
       .text('Channel Partner Performance Analysis', 40, yPos);
    
    drawLine(yPos + 25, '#10B981', 2);
    
    yPos += 45;

    // Summary stats
    const totalAllocatedCP = data.channelPartnerDetails.reduce((sum, cp) => sum + (cp.allocatedLicenses || 0), 0);
    const totalUsedCP = data.channelPartnerDetails.reduce((sum, cp) => sum + (cp.usedLicenses || 0), 0);
    const avgUtilizationCP = data.channelPartnerDetails.length > 0
      ? (data.channelPartnerDetails.reduce((sum, cp) => sum + (cp.utilizationPercent || 0), 0) / data.channelPartnerDetails.length).toFixed(1)
      : 0;
    const totalCustomersCP = data.channelPartnerDetails.reduce((sum, cp) => sum + (cp.customers || 0), 0);

    doc.fillColor('#4B5563')
       .fontSize(10)
       .font('Helvetica')
       .text(
         `${data.channelPartnerDetails.length} active channel partners serving ${totalCustomersCP} customers with ${totalAllocatedCP.toLocaleString()} allocated licenses and ${avgUtilizationCP}% average utilization.`,
         40, yPos,
         { width: doc.page.width - 80 }
       );
    
    yPos += 30;

    // Detailed table
    const cpRows = data.channelPartnerDetails.map(cp => [
      cp.name.length > 30 ? cp.name.substring(0, 27) + '...' : cp.name,
      cp.email.length > 35 ? cp.email.substring(0, 32) + '...' : cp.email,
      cp.allocatedLicenses?.toLocaleString() || '0',
      cp.usedLicenses?.toLocaleString() || '0',
      cp.availableLicenses?.toLocaleString() || '0',
      `${cp.utilizationPercent || 0}%`,
      String(cp.customers || 0)
    ]);

    yPos = drawTable(
      yPos,
      'Complete Channel Partner List',
      ['Partner Name', 'Email', 'Allocated', 'Used', 'Available', 'Utilization', 'Customers'],
      cpRows,
      [120, 140, 65, 55, 60, 60, 55],
      { numericColumns: [2, 3, 4, 5, 6] }
    );
  }

  // ==================== PAGE: PRODUCT BREAKDOWN ====================
  if (data.productBreakdown && data.productBreakdown.length > 0) {
    doc.addPage();
    yPos = 60;

    doc.fillColor('#1F2937')
       .fontSize(20)
       .font('Helvetica-Bold')
       .text('Product License Distribution', 40, yPos);
    
    drawLine(yPos + 25, '#8B5CF6', 2);
    
    yPos += 45;

    // Summary
    const totalProductPool = data.productBreakdown.reduce((sum, p) => sum + (p.totalUnits || 0), 0);
    const totalProductAllocated = data.productBreakdown.reduce((sum, p) => sum + (p.allocatedUnits || 0), 0);

    doc.fillColor('#4B5563')
       .fontSize(10)
       .font('Helvetica')
       .text(
         `Licensing across ${data.productBreakdown.length} products with ${totalProductPool.toLocaleString()} total licenses and ${totalProductAllocated.toLocaleString()} allocated.`,
         40, yPos,
         { width: doc.page.width - 80 }
       );
    
    yPos += 30;

    // Product table
    const productRows = data.productBreakdown.map(product => {
      const utilization = product.totalUnits > 0 
        ? Math.round((product.allocatedUnits / product.totalUnits) * 100) 
        : 0;
      
      return [
        product.productName.length > 40 ? product.productName.substring(0, 37) + '...' : product.productName,
        product.totalUnits?.toLocaleString() || '0',
        product.allocatedUnits?.toLocaleString() || '0',
        product.availableUnits?.toLocaleString() || '0',
        `${utilization}%`
      ];
    });

    yPos = drawTable(
      yPos,
      'Product-wise License Allocation',
      ['Product Name', 'Total Pool', 'Allocated', 'Available', 'Utilization'],
      productRows,
      [220, 85, 85, 85, 75],
      { numericColumns: [1, 2, 3, 4] }
    );
  }

  // ==================== PAGE: MONTHLY TREND ====================
  if (data.monthlyTrend && data.monthlyTrend.length > 0) {
    doc.addPage();
    yPos = 60;

    doc.fillColor('#1F2937')
       .fontSize(20)
       .font('Helvetica-Bold')
       .text('Monthly Trend Analysis', 40, yPos);
    
    drawLine(yPos + 25, '#F59E0B', 2);
    
    yPos += 45;

    doc.fillColor('#4B5563')
       .fontSize(10)
       .font('Helvetica')
       .text(
         `Historical allocation and growth trends over the past ${data.monthlyTrend.length} months.`,
         40, yPos,
         { width: doc.page.width - 80 }
       );
    
    yPos += 30;

    // Allocation trend table
    const trendRows = data.monthlyTrend.map(month => [
      month.month || '',
      month.newAllocations?.toLocaleString() || '0',
      month.toDistributors?.toLocaleString() || '0',
      month.toChannelPartners?.toLocaleString() || '0',
      month.toCustomers?.toLocaleString() || '0',
      month.distributors?.toString() || '0',
      month.channelPartners?.toString() || '0',
      month.customers?.toLocaleString() || '0',
      month.users?.toLocaleString() || '0'
    ]);

    yPos = drawTable(
      yPos,
      'Monthly Allocation & Network Growth',
      ['Month', 'New Alloc', 'To Dist', 'To CP', 'To Cust', 'Dist#', 'CP#', 'Cust#', 'Total Users'],
      trendRows,
      [45, 60, 50, 45, 50, 40, 40, 50, 60],
      { numericColumns: [1, 2, 3, 4, 5, 6, 7, 8] }
    );
  }

  // ==================== FOOTER ON ALL PAGES ====================
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    
    // Footer line
    drawLine(doc.page.height - 70, '#3B82F6', 2);
    
    // Footer content
    doc.fillColor('#6B7280')
       .fontSize(8)
       .font('Helvetica')
       .text(
         `${data.companyName || 'Company'} | License Management Dashboard`,
         40,
         doc.page.height - 55,
         { align: 'left' }
       );
    
    doc.text(
      `Generated: ${dateStr}`,
      40,
       doc.page.height - 55,
      { align: 'center', width: doc.page.width - 80 }
    );
    
    doc.fillColor('#3B82F6')
       .font('Helvetica-Bold')
       .text(
         `Page ${i + 1} of ${range.count}`,
         doc.page.width - 100,
         doc.page.height - 55,
         { align: 'right' }
       );
  }
  
  doc.end();
}