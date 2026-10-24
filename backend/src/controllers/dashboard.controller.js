import lisenceModel from "../models/license.model.js";
import ApiError from "../utils/ApiError.js";
import sendResponse from "../utils/ApiResponse.js";
import catchAsync from "../utils/catchAsync.js";
import { checkOwner } from "../utils/checkOwner.js";
import userModel from "../models/user.model.js";
import Product from "../models/product.model.js";
import {
  getDistributorDashboardService,
  getChannelPartnerDashboard,
  getCompanyDashboard,
  getCustomerDashboard,
  getPartnerCustomersService,
  getDistributorDetailedView,
  getChannelPartnerDetailedView,
  getProductLicenseDetailsCP,
  getProductLicenseDetailsDistributor ,
} from "../services/dashboard.service.js";

export const getOverviewData = catchAsync(async (req, res, next) => {
  const userId = req.user.userid;
  const role = req.user.role;
  const { productId, startDate, endDate } = req.query;
  console.log('📊 Dashboard Request:', { role, productId, startDate, endDate }); 

  const user = await userModel.findById(userId);
  if (!user) return next(new ApiError(404, "User not found"));

  let data;
  switch (role) {
    case "company":
      data = await getCompanyDashboard(userId, productId, startDate, endDate); 
      break;

    case "distributor":
      data = await getDistributorDashboardService(userId, productId, startDate, endDate);
      break;

    case "channel_partner":
      data = await getChannelPartnerDashboard(userId, null, productId, startDate, endDate);
      break;

    case "customer":
      data = await getCustomerDashboard(userId, productId, startDate, endDate); // ✅ Pass productId
      break;

    default:
      return next(new ApiError(403, "Invalid role"));
  }

  sendResponse(res, 200, `Dashboard data for ${role} fetched successfully`, {
    dashboard: data,
     filteredBy: { 
      productId: productId || null,
      startDate: startDate || null, 
      endDate: endDate || null      
    },
  });
});

export const getDistributorDetails = catchAsync(async (req, res, next) => {
  const { distributorId } = req.params;
  const { productId, startDate, endDate } = req.query;

  const details = await getDistributorDetailedView(distributorId, productId,startDate, endDate); 

  if (!details) {
    return next(new ApiError(404, "Distributor details not found"));
  }

  sendResponse(res, 200, "Distributor details fetched successfully", {
    ...details,
    filteredBy: { 
      productId: productId || null,
      startDate: startDate || null, 
      endDate: endDate || null     
    },
  });
});

export const getProductLicenseDetailsDistributorController = async (req, res) => {
  try {
    const userId = req.user.userid || req.user.id || req.user._id;
    const { productName } = req.params;
    

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'User ID not found in token',
        debug: { tokenData: req.user }
      });
    }

    const data = await getProductLicenseDetailsDistributor(userId, productName);
    
    res.status(200).json({
      success: true,
      ...data
    });
  } catch (error) {
    console.error('Error in getProductLicenseDetailsDistributorController:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch product license details'
    });
  }
};


export const getChannelPartnerDetails = catchAsync(async (req, res, next) => {
  const { channelPartnerId } = req.params;
  const { productId,startDate, endDate } = req.query; 

  const details = await getChannelPartnerDetailedView(channelPartnerId, productId, startDate, endDate); 

  if (!details) {
    return next(new ApiError(404, "Channel partner details not found"));
  }

  sendResponse(res, 200, "Channel partner details fetched successfully", {
    ...details,
   filteredBy: { 
      productId: productId || null,
      startDate: startDate || null, 
      endDate: endDate || null      
          },
  });
});

export const getPartnerCustomers = catchAsync(async (req, res, next) => {
  const { userId } = req.params;
  const { productId,startDate, endDate } = req.query; 

  const data = await getPartnerCustomersService(userId, productId, startDate, endDate);

  sendResponse(res, 200, "Partner customers fetched successfully", {
    ...data,
    filteredBy: { 
      productId: productId || null,
      startDate: startDate || null, 
      endDate: endDate || null      
    },
  });
});

export const getProductLicenseDetailsCPController = async (req, res) => {
  try {
    // ✅ FIX: JWT decoded token likely has 'userid' (lowercase) or 'id' property
    const userId = req.user.userid || req.user.id || req.user._id;
    const { productName } = req.params;

    console.log('🎯 Controller Debug:', {
      fullUser: req.user,
      extractedUserId: userId,
      productName: productName
    });

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'User ID not found in token',
        debug: { tokenData: req.user }
      });
    }

    const data = await getProductLicenseDetailsCP(userId, productName);
    
    res.status(200).json({
      success: true,
      ...data
    });
  } catch (error) {
    console.error('Error in getProductLicenseDetailsCPController:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch product license details'
    });
  }
};