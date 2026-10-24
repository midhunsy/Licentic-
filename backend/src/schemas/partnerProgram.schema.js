import Joi from "joi";

// Schema for creating a new partner program application
// This matches your frontend BecomePartner.tsx form exactly
export const PartnerProgramSchema = Joi.object({
  // CONTACT DETAILS
  contactInformation: Joi.object({
    fullName: Joi.string().min(1).required().messages({
      "string.empty": "Contact person name is required",
      "any.required": "Contact person name is required",
    }),

    email: Joi.string().email().required().messages({
      "string.email": "Invalid email address",
      "string.empty": "Email is required",
      "any.required": "Email is required",
    }),

    phone: Joi.string().min(1).required().messages({
      "string.empty": "Phone number is required",
      "any.required": "Phone number is required",
    }),
  }).required(),

  // COMPANY DETAILS
  companyInformation: Joi.object({
    companyName: Joi.string().min(1).required().messages({
      "string.empty": "Company name is required",
      "any.required": "Company name is required",
    }),

    // Website is optional and can be empty string
    website: Joi.string().uri().optional().allow("").messages({
      "string.uri": "Website must be a valid URL",
    }),

    country: Joi.string().min(1).required().messages({
      "string.empty": "Country is required",
      "any.required": "Country is required",
    }),

    city: Joi.string().min(1).required().messages({
      "string.empty": "City is required",
      "any.required": "City is required",
    }),
    // Indian state (name or 2-digit GST code): sets the partner's zone
    state: Joi.string().max(60).allow("", null).optional(),
  }).required(),

  // BUSINESS DETAILS
  businessDetails: Joi.object({
    businessType: Joi.string()
      .valid(
        "Technology",
        "Healthcare",
        "Finance",
        "Consulting",
        "Reseller",
        "Other"
      )
      .required()
      .messages({
        "any.only": "Invalid business type",
        "any.required": "Business type is required",
      }),

    yearsInBusiness: Joi.string()
      .valid("0-1", "1-3", "3-5", "5-10", "10+")
      .required()
      .messages({
        "any.only": "Invalid years in business range",
        "any.required": "Years in business is required",
      }),

    numberOfEmployees: Joi.string()
      .valid("1-10", "11-50", "51-200", "201-500", "500+")
      .required()
      .messages({
        "any.only": "Invalid employee range",
        "any.required": "Number of employees is required",
      }),

    existingClients: Joi.number().min(0).optional().default(0).messages({
      "number.base": "Existing clients must be a number",
      "number.min": "Existing clients cannot be negative",
    }),
  }).required(),

  // PARTNERSHIP DETAILS
  partnershipDetails: Joi.object({
    joinAs: Joi.string()
      .valid("channel_partner", "distributor")
      .required()
      .messages({
        "any.only": "Join as must be 'channel_partner' or 'distributor'",
        "any.required": "Join as field is required",
      }),

    // Motivation can be short or the default message from frontend
    motivation: Joi.string().min(1).required().messages({
      "string.empty": "Please tell us why you want to become a partner",
      "any.required": "Motivation is required",
    }),
  }).required(),

  // METADATA
  source: Joi.string().optional().default("meethub"),
});

// Schema for updating partner program status
export const UpdatePartnerProgramStatusSchema = Joi.object({
  status: Joi.string()
    .valid("accepted", "rejected")
    .required()
    .messages({
      "any.only": "Status must be 'accepted' or 'rejected'",
      "any.required": "Status is required",
    }),
  
  remarks: Joi.string().max(500).optional().allow("").messages({
    "string.max": "Remarks must not exceed 500 characters",
  }),
});

// Schema for assigning distributor to channel partner application
export const AssignDistributorSchema = Joi.object({
  distributorId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .required()
    .messages({
      "string.pattern.base": "Invalid distributor ID format",
      "any.required": "Distributor ID is required",
    }),
});