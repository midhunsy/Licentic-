import lisenceModel from "../models/license.model.js";
import ApiError from "../utils/ApiError.js";
import { checkOwner } from "../utils/checkOwner.js";
import Product from "../models/product.model.js";
import userModel from "../models/user.model.js";
import { oneEntryPerCustomerProduct } from "./licenseGrouping.service.js";

// ============================================================================
// HELPER: Generate Monthly Trend for Distributor
// ============================================================================
async function generateMonthlyTrendForDistributor(userId, productId = null) {
  try {
    const monthlyData = [];
    const now = new Date();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    for (let i = 5; i >= 0; i--) {
      const targetDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0, 23, 59, 59);
      const monthStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), 1, 0, 0, 0);
      const monthName = monthNames[targetDate.getMonth()];

      // Get distributor's licenses
      const baseFilter = {
        ownerUserId: userId,
        createdAt: { $lte: monthEnd },
        status: { $ne: 'revoked' }
      };
      
      if (productId) {
        baseFilter.productId = productId;
      }

      const myLicenses = await lisenceModel.find(baseFilter).lean();
      const myLicenseIds = myLicenses.map(l => l._id);

      // Get allocations CREATED in this specific month
      const allocationsThisMonth = await lisenceModel.find({
        parentLicenseId: { $in: myLicenseIds },
        createdAt: { 
          $gte: monthStart,
          $lte: monthEnd 
        },
        status: { $ne: 'revoked' }
      })
      .populate('ownerUserId', 'role')
      .lean();

      console.log(`🔍 [${monthName}] Checking allocations...`);
      console.log(`   My License IDs:`, myLicenseIds.length);
      console.log(`   Allocations found this month:`, allocationsThisMonth.length);
      
      if (allocationsThisMonth.length > 0) {
        console.log(`   Sample allocation:`, {
          role: allocationsThisMonth[0].ownerUserId?.role,
          units: allocationsThisMonth[0].totalUnits,
          createdAt: allocationsThisMonth[0].createdAt
        });
      }

      // Count allocations by type
      const toChannelPartners = allocationsThisMonth
        .filter(l => l.ownerUserId?.role === 'channel_partner')
        .reduce((sum, l) => sum + (l.totalUnits || 0), 0);

      const toCustomers = allocationsThisMonth
        .filter(l => l.ownerUserId?.role === 'customer')
        .reduce((sum, l) => sum + (l.totalUnits || 0), 0);

      monthlyData.push({
        month: monthName,
        newAllocations: toChannelPartners + toCustomers,
        toDistributors: 0,
        toChannelPartners: toChannelPartners,
        toCustomers: toCustomers,
      });
    }

    return monthlyData;
  } catch (error) {
    console.error('❌ ERROR in generateMonthlyTrendForDistributor:', error);
    return [];
  }
}

export const getProductLicenseDetailsDistributor = async (userId, productName) => {
  try {
    console.log('🔍 Fetching distributor product license details for:', { userId, productName });

    if (!userId) {
      console.error('❌ No userId provided');
      return { products: [], totalFound: 0, error: 'No userId provided' };
    }

    // Get all licenses owned by the distributor WITH FULL POPULATION
    const myLicenses = await lisenceModel.find({
      ownerUserId: userId,
      status: { $ne: 'revoked' }
    })
    .populate("licenseTypeId")
    .populate("productId")
    .lean();

    const productLicenses = myLicenses.filter(license => {
      const productFamily = license.productId?.name || "Unknown Product";
      return productFamily.toLowerCase() === productName.toLowerCase();
    });

    if (productLicenses.length === 0) {
      return { 
        products: [],
        totalFound: 0,
        summary: {
          totalUnits: 0,
          allocated: 0,
          available: 0
        }
      };
    }

  
  const licenseTypeMap = new Map();

  productLicenses.forEach(license => {
    const licenseTypeName = license.licenseTypeId?.name || 'Standard License';  // ✅ CORRECT!
    
    if (!licenseTypeMap.has(licenseTypeName)) {
      licenseTypeMap.set(licenseTypeName, {
        productName: licenseTypeName,  // This will be "Professional", "Business", etc.
        totalUnits: 0,
        allocated: 0,
        available: 0,
        licenseTypes: []  // Individual licenses within this type
      });
    }

    const licenseType = licenseTypeMap.get(licenseTypeName);
    licenseType.totalUnits += license.totalUnits || 0;
    licenseType.allocated += license.allocatedUnits || 0;
    licenseType.available += (license.totalUnits || 0) - (license.allocatedUnits || 0);

  // Add individual license details
  licenseType.licenseTypes.push({
    licenseId: license._id.toString(),
    licenseTypeName: license.licenseTypeId?.name || 'Standard License',  // ✅ CORRECT!
        totalUnits: license.totalUnits || 0,
        allocatedUnits: license.allocatedUnits || 0,
        availableUnits: (license.totalUnits || 0) - (license.allocatedUnits || 0),
        percentUsed: license.totalUnits > 0 
          ? Math.round((license.allocatedUnits / license.totalUnits) * 100) 
          : 0,
        status: license.status,
        createdAt: license.createdAt,
      });
    });

    const products = Array.from(licenseTypeMap.values());

    // Calculate overall summary
    const summary = products.reduce((acc, product) => {
      acc.totalUnits += product.totalUnits;
      acc.allocated += product.allocated;
      acc.available += product.available;
      return acc;
    }, { totalUnits: 0, allocated: 0, available: 0 });


    return { 
      products,
      summary,
      totalFound: products.length 
    };
  } catch (error) {
    console.error('❌ Error fetching distributor product license details:', error);
    throw error;
  }
};

// ============================================================================
// DISTRIBUTOR DASHBOARD WITH PRODUCT FILTER
// ============================================================================
export const getDistributorDashboardService = async (userId, productId = null,startDate = null, endDate = null) => {
  // Build base filter
  const baseFilter = { 
    ownerUserId: userId,
    status: { $ne: 'revoked' }
  };
  
  // ✅ Add product filter if provided
  if (productId) {
    baseFilter.productId = productId;
  }

  if (startDate && endDate) {
    childFilter.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999))
    };
  }

  // 1. Get my licenses (with optional product filter)
  const myLicenses = await lisenceModel.find(baseFilter)
    .populate("licenseTypeId")
    .populate("productId") 
    .lean();

  const totalUnits = myLicenses.reduce((sum, lic) => sum + lic.totalUnits, 0);
  const allocatedUnits = myLicenses.reduce(
    (sum, lic) => sum + lic.allocatedUnits,
    0
  );

  const remainingUnits = totalUnits - allocatedUnits;
  const utilizationPercent =
    totalUnits === 0 ? 0 : Math.round((allocatedUnits / totalUnits) * 100);

  // 2. Extract license IDs
  const myLicenseIds = myLicenses.map((l) => l._id);

  // 3. Get ALL child licenses (with product filter applied)
  const childFilter = {
    parentLicenseId: { $in: myLicenseIds },
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    childFilter.productId = productId;
  }

  const childLicenses = await lisenceModel.find(childFilter)
    .populate("ownerUserId", "name email role")
    .populate("licenseTypeId", "name")
    .populate({
      path: "productId",
      select: "name"
    })
    .lean();

  // 4. Separate channel partners and direct customers
  const channelPartnerLicenses = childLicenses.filter(
    (l) => l.ownerUserId?.role === "channel_partner"
  );

  const directCustomerLicenses = childLicenses.filter(
    (l) => l.ownerUserId?.role === "customer"
  );

  // 5. Count UNIQUE channel partners by userId
  const uniqueChannelPartnerIds = new Set(
    channelPartnerLicenses.map((l) => l.ownerUserId._id.toString())
  );
  const channelPartnersCount = uniqueChannelPartnerIds.size;

  // 6. Get channel partner license IDs for fetching their customers
  const cpLicenseIds = channelPartnerLicenses.map((l) => l._id);

  console.log("=== DISTRIBUTOR DASHBOARD DEBUG ===");
  console.log("Product Filter:", productId || "None");
  console.log("My License IDs:", myLicenseIds.map(id => id.toString()));
  console.log("CP License IDs:", cpLicenseIds.map(id => id.toString()));

  // 7. Get all customer licenses allocated by channel partners (with product filter)
  const cpCustomerFilter = {
    parentLicenseId: { $in: cpLicenseIds },
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    cpCustomerFilter.productId = productId;
  }

  if (startDate && endDate) {
    cpCustomerFilter.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999))
    };
  }

  const cpCustomerLicenses = await lisenceModel.find(cpCustomerFilter)
    .populate("ownerUserId", "name email role")
    .populate("licenseTypeId", "name")
    .populate({
      path: "productId",
      select: "name"
    })
    .lean();

  console.log("CP Customer Licenses Found:", cpCustomerLicenses.length);

  // 8. Generate detailed CP usage with correct metrics
  const cpUserMap = new Map();

  channelPartnerLicenses.forEach((cpLicense) => {
    const userId = cpLicense.ownerUserId._id.toString();
    
    if (!cpUserMap.has(userId)) {
      cpUserMap.set(userId, {
        userId: userId,
        user: cpLicense.ownerUserId.name,
        email: cpLicense.ownerUserId.email,
        role: "channel_partner",
        allocated: 0,
        cpLicenseIds: [],
      });
    }

    const cpData = cpUserMap.get(userId);
    cpData.allocated += cpLicense.totalUnits || 0;
    cpData.cpLicenseIds.push(cpLicense._id.toString());
  });

  // Calculate customer usage for each CP
  const customerUsage = [];

  for (const cpData of cpUserMap.values()) {
    const customersUnderThisCP = cpCustomerLicenses.filter((custLic) => {
      const parentId = custLic.parentLicenseId?.toString();
      return cpData.cpLicenseIds.includes(parentId);
    });

    const uniqueCustomerIds = new Set(
      customersUnderThisCP
        .filter((c) => c.ownerUserId?.role === "customer" && c.ownerUserId?._id)
        .map((c) => c.ownerUserId._id.toString())
    );

    const allocatedToCustomers = customersUnderThisCP.reduce(
      (sum, c) => sum + (c.totalUnits || 0),
      0
    );

    customerUsage.push({
      user: cpData.user,
      email: cpData.email,
      role: cpData.role,
      userId: cpData.userId,
      allocated: cpData.allocated,
      currentUsage: allocatedToCustomers,
      customerCount: uniqueCustomerIds.size,
      utilization:
        cpData.allocated === 0
          ? 0
          : Math.round((allocatedToCustomers / cpData.allocated) * 100),
    });
  }

  customerUsage.sort((a, b) => b.utilization - a.utilization);

  // 9. Calculate total unique customers
  const allCustomersFromCPs = new Set(
    cpCustomerLicenses
      .filter((c) => c.ownerUserId?.role === "customer")
      .map((c) => c.ownerUserId._id.toString())
  );

  const directCustomerIds = new Set(
    directCustomerLicenses
      .filter((c) => c.ownerUserId?.role === "customer")
      .map((c) => c.ownerUserId._id.toString())
  );

  const totalCustomersCount = new Set([
    ...allCustomersFromCPs,
    ...directCustomerIds
  ]).size;

  // 10. Format direct customers for the table
  const directCustomers = directCustomerLicenses.map((license) => ({
    customerName: license.ownerUserId?.name || "Unknown",
    email: license.ownerUserId?.email || "N/A",
    productName: license.productId?.name || "N/A",
    licenseType: license.licenseTypeId?.name || "N/A",
    licensesAllocated: license.totalUnits || 0,
    status: license.status 
      ? license.status.charAt(0).toUpperCase() + license.status.slice(1).toLowerCase()
      : "Unknown"
  }));

  // 11. Generate product-wise license breakdown
const productLicenseMap = new Map();

console.log('🔍 Sample license structure:', myLicenses[0] ? {
  licenseTypeId: myLicenses[0].licenseTypeId,
  productId: myLicenses[0].productId,
  totalUnits: myLicenses[0].totalUnits
} : 'No licenses');

myLicenses.forEach((license) => {
  // ✅ Use productId.name (the actual product like "Tally_Connector")
  // If not available, fall back to licenseTypeId.name
  const productName = license.productId?.name || license.licenseTypeId?.name || "Unknown Product";

     console.log('📦 Processing license:', {
    productName,
    licenseTypeIdName: license.licenseTypeId?.name,
    productIdName: license.productId?.name,
    totalUnits: license.totalUnits
  });
    
    if (!productLicenseMap.has(productName)) {
      productLicenseMap.set(productName, {
        name: productName,
        total: 0,
        allocated: 0,
        remaining: 0
      });
    }

    

    const product = productLicenseMap.get(productName);
    product.total += license.totalUnits || 0;
    product.allocated += license.allocatedUnits || 0;
  });

  const productLicenses = Array.from(productLicenseMap.values()).map(product => ({
    ...product,
    remaining: product.total - product.allocated
  }));

  console.log('📦 Product Licenses Generated:', productLicenses);
  // 12. Generate monthly trend for distributor
  console.log('🎯 ABOUT TO CALL generateMonthlyTrendForDistributor');
  console.log('   userId:', userId);
  console.log('   productId:', productId);
  const monthlyTrend = await generateMonthlyTrendForDistributor(userId, productId);
  console.log('🎯 RETURNED FROM generateMonthlyTrendForDistributor');
  console.log('   monthlyTrend length:', monthlyTrend?.length);

  return {
    summary: {
      licenseBalance: remainingUnits,
      totalAllocated: allocatedUnits,
      utilizationPercent,
      channelPartners: channelPartnersCount,
      totalCustomers: totalCustomersCount,
    },
    customerUsage,
    directCustomers,
    productLicenses,
    monthlyTrend
  };
};

// ============================================================================
// PARTNER CUSTOMERS SERVICE WITH PRODUCT FILTER
// ============================================================================
export const getPartnerCustomersService = async (partnerUserId, productId = null) => {
  const baseFilter = {
    ownerUserId: partnerUserId,
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    baseFilter.productId = productId;
  }

  const partnerLicenses = await lisenceModel.find(baseFilter).lean();

  if (partnerLicenses.length === 0) {
    return { customers: [] };
  }

  const partnerLicenseIds = partnerLicenses.map(l => l._id);

  const customerFilter = {
    parentLicenseId: { $in: partnerLicenseIds },
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    customerFilter.productId = productId;
  }

  const customerLicenses = await lisenceModel.find(customerFilter)
    .populate("ownerUserId", "name email role")
    .populate("licenseTypeId", "name")
    .populate({
      path: "productId",
      select: "name"
    })
    .lean();

  // One row per customer per product (queued renewals and older licenses fold into it)
  const customers = oneEntryPerCustomerProduct(customerLicenses.filter(l => l.ownerUserId?.role === "customer"))
    .map(license => {
      const status = license.status
        ? license.status.charAt(0).toUpperCase() + license.status.slice(1).toLowerCase()
        : "Unknown";
      const queued = license.queuedLicenses.length;
      return {
        customerName: license.ownerUserId?.name || "Unknown",
        customerEmail: license.ownerUserId?.email || "N/A",
        productName: license.productId?.name || "N/A",
        licenseType: license.licenseTypeId?.name || "N/A",
        licensesAllocated: license.totalUnits || 0,
        status: queued ? `${status} (+${queued} queued)` : status,
        queuedLicenses: license.queuedLicenses,
      };
    });

  return { customers };
};

// ============================================================================
// CHANNEL PARTNER DASHBOARD WITH PRODUCT FILTER
// ============================================================================
export const getChannelPartnerDashboard = async (userId, days = 30, productId = null, startDate = null, endDate = null) => {
  const baseFilter = { 
    ownerUserId: userId,
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    baseFilter.productId = productId;
  }

  if (startDate && endDate) {
    baseFilter.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999))
    };
  }
  
  const myLicenses = await lisenceModel.find(baseFilter)
    .populate("licenseTypeId")
    .populate("productId") // ✅ Add this
    .lean();

  if (myLicenses.length === 0) {
    return {
      success: true,
      message: "No dashboard data found",
      summary: {
        licenseBalance: 0,
        totalAllocated: 0,
        utilizationPercent: 0,
        activeCustomers: 0,
      },
      customerUsage: [],
      trendData: [],
      productLicenses: [], // ✅ Add this
    };
  }

  const totalUnits = myLicenses.reduce((sum, lic) => sum + lic.totalUnits, 0);
  const allocatedUnits = myLicenses.reduce(
    (sum, lic) => sum + lic.allocatedUnits,
    0
  );

  const remainingUnits = totalUnits - allocatedUnits;
  const utilizationPercent =
    totalUnits === 0 ? 0 : Math.round((allocatedUnits / totalUnits) * 100);

  const cpLicenseIds = myLicenses.map((l) => l._id);

  const customerFilter = {
    parentLicenseId: { $in: cpLicenseIds },
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    customerFilter.productId = productId;
  }

  const customerLicenses = await lisenceModel.find(customerFilter)
    .populate("ownerUserId", "name email role createdAt")
    .lean();

  const customerMap = new Map();

  customerLicenses
    .filter((l) => l.ownerUserId?.role === "customer" && l.ownerUserId?.email)
    .forEach((lic) => {
      const customerEmail = lic.ownerUserId.email;
      
      if (!customerMap.has(customerEmail)) {
        customerMap.set(customerEmail, {
          user: lic.ownerUserId.name,
          email: customerEmail,
          role: lic.ownerUserId.role,
          allocated: 0,
          currentUsage: 0,
        });
      }

      const customer = customerMap.get(customerEmail);
      customer.allocated += lic.totalUnits || 0;
      customer.currentUsage += lic.usedUnits || 0;
    });

  const customerUsage = Array.from(customerMap.values()).map((customer) => {
    const utilization =
      customer.allocated > 0
        ? Number(((customer.currentUsage / customer.allocated) * 100).toFixed(2))
        : 0;

    return {
      ...customer,
      utilization,
    };
  });

  const activeCustomers = customerMap.size;
  const trendData = await generateTrendData(cpLicenseIds, days, productId);

  // ✅ ADD PRODUCT BREAKDOWN
  const productLicenseMap = new Map();

  myLicenses.forEach((license) => {
    const productName = license.productId?.name || license.licenseTypeId?.name || "Unknown Product";
    
    if (!productLicenseMap.has(productName)) {
      productLicenseMap.set(productName, {
        productName: productName,
        totalUnits: 0,
        allocatedUnits: 0,
        availableUnits: 0
      });
    }

    const product = productLicenseMap.get(productName);
    product.totalUnits += license.totalUnits || 0;
    product.allocatedUnits += license.allocatedUnits || 0;
  });

  const productLicenses = Array.from(productLicenseMap.values()).map(product => ({
    ...product,
    availableUnits: product.totalUnits - product.allocatedUnits
  }));

  return {
    summary: {
      licenseBalance: remainingUnits,
      totalAllocated: allocatedUnits,
      utilizationPercent,
      activeCustomers,
    },
    customerUsage,
    trendData,
    productLicenses, // ✅ Add this
  };
};

// ============================================================================
// HELPER: Generate Trend Data with Product Filter
// ============================================================================
async function generateTrendData(cpLicenseIds, days, productId = null) {
  const trendData = [];
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const allocFilter = {
    parentLicenseId: { $in: cpLicenseIds },
    createdAt: { $gte: startDate, $lte: endDate },
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    allocFilter.productId = productId;
  }

  const allocations = await lisenceModel.find(allocFilter)
    .select('createdAt ownerUserId')
    .populate('ownerUserId', 'email role')
    .lean();

  for (let i = 0; i < days; i++) {
    const currentDate = new Date(startDate);
    currentDate.setDate(currentDate.getDate() + i);
    
    const nextDate = new Date(currentDate);
    nextDate.setDate(nextDate.getDate() + 1);
    
    const dayAllocations = allocations.filter(alloc => {
      const allocDate = new Date(alloc.createdAt);
      return allocDate >= currentDate && allocDate < nextDate;
    });

    const uniqueEmails = new Set(
      dayAllocations
        .filter(a => a.ownerUserId?.email && a.ownerUserId?.role === 'customer')
        .map(a => a.ownerUserId.email)
    );

    trendData.push({
      date: currentDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      allocations: uniqueEmails.size,
    });
  }

  return trendData;
}

// GENERATE PRODUCT BREAKDOWN - NETWORK-WIDE
async function generateProductBreakdown(companyLicenses, productId = null) {
  const productMap = new Map();

  // Map company's root licenses by product
  companyLicenses.forEach((license) => {
    const productName = license.productId?.name || 
                       license.licenseTypeId?.name || 
                       "Unknown Product";
    const pId = license.productId?._id?.toString() || 
                license.licenseTypeId?._id?.toString() || 
                "unknown";
    
    if (!productMap.has(pId)) {
      productMap.set(pId, {
        productName: productName,
        productId: pId,
        totalUnits: 0,
        allocatedUnits: 0, // ✅ Will calculate from direct children
        availableUnits: 0,
      });
    }

    const product = productMap.get(pId);
    product.totalUnits += license.totalUnits || 0;
  });

  // ✅ Calculate allocations from company pool for each product
  for (const [pId, product] of productMap) {
    // Get company's root license IDs for this product
    const rootLicenseIds = companyLicenses
      .filter(lic => {
        const licProductId = lic.productId?._id?.toString() || 
                            lic.licenseTypeId?._id?.toString();
        return licProductId === pId;
      })
      .map(lic => lic._id);

    // ✅ Get ONLY direct children of company's root licenses for this product
    const directChildrenFilter = {
      parentLicenseId: { $in: rootLicenseIds }, // ✅ Company's direct children only
      status: { $ne: 'revoked' }
    };

    const directChildren = await lisenceModel.find(directChildrenFilter).lean();
    
    // ✅ Sum totalUnits of direct children (what company allocated)
    product.allocatedUnits = directChildren.reduce(
      (sum, lic) => sum + (lic.totalUnits || 0), 0
    );
    
    product.availableUnits = product.totalUnits - product.allocatedUnits;
  }

  const breakdown = Array.from(productMap.values());
  return breakdown.sort((a, b) => b.totalUnits - a.totalUnits);
}

// ============================================================================
// COMPANY DASHBOARD WITH PRODUCT FILTER
// ============================================================================
export const getCompanyDashboard = async (userId, productId = null, startDate = null, endDate = null) => {
  try {
    console.log('\n🔵 ========== COMPANY DASHBOARD START ==========');
    console.log('Company User ID:', userId);
    console.log('Product Filter:', productId || 'None');
    console.log('Date Range:', startDate && endDate ? `${startDate} to ${endDate}` : 'All time');
    
    const companyUser = await userModel.findById(userId).lean();

    // ✅ DON'T filter by date here - get ALL company licenses
    const baseFilter = {
      ownerUserId: userId,
      parentLicenseId: null,
      status: { $ne: 'revoked' }
    };
    
    if (productId) {
      baseFilter.productId = productId;
    }

    const companyLicenses = await lisenceModel.find(baseFilter)
      .populate("licenseTypeId")
      .populate("productId")
      .lean();

    console.log('Company Licenses Found:', companyLicenses.length);

    if (companyLicenses.length === 0) {
      return {
        success: true,
        message: "No company license data found",
        companyName: companyUser?.name || "Company",
        summary: {
          totalLicensePool: 0,
          allocatedLicenses: 0,
          utilizationPercent: 0,
          activeDistributors: 0,
          newDistributorsThisMonth: 0,
          activeChannelPartners: 0,
          newChannelPartnersThisMonth: 0,
          activeCustomers: 0,
          newCustomersThisMonth: 0,
          totalProducts: 0,
        },
        monthlyTrend: [],
        distributorDetails: [],
        channelPartnerDetails: [],
        productBreakdown: [],
        allocationBreakdown: null,
      };
    }

    const totalLicensePool = companyLicenses.reduce(
      (sum, lic) => sum + lic.totalUnits, 0
    );

    const companyLicenseIds = companyLicenses.map((l) => l._id);

    // ✅ NOW apply date filter to ALLOCATIONS (child licenses)
    const childFilter = {
      parentLicenseId: { $in: companyLicenseIds },
      status: { $ne: 'revoked' }
    };
    
    if (productId) {
      childFilter.productId = productId;
    }

    // ✅ Filter allocations by date range
    if (startDate && endDate) {
      childFilter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999))
      };
    }

    const firstLevelChildren = await lisenceModel.find(childFilter)
      .populate("ownerUserId", "name email role createdAt _id")
      .lean();

    console.log('First Level Children Found (filtered by date):', firstLevelChildren.length);

    // ✅ Rest of the code continues with filtered data...
    const actualAllocatedLicenses = firstLevelChildren.reduce(
      (sum, lic) => sum + (lic.totalUnits || 0), 0
    );

    console.log('💰 ALLOCATION SUMMARY:');
    console.log('   Total Company Pool:', totalLicensePool);
    console.log('   Allocated in Date Range:', actualAllocatedLicenses);
    console.log('   Date Range:', startDate && endDate ? `${startDate} to ${endDate}` : 'All time');

    const utilizationPercent =
      totalLicensePool === 0
        ? 0
        : Math.round((actualAllocatedLicenses / totalLicensePool) * 100);

    const uniqueProductNames = new Set();
    
    companyLicenses.forEach(lic => {
      if (lic.productId?.name) {
        uniqueProductNames.add(lic.productId.name);
      } 
      else if (lic.licenseTypeId?.name) {
        uniqueProductNames.add(lic.licenseTypeId.name);
      }
    });
    
    const totalProducts = productId ? 1 : uniqueProductNames.size;

    const distributorLicenses = firstLevelChildren.filter(
      l => l.ownerUserId?.role === 'distributor'
    );

    const directChannelPartnerLicenses = firstLevelChildren.filter(
      l => l.ownerUserId?.role === 'channel_partner'
    );

    const directCustomerLicenses = firstLevelChildren.filter(
      l => l.ownerUserId?.role === 'customer'
    );

    const distributorUsers = new Set(
      distributorLicenses
        .filter(l => l.ownerUserId?._id)
        .map(l => l.ownerUserId._id.toString())
    );

    const activeDistributors = distributorUsers.size;
    const distributorLicenseIds = distributorLicenses.map(l => l._id);

    const secondLevelFilter = {
      parentLicenseId: { $in: distributorLicenseIds },
      status: { $ne: 'revoked' }
    };
    
    if (productId) {
      secondLevelFilter.productId = productId;
    }

    const secondLevelChildren = await lisenceModel.find(secondLevelFilter)
      .populate("ownerUserId", "name email role createdAt _id")
      .lean();

    const cpFromDistributorLicenses = secondLevelChildren.filter(
      l => l.ownerUserId?.role === 'channel_partner'
    );

    const customerFromDistributorLicenses = secondLevelChildren.filter(
      l => l.ownerUserId?.role === 'customer'
    );

    const allChannelPartnerLicenses = [
      ...directChannelPartnerLicenses,
      ...cpFromDistributorLicenses
    ];

    const channelPartnerUsers = new Set(
      allChannelPartnerLicenses
        .filter(l => l.ownerUserId?._id)
        .map(l => l.ownerUserId._id.toString())
    );

    const activeChannelPartners = channelPartnerUsers.size;
    const allChannelPartnerLicenseIds = allChannelPartnerLicenses.map(l => l._id);

    const thirdLevelFilter = {
      parentLicenseId: { $in: allChannelPartnerLicenseIds },
      status: { $ne: 'revoked' }
    };
    
    if (productId) {
      thirdLevelFilter.productId = productId;
    }

    const thirdLevelChildren = await lisenceModel.find(thirdLevelFilter)
      .populate("ownerUserId", "name email role createdAt _id")
      .lean();

    const customerFromCPLicenses = thirdLevelChildren.filter(
      l => l.ownerUserId?.role === 'customer'
    );

    const allCustomerLicenses = [
      ...directCustomerLicenses,
      ...customerFromDistributorLicenses,
      ...customerFromCPLicenses
    ];

    const customerUsers = new Set(
      allCustomerLicenses
        .filter(l => l.ownerUserId?._id && l.status === 'active')
        .map(l => l.ownerUserId._id.toString())
    );

    const activeCustomers = customerUsers.size;

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    const newDistributorsThisMonth = new Set(
      distributorLicenses
        .filter((l) => {
          const user = l.ownerUserId;
          if (!user?.createdAt) return false;
          const createdDate = new Date(user.createdAt);
          return createdDate.getMonth() === currentMonth && createdDate.getFullYear() === currentYear;
        })
        .map(l => l.ownerUserId._id.toString())
    ).size;

    const newChannelPartnersThisMonth = new Set(
      allChannelPartnerLicenses
        .filter((l) => {
          const user = l.ownerUserId;
          if (!user?.createdAt) return false;
          const createdDate = new Date(user.createdAt);
          return createdDate.getMonth() === currentMonth && createdDate.getFullYear() === currentYear;
        })
        .map(l => l.ownerUserId._id.toString())
    ).size;

    const newCustomersThisMonth = new Set(
      allCustomerLicenses
        .filter((l) => {
          const user = l.ownerUserId;
          if (!user?.createdAt) return false;
          const createdDate = new Date(user.createdAt);
          return createdDate.getMonth() === currentMonth && createdDate.getFullYear() === currentYear;
        })
        .map(l => l.ownerUserId._id.toString())
    ).size;

    const monthlyTrend = await generateMonthlyTrendWithAllocations(userId, productId, startDate, endDate);
    const distributorDetails = await generateDistributorDetailsFixed(
      distributorLicenses,
      allChannelPartnerLicenses,
      allCustomerLicenses
    );

    const channelPartnerDetails = await generateChannelPartnerDetailsFixed(
      allChannelPartnerLicenses,
      allCustomerLicenses
    );

    const productBreakdown = await generateProductBreakdown(companyLicenses, productId);

    const allocationBreakdown = await generateAllocationBreakdown(
      distributorLicenses,
      directChannelPartnerLicenses,
      directCustomerLicenses
    );

    console.log('🔵 ========== COMPANY DASHBOARD END ==========\n');

    return {
      companyName: companyUser?.name || "Company",
      summary: {
        totalLicensePool,
        allocatedLicenses: actualAllocatedLicenses, // ✅ Now shows only company pool deductions
        utilizationPercent,
        activeDistributors,
        newDistributorsThisMonth,
        activeChannelPartners,
        newChannelPartnersThisMonth,
        activeCustomers,
        newCustomersThisMonth,
        totalProducts,
      },
      monthlyTrend: monthlyTrend || [],
      distributorDetails,
      channelPartnerDetails,
      productBreakdown,
      allocationBreakdown,
    };
  } catch (error) {
    console.error('❌ ERROR in getCompanyDashboard:', error);
    throw error;
  }
};

// ============================================================================
// GENERATE ALLOCATION BREAKDOWN 
// ============================================================================
async function generateAllocationBreakdown(
  distributorLicenses,
  directChannelPartnerLicenses,
  directCustomerLicenses
) {
  // ✅ STEP 1: Direct allocations from company pool
  const toDistributors = distributorLicenses.reduce(
    (sum, lic) => sum + (lic.totalUnits || 0), 0
  );

  const directToChannelPartners = directChannelPartnerLicenses.reduce(
    (sum, lic) => sum + (lic.totalUnits || 0), 0
  );

  const directToCustomers = directCustomerLicenses.reduce(
    (sum, lic) => sum + (lic.totalUnits || 0), 0
  );

  // ✅ STEP 2: Get ALL licenses allocated to CPs (including via distributors)
  const distributorLicenseIds = distributorLicenses.map(l => l._id);
  
  const cpFromDistributors = await lisenceModel.find({
    parentLicenseId: { $in: distributorLicenseIds },
    status: { $ne: 'revoked' }
  })
  .populate("ownerUserId", "role")
  .lean();

  const cpFromDistributorsFiltered = cpFromDistributors.filter(
    l => l.ownerUserId?.role === 'channel_partner'
  );

  const cpFromDistributorsTotal = cpFromDistributorsFiltered.reduce(
    (sum, lic) => sum + (lic.totalUnits || 0), 0
  );

  // ✅ STEP 3: Get ALL licenses allocated to customers (from all sources)
  const allCPLicenses = [...directChannelPartnerLicenses, ...cpFromDistributorsFiltered];
  const allCPLicenseIds = allCPLicenses.map(l => l._id);

  // Customers from CPs
  const customersFromCPs = await lisenceModel.find({
    parentLicenseId: { $in: allCPLicenseIds },
    status: { $ne: 'revoked' }
  })
  .populate("ownerUserId", "role")
  .lean();

  const customersFromCPsFiltered = customersFromCPs.filter(
    l => l.ownerUserId?.role === 'customer'
  );

  const customersFromCPsTotal = customersFromCPsFiltered.reduce(
    (sum, lic) => sum + (lic.totalUnits || 0), 0
  );

  // Customers directly from distributors
  const customersFromDistributors = cpFromDistributors.filter(
    l => l.ownerUserId?.role === 'customer'
  );

  const customersFromDistributorsTotal = customersFromDistributors.reduce(
    (sum, lic) => sum + (lic.totalUnits || 0), 0
  );

  // ✅ STEP 4: Calculate totals
  const totalToChannelPartners = directToChannelPartners + cpFromDistributorsTotal;
  const totalToCustomers = directToCustomers + customersFromDistributorsTotal + customersFromCPsTotal;

  const networkTotal = toDistributors + totalToChannelPartners + totalToCustomers;

  console.log('📊 Allocation Breakdown (Network-Wide):', {
    toDistributors,
    toChannelPartners: totalToChannelPartners,
    toCustomers: totalToCustomers,
    breakdown: {
      directCPs: directToChannelPartners,
      cpsViaDistributors: cpFromDistributorsTotal,
      directCustomers: directToCustomers,
      customersViaDistributors: customersFromDistributorsTotal,
      customersViaCPs: customersFromCPsTotal
    },
    total: networkTotal
  });

  return {
    toDistributors,
    toChannelPartners: totalToChannelPartners,
    toCustomers: totalToCustomers,
    directCustomers: directToCustomers,
    total: networkTotal
  };
}

// ============================================================================
//  MONTHLY TREND WITH NETWORK ALLOCATIONS
// ============================================================================
async function generateMonthlyTrendWithAllocations(userId, productId = null, startDate = null, endDate = null) {
  try {
    const monthlyData = [];
    
    // ✅ Use provided date range or default to last 6 months
    const now = endDate ? new Date(endDate) : new Date();
    const start = startDate ? new Date(startDate) : new Date(now.getFullYear(), now.getMonth() - 5, 1);
    
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // ✅ Calculate number of months between start and end
    const monthsDiff = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()) + 1;
    const monthsToShow = Math.min(Math.max(monthsDiff, 1), 12); // Min 1, Max 12 months

    for (let i = monthsToShow - 1; i >= 0; i--) {
      const targetDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0, 23, 59, 59);
      const monthStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), 1, 0, 0, 0);
      const monthName = monthNames[targetDate.getMonth()];

      // ✅ Skip months outside the requested range
      if (startDate && monthEnd < new Date(startDate)) continue;
      if (endDate && monthStart > new Date(endDate)) continue;

      // Get company pool (always cumulative up to month end)
      const licenseFilter = {
        ownerUserId: userId,
        parentLicenseId: null,
        createdAt: { $lte: monthEnd },
        status: { $ne: 'revoked' }
      };
      
      if (productId) {
        licenseFilter.productId = productId;
      }

      const licensesUpToMonth = await lisenceModel.find(licenseFilter).lean();
      
      const companyPool = licensesUpToMonth.reduce(
        (sum, lic) => sum + (lic.totalUnits || 0), 0
      );

      const companyLicenseIds = licensesUpToMonth.map(l => l._id);

      // ✅ Get allocations CREATED in this specific month
      const networkAllocationFilter = {
        createdAt: { 
          $gte: monthStart,
          $lte: monthEnd 
        },
        status: { $ne: 'revoked' },
        parentLicenseId: { $ne: null }
      };
      
      if (productId) {
        networkAllocationFilter.productId = productId;
      }

      const monthlyAllocations = await lisenceModel.find(networkAllocationFilter)
        .select('totalUnits ownerUserId')
        .populate('ownerUserId', 'role')
        .lean();

      // Count allocations by level
      const allocationsByLevel = {
        toDistributors: 0,
        toChannelPartners: 0,
        toCustomers: 0,
        total: 0
      };

      monthlyAllocations.forEach(license => {
        const role = license.ownerUserId?.role;
        const units = license.totalUnits || 0;
        
        if (role === 'distributor') {
          allocationsByLevel.toDistributors += units;
          allocationsByLevel.total += units;
        } else if (role === 'channel_partner') {
          allocationsByLevel.toChannelPartners += units;
          allocationsByLevel.total += units;
        } else if (role === 'customer') {
          allocationsByLevel.toCustomers += units;
          allocationsByLevel.total += units;
        }
      });

      // Cumulative user counts (same as before)
      const firstLevelFilter = {
        parentLicenseId: { $in: companyLicenseIds },
        createdAt: { $lte: monthEnd },
        status: { $ne: 'revoked' }
      };
      
      if (productId) {
        firstLevelFilter.productId = productId;
      }

      const firstLevel = await lisenceModel.find(firstLevelFilter)
        .populate("ownerUserId", "role _id")
        .lean();

      const distributorLicenses = firstLevel.filter(l => l.ownerUserId?.role === 'distributor');
      const directCPLicenses = firstLevel.filter(l => l.ownerUserId?.role === 'channel_partner');
      const directCustomerLicenses = firstLevel.filter(l => l.ownerUserId?.role === 'customer');

      const uniqueDistributors = new Set(
        distributorLicenses
          .filter(l => l.ownerUserId?._id)
          .map(l => l.ownerUserId._id.toString())
      );

      const distributorCount = uniqueDistributors.size;
      const distributorLicenseIds = distributorLicenses.map(l => l._id);

      const secondLevelFilter = {
        parentLicenseId: { $in: distributorLicenseIds },
        createdAt: { $lte: monthEnd },
        status: { $ne: 'revoked' }
      };
      
      if (productId) {
        secondLevelFilter.productId = productId;
      }

      const secondLevel = await lisenceModel.find(secondLevelFilter)
        .populate("ownerUserId", "role _id")
        .lean();

      const cpFromDistributors = secondLevel.filter(l => l.ownerUserId?.role === 'channel_partner');
      const customersFromDistributors = secondLevel.filter(l => l.ownerUserId?.role === 'customer');

      const allCPLicenses = [...directCPLicenses, ...cpFromDistributors];
      
      const uniqueChannelPartners = new Set(
        allCPLicenses
          .filter(l => l.ownerUserId?._id)
          .map(l => l.ownerUserId._id.toString())
      );

      const channelPartnerCount = uniqueChannelPartners.size;
      const allCPLicenseIds = allCPLicenses.map(l => l._id);

      const thirdLevelFilter = {
        parentLicenseId: { $in: allCPLicenseIds },
        createdAt: { $lte: monthEnd },
        status: { $ne: 'revoked' }
      };
      
      if (productId) {
        thirdLevelFilter.productId = productId;
      }

      const thirdLevel = await lisenceModel.find(thirdLevelFilter)
        .populate("ownerUserId", "role _id")
        .lean();

      const customersFromCPs = thirdLevel.filter(l => l.ownerUserId?.role === 'customer');

      const allCustomerLicenses = [
        ...directCustomerLicenses,
        ...customersFromDistributors,
        ...customersFromCPs
      ];
      
      const uniqueCustomers = new Set(
        allCustomerLicenses
          .filter(l => l.ownerUserId?._id)
          .map(l => l.ownerUserId._id.toString())
      );

      const customerCount = uniqueCustomers.size;
      const totalUsers = distributorCount + channelPartnerCount + customerCount;

       monthlyData.push({
        month: monthName,
        newAllocations: allocationsByLevel.total,
        toDistributors: allocationsByLevel.toDistributors,
        toChannelPartners: allocationsByLevel.toChannelPartners,
        toCustomers: allocationsByLevel.toCustomers,
        companyPool: companyPool,
        users: totalUsers || 0,
        distributors: distributorCount || 0,
        channelPartners: channelPartnerCount || 0,
        customers: customerCount || 0
      });
    }

    return monthlyData;
  } catch (error) {
    console.error('❌ ERROR in generateMonthlyTrendWithAllocations:', error);
    return [];
  }
}


// ============================================================================
// MONTHLY TREND WITH PRODUCT FILTER
// ============================================================================
async function generateMonthlyTrendFixed(userId, productId = null) {
  try {
    const monthlyData = [];
    const now = new Date();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    for (let i = 5; i >= 0; i--) {
      const targetDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0, 23, 59, 59);
      const monthName = monthNames[targetDate.getMonth()];

      const licenseFilter = {
        ownerUserId: userId,
        parentLicenseId: null,
        createdAt: { $lte: monthEnd },
        status: { $ne: 'revoked' }
      };
      
      if (productId) {
        licenseFilter.productId = productId;
      }

      const licensesUpToMonth = await lisenceModel.find(licenseFilter).lean();

      const allocated = licensesUpToMonth.reduce(
        (sum, lic) => sum + (lic.allocatedUnits || 0), 0
      );

      const companyLicenseIds = licensesUpToMonth.map(l => l._id);

      const firstLevelFilter = {
        parentLicenseId: { $in: companyLicenseIds },
        createdAt: { $lte: monthEnd },
        status: { $ne: 'revoked' }
      };
      
      if (productId) {
        firstLevelFilter.productId = productId;
      }

      const firstLevel = await lisenceModel.find(firstLevelFilter)
        .populate("ownerUserId", "role _id")
        .lean();

      const distributorLicenses = firstLevel.filter(l => l.ownerUserId?.role === 'distributor');
      const directCPLicenses = firstLevel.filter(l => l.ownerUserId?.role === 'channel_partner');
      const directCustomerLicenses = firstLevel.filter(l => l.ownerUserId?.role === 'customer');

      const uniqueDistributors = new Set(
        distributorLicenses
          .filter(l => l.ownerUserId?._id)
          .map(l => l.ownerUserId._id.toString())
      );

      const distributorCount = uniqueDistributors.size;
      const distributorLicenseIds = distributorLicenses.map(l => l._id);

      const secondLevelFilter = {
        parentLicenseId: { $in: distributorLicenseIds },
        createdAt: { $lte: monthEnd },
        status: { $ne: 'revoked' }
      };
      
      if (productId) {
        secondLevelFilter.productId = productId;
      }

      const secondLevel = await lisenceModel.find(secondLevelFilter)
        .populate("ownerUserId", "role _id")
        .lean();

      const cpFromDistributors = secondLevel.filter(l => l.ownerUserId?.role === 'channel_partner');
      const customersFromDistributors = secondLevel.filter(l => l.ownerUserId?.role === 'customer');

      const allCPLicenses = [...directCPLicenses, ...cpFromDistributors];
      
      const uniqueChannelPartners = new Set(
        allCPLicenses
          .filter(l => l.ownerUserId?._id)
          .map(l => l.ownerUserId._id.toString())
      );

      const channelPartnerCount = uniqueChannelPartners.size;
      const allCPLicenseIds = allCPLicenses.map(l => l._id);

      const thirdLevelFilter = {
        parentLicenseId: { $in: allCPLicenseIds },
        createdAt: { $lte: monthEnd },
        status: { $ne: 'revoked' }
      };
      
      if (productId) {
        thirdLevelFilter.productId = productId;
      }

      const thirdLevel = await lisenceModel.find(thirdLevelFilter)
        .populate("ownerUserId", "role _id")
        .lean();

      const customersFromCPs = thirdLevel.filter(l => l.ownerUserId?.role === 'customer');

      const allCustomerLicenses = [
        ...directCustomerLicenses,
        ...customersFromDistributors,
        ...customersFromCPs
      ];
      
      const uniqueCustomers = new Set(
        allCustomerLicenses
          .filter(l => l.ownerUserId?._id)
          .map(l => l.ownerUserId._id.toString())
      );

      const customerCount = uniqueCustomers.size;
      const totalUsers = distributorCount + channelPartnerCount + customerCount;

      monthlyData.push({
        month: monthName,
        allocated: allocated || 0,
        users: totalUsers || 0,
        distributors: distributorCount || 0,
        channelPartners: channelPartnerCount || 0,
        customers: customerCount || 0
      });
    }

    return monthlyData;
  } catch (error) {
    console.error('❌ ERROR in generateMonthlyTrendFixed:', error);
    return [];
  }
}

// ============================================================================
// DISTRIBUTOR DETAILS (No changes needed - already based on passed licenses)
// ============================================================================
async function generateDistributorDetailsFixed(
  distributorLicenses,
  allChannelPartnerLicenses,
  allCustomerLicenses
) {
  const distributorMap = new Map();

  for (const license of distributorLicenses) {
    const user = license.ownerUserId;
    if (!user || user.role !== 'distributor') continue;

    const userId = user._id.toString();
    
    if (!distributorMap.has(userId)) {
      distributorMap.set(userId, {
        userId: userId,
        name: user.name,
        email: user.email,
        allocatedLicenses: 0,
        usedLicenses: 0,
        availableLicenses: 0,
        utilizationPercent: 0,
        channelPartners: 0,
        customers: 0,
        distributorLicenseIds: [],
      });
    }

    const dist = distributorMap.get(userId);
    dist.allocatedLicenses += license.totalUnits || 0;
    dist.usedLicenses += license.allocatedUnits || 0;
    dist.distributorLicenseIds.push(license._id.toString());
  }

  const distributorDetails = [];
  
  for (const [userId, dist] of distributorMap) {
    const cpUnderThisDistributor = allChannelPartnerLicenses.filter(
      cpLic => dist.distributorLicenseIds.includes(cpLic.parentLicenseId?.toString())
    );

    const uniqueChannelPartners = new Set(
      cpUnderThisDistributor
        .filter(l => l.ownerUserId?._id)
        .map(l => l.ownerUserId._id.toString())
    );

    dist.channelPartners = uniqueChannelPartners.size;

    const cpLicenseIds = cpUnderThisDistributor.map(l => l._id.toString());
    
    const customersViaCPs = allCustomerLicenses.filter(
      custLic => cpLicenseIds.includes(custLic.parentLicenseId?.toString())
    );

    const directCustomers = allCustomerLicenses.filter(
      custLic => dist.distributorLicenseIds.includes(custLic.parentLicenseId?.toString())
    );

    const allCustomers = [...customersViaCPs, ...directCustomers];
    const uniqueCustomers = new Set(
      allCustomers
        .filter(l => l.ownerUserId?._id)
        .map(l => l.ownerUserId._id.toString())
    );

    dist.customers = uniqueCustomers.size;
    dist.availableLicenses = dist.allocatedLicenses - dist.usedLicenses;
    dist.utilizationPercent = dist.allocatedLicenses > 0
      ? Math.round((dist.usedLicenses / dist.allocatedLicenses) * 100)
      : 0;

    delete dist.distributorLicenseIds;
    distributorDetails.push(dist);
  }

  distributorDetails.sort((a, b) => b.utilizationPercent - a.utilizationPercent);
  return distributorDetails;
}

// ============================================================================
// CHANNEL PARTNER DETAILS (No changes needed - already based on passed licenses)
// ============================================================================
async function generateChannelPartnerDetailsFixed(
  allChannelPartnerLicenses,
  allCustomerLicenses
) {
  const cpMap = new Map();

  for (const license of allChannelPartnerLicenses) {
    const user = license.ownerUserId;
    if (!user || user.role !== 'channel_partner') continue;

    const userId = user._id.toString();
    
    if (!cpMap.has(userId)) {
      cpMap.set(userId, {
        userId: userId,
        name: user.name,
        email: user.email,
        allocatedLicenses: 0,
        usedLicenses: 0,
        availableLicenses: 0,
        utilizationPercent: 0,
        customers: 0,
        channelPartners: 0,
        cpLicenseIds: [],
      });
    }

    const cp = cpMap.get(userId);
    cp.allocatedLicenses += license.totalUnits || 0;
    cp.usedLicenses += license.allocatedUnits || 0;
    cp.cpLicenseIds.push(license._id.toString());
  }

  const cpDetails = [];
  
  for (const [userId, cp] of cpMap) {
    const customersUnderThisCP = allCustomerLicenses.filter(
      custLic => cp.cpLicenseIds.includes(custLic.parentLicenseId?.toString())
    );

    const uniqueCustomers = new Set(
      customersUnderThisCP
        .filter(l => l.ownerUserId?._id)
        .map(l => l.ownerUserId._id.toString())
    );

    cp.customers = uniqueCustomers.size;
    cp.availableLicenses = cp.allocatedLicenses - cp.usedLicenses;
    cp.utilizationPercent = cp.allocatedLicenses > 0
      ? Math.round((cp.usedLicenses / cp.allocatedLicenses) * 100)
      : 0;

    delete cp.cpLicenseIds;
    cpDetails.push(cp);
  }

  cpDetails.sort((a, b) => b.utilizationPercent - a.utilizationPercent);
  return cpDetails;
}

// ============================================================================
// DETAILED VIEWS WITH PRODUCT FILTER
// ============================================================================
export const getDistributorDetailedView = async (distributorUserId, productId = null,startDate = null, endDate = null) => {
  const baseFilter = {
    ownerUserId: distributorUserId,
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    baseFilter.productId = productId;
  }
   if (startDate && endDate) {
    baseFilter.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999))
    };
  }

  const distributorLicenses = await lisenceModel.find(baseFilter)
    .populate("licenseTypeId")
    .lean();

  if (distributorLicenses.length === 0) {
    return null;
  }

  const distributorLicenseIds = distributorLicenses.map(l => l._id);

  const cpFilter = {
    parentLicenseId: { $in: distributorLicenseIds },
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    cpFilter.productId = productId;
  }

  const channelPartnerLicenses = await lisenceModel.find(cpFilter)
    .populate("ownerUserId", "name email role")
    .lean();

  const cpLicenseIds = channelPartnerLicenses.map(l => l._id);

  const customerFilter = {
    parentLicenseId: { $in: cpLicenseIds },
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    customerFilter.productId = productId;
  }

  const customerLicenses = await lisenceModel.find(customerFilter)
    .populate("ownerUserId", "name email role")
    .lean();

  const channelPartnerMap = new Map();

  channelPartnerLicenses
    .filter(l => l.ownerUserId?.role === 'channel_partner')
    .forEach(license => {
      const userId = license.ownerUserId._id.toString();
      const licenseId = license._id.toString();

      if (!channelPartnerMap.has(userId)) {
        channelPartnerMap.set(userId, {
          name: license.ownerUserId.name,
          email: license.ownerUserId.email,
          allocated: 0,
          used: 0,
          licenseIds: []
        });
      }

      const cp = channelPartnerMap.get(userId);
      cp.allocated += license.totalUnits || 0;
      cp.used += license.allocatedUnits || 0;
      cp.licenseIds.push(licenseId);
    });

  const channelPartners = Array.from(channelPartnerMap.values()).map(cp => {
    const customersUnderCP = customerLicenses.filter(custLic => 
      cp.licenseIds.includes(custLic.parentLicenseId?.toString())
    );

    const uniqueCustomers = new Set(
      customersUnderCP
        .filter(l => l.ownerUserId?.role === 'customer')
        .map(l => l.ownerUserId._id.toString())
    );

    delete cp.licenseIds;

    return {
      ...cp,
      customers: uniqueCustomers.size
    };
  });

  const totalCustomers = new Set(
    customerLicenses
      .filter(l => l.ownerUserId?.role === 'customer')
      .map(l => l.ownerUserId._id.toString())
  ).size;

  return {
    channelPartners,
    totalCustomers
  };
};

export const getChannelPartnerDetailedView = async (cpUserId, productId = null,startDate = null, endDate = null) => {
  const baseFilter = {
    ownerUserId: cpUserId,
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    baseFilter.productId = productId;
  }

    if (startDate && endDate) {
    baseFilter.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999))
    };
  }


  const cpLicenses = await lisenceModel.find(baseFilter)
    .populate("licenseTypeId")
    .lean();

  if (cpLicenses.length === 0) {
    return null;
  }

  const cpLicenseIds = cpLicenses.map(l => l._id);

  const customerFilter = {
    parentLicenseId: { $in: cpLicenseIds },
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    customerFilter.productId = productId;
  }

  const customerLicenses = await lisenceModel.find(customerFilter)
    .populate("ownerUserId", "name email role")
    .lean();

  const customers = customerLicenses
    .filter(l => l.ownerUserId?.role === 'customer')
    .map(license => ({
      name: license.ownerUserId.name,
      email: license.ownerUserId.email,
      allocated: license.totalUnits || 0,
      used: license.usedUnits || 0,
    }));

  return {
    customers,
    totalCustomers: customers.length
  };
};

export const getCustomerDashboard = async (userId, productId = null) => {
  const baseFilter = { 
    ownerUserId: userId,
    status: { $ne: 'revoked' }
  };
  
  if (productId) {
    baseFilter.productId = productId;
  }

  const myLicenses = await lisenceModel.find(baseFilter)
    .populate("licenseTypeId")
    .lean();

  if (myLicenses.length === 0) {
    return {
      summary: {
        licenseBalance: 0,
        totalAllocated: 0,
        utilizationPercent: 0,
        activeUsers: 0,
      },
      usageData: [],
      features: [],
    };
  }

  const totalUnits = myLicenses.reduce((sum, lic) => sum + lic.totalUnits, 0);
  const usedUnits = myLicenses.reduce((sum, lic) => sum + lic.usedUnits, 0);
  const remainingUnits = totalUnits - usedUnits;
  const utilizationPercent =
    totalUnits === 0 ? 0 : Math.round((usedUnits / totalUnits) * 100);

  const usageData = myLicenses.map((lic) => ({
    month: new Date(lic.createdAt).toLocaleString("default", { month: "short" }),
    users: lic.usedUnits || 0,
    storage: lic.usedStorage || 0,
    api: lic.apiCalls || 0,
  }));

  const features = myLicenses[0].licenseTypeId?.features || [];

  return {
    summary: {
      licenseBalance: remainingUnits,
      totalAllocated: totalUnits,
      utilizationPercent,
      activeUsers: 1,
    },
    usageData,
    features,
  };
};

// ============================================================================
// GET PRODUCT LICENSE DETAILS FOR CHANNEL PARTNER
// ============================================================================
export const getProductLicenseDetailsCP = async (userId, productName) => {
  try {
    console.log('🔍 Fetching product license details for:', { userId, productName });

    // ✅ FIX: Ensure userId is a valid ObjectId
    if (!userId) {
      console.error('❌ No userId provided');
      return { licenses: [], totalFound: 0, error: 'No userId provided' };
    }

    // Get all licenses owned by the channel partner WITH FULL POPULATION
    const myLicenses = await lisenceModel.find({
      ownerUserId: userId,
      status: { $ne: 'revoked' }
    })
    .populate("licenseTypeId")
    .populate("productId")
    .lean();

    console.log('📦 Total licenses found:', myLicenses.length);
    console.log('🔍 First license sample:', myLicenses[0] ? {
      licenseTypeId: myLicenses[0].licenseTypeId?.name,
      productId: myLicenses[0].productId?.name,
      status: myLicenses[0].status
    } : 'No licenses');

    console.log('📦 Total licenses found:', myLicenses.length);
    
    // Debug: Log what names we're seeing
    console.log('📋 Available products in licenses:');
    myLicenses.forEach((lic, idx) => {
      console.log(`   [${idx}] productId.name: "${lic.productId?.name}", licenseTypeId.name: "${lic.licenseTypeId?.name}"`);
    });
    console.log(`🎯 Looking for: "${productName}"`);

    // ✅ FIXED: Match the exact logic used in productLicenses generation
    const productLicenses = myLicenses.filter(license => {
      // Use the SAME logic as the dashboard: productId?.name OR licenseTypeId?.name
      const displayName = license.productId?.name || license.licenseTypeId?.name || "Unknown Product";
      
      // Case-insensitive comparison
      const matches = displayName.toLowerCase() === productName.toLowerCase();
      
      if (matches) {
        console.log(`✅ MATCH FOUND:`, {
          displayName,
          targetProductName: productName
        });
      }
      
      return matches;
    });

    console.log('✅ Filtered product licenses:', productLicenses.length);

    if (productLicenses.length === 0) {
      console.log('⚠️ No licenses found for product:', productName);
      return { 
        licenses: [],
        totalFound: 0,
        debug: {
          searchedFor: productName,
          availableProducts: myLicenses.map(l => ({
            productId: l.productId?.name,
            licenseType: l.licenseTypeId?.name
          }))
        }
      };
    }

    // Format response
    const licenseDetails = productLicenses.map(license => ({
      licenseId: license._id.toString(),
      licenseTypeName: license.licenseTypeId?.name || 'Standard License',
      productName: license.productId?.name || license.licenseTypeId?.name || 'Unknown Product',
      totalUnits: license.totalUnits || 0,
      allocatedUnits: license.allocatedUnits || 0,
      availableUnits: (license.totalUnits || 0) - (license.allocatedUnits || 0),
      usedUnits: license.usedUnits || 0,
      status: license.status,
      createdAt: license.createdAt,
      expiryDate: license.expiryDate || null,
    }));

    console.log('📤 Returning license details:', licenseDetails.length);
    return { 
      licenses: licenseDetails,
      totalFound: licenseDetails.length 
    };
  } catch (error) {
    console.error('❌ Error fetching product license details:', error);
    throw error;
  }
};