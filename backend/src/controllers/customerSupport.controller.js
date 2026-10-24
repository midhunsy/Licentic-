import CustomerSupport from "../models/customerSupport.model.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import { resolveTenantForPublicRequest } from "../services/tenant.service.js";

// Create new support ticket
export const createCustomerSupport = async (req, res) => {
  try {
    const {
      fullName,
      email,
      phoneNumber,
      companyName,
      inquiryType,
      subject,
      message,
      source,
    } = req.body;

    if (!fullName || !email || !inquiryType || !subject || !message || !source) {
      throw new ApiError(400, "Required fields are missing");
    }

    const supportTicket = await CustomerSupport.create({
      // Public form: the ticket goes to the organization that owns the product
      tenantId: await resolveTenantForPublicRequest({ tenant: req.query.tenant, source }),
      fullName,
      email,
      phoneNumber,
      companyName,
      inquiryType,
      subject,
      message,
      source,
    });

    console.log('✅ Created ticket:', supportTicket._id);

    return res.status(201).json({
      success: true,
      message: "Customer support request created successfully",
      data: {
        ticketId: supportTicket._id,
        fullName: supportTicket.fullName,
        email: supportTicket.email,
        inquiryType: supportTicket.inquiryType,
        subject: supportTicket.subject,
        source: supportTicket.source,
        status: supportTicket.status,
        createdAt: supportTicket.createdAt
      }
    });

  } catch (error) {
    console.error('❌ Error:', error);
    
    if (error instanceof ApiError) {
      throw error;
    }
    
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      throw new ApiError(400, `Validation Error: ${messages.join(', ')}`);
    }
    
    throw new ApiError(500, "Failed to create support ticket");
  }
};

// Get all support tickets (with filtering)
export const getAllCustomerSupport = async (req, res) => {
  try {
    const { status, source } = req.query;
    
    const filter = {};
    if (status) filter.status = status;
    if (source) filter.source = source;

    const tickets = await CustomerSupport.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    console.log('✅ Fetched tickets:', tickets.length);

    return res.status(200).json({
      success: true,
      message: "Customer support tickets retrieved successfully",
      data: tickets,
      total: tickets.length
    });

  } catch (error) {
    console.error('❌ Error fetching tickets:', error);
    throw new ApiError(500, "Failed to fetch support tickets");
  }
};

// Get ticket count (for badge notification)
export const getTicketCount = async (req, res) => {
  try {
    const { status } = req.query;
    
    const filter = status ? { status } : {};
    const count = await CustomerSupport.countDocuments(filter);

    return res.status(200).json({
      success: true,
      data: { count }
    });

  } catch (error) {
    console.error('❌ Error counting tickets:', error);
    throw new ApiError(500, "Failed to count tickets");
  }
};

// Update support ticket status
export const updateCustomerSupportStatus = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { status } = req.body;

    if (!status) {
      throw new ApiError(400, "Status is required");
    }

    const validStatuses = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];
    if (!validStatuses.includes(status)) {
      throw new ApiError(400, `Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    const ticket = await CustomerSupport.findByIdAndUpdate(
      ticketId,
      { status },
      { new: true, runValidators: true }
    );

    if (!ticket) {
      throw new ApiError(404, "Support ticket not found");
    }

    console.log('✅ Updated ticket:', ticketId, 'to status:', status);

    return res.status(200).json({
      success: true,
      message: "Ticket status updated successfully",
      data: ticket
    });

  } catch (error) {
    console.error('❌ Error updating ticket:', error);
    
    if (error instanceof ApiError) {
      throw error;
    }
    
    throw new ApiError(500, "Failed to update ticket status");
  }
};