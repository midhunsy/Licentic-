import joi from "joi";

// Schema for creating a new user
export const createUserSchema = joi.object({
  name: joi.string().min(3).max(30).required().messages({
    "string.min": "Name should have a minimum length of 3",
    "string.max": "Name should have a maximum length of 30",
    "any.required": "Name is required",
  }),
  email: joi.string().email().required().messages({
    "string.email": "Email must be a valid email",
    "any.required": "Email is required",
  }),
  // Required for self sign-up (enforced in the controller). Left out by a signed-in caller adding
  // someone: a temporary password is generated, emailed, and must be changed at first login.
  password: joi.string().min(8).max(128).optional().messages({
    "string.min": "Password should have a minimum length of 8",
  }),
  // 2-digit GST state code (zones and reports)
  stateCode: joi.string().pattern(/^\d{2}$/).optional().allow("", null).messages({
    "string.pattern.base": "stateCode must be the 2-digit GST state code",
  }),
  // company/admin accounts are never created through the API (see scripts/create-user.mjs);
  // which of these roles a caller may create is enforced in the controller.
  role: joi
    .string()
    .valid("distributor", "channel_partner", "customer")
    .default("customer")
    .messages({
      "any.only": "Role must be one of distributor, channel_partner, customer",
    }),
  
  // OPTIONAL for both flows
  orgName: joi.string().min(3).max(100).optional(),

  // Organization (slug) for anonymous sign-ups; logged-in callers always use their own
  tenant: joi.string().max(60).optional(),

  // Source tracking (which product they came from)
  source: joi
    .string()
    .valid("meethub", "geotrack", "tally", "workeye", "callifo","Intro_Indiamart", "hrms", "tally_bitix_middleware")
    .optional(),

  // ============ PARTNER PROGRAM FIELDS ============
  // These are used internally by the partner program service
  
  // How was this user created
  createdVia: joi
    .string()
    .valid("manual", "partner_program")
    .optional()
    .default("manual")
    .messages({
      "any.only": "createdVia must be either 'manual' or 'partner_program'",
    }),

  // Link to partner program application (if created via partner program)
  partnerProgramId: joi
    .string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .optional()
    .allow(null)
    .messages({
      "string.pattern.base": "partnerProgramId must be a valid MongoDB ObjectId",
    }),

  // For channel partners: link to their parent distributor
  parentDistributor: joi
    .string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .optional()
    .allow(null)
    .messages({
      "string.pattern.base": "parentDistributor must be a valid MongoDB ObjectId",
    }),

  // Force password change on first login
  mustChangePassword: joi.boolean().optional().default(false),
  // ================================================
});

// Schema for updating an existing user
export const updateUserSchema = joi.object({
  name: joi.string().min(3).max(30).messages({
    "string.min": "Name should have a minimum length of 3",
    "string.max": "Name should have a maximum length of 30",
  }),
  email: joi.string().email().messages({
    "string.email": "Email must be a valid email",
  }),
  orgName: joi.string().min(3).max(100).messages({
    "string.min": "Organization name should have a minimum length of 3",
    "string.max": "Organization name should have a maximum length of 100",
  }),
  // Billing details printed on GST invoices
  gstin: joi
    .string()
    .uppercase()
    .pattern(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/)
    .allow("", null)
    .messages({ "string.pattern.base": "GSTIN format is invalid" }),
  stateCode: joi.string().pattern(/^\d{2}$/).allow("", null).messages({
    "string.pattern.base": "stateCode must be the 2-digit GST state code",
  }),
  billingAddress: joi.string().max(500).allow("", null),
  // role, parentDistributor, createdVia and partnerProgramId are not self-editable
});

// Schema for user login
export const loginSchema = joi.object({
  email: joi.string().email().required().messages({
    "string.email": "Email must be a valid email",
    "any.required": "Email is required",
  }),
  password: joi.string().required().messages({
    "any.required": "Password is required",
  }),
  // Optional scoping when the same email exists in several product projects
  role: joi.string().valid("distributor", "channel_partner", "customer", "admin", "company").optional(),
  source: joi.string().optional(),
  tenant: joi.string().max(60).optional(),
});

// Schema for password change (for first-time login)
export const changePasswordSchema = joi.object({
  currentPassword: joi.string().required().messages({
    "any.required": "Current password is required",
  }),
  newPassword: joi.string().min(8).max(128).required().messages({
    "string.min": "New password should have a minimum length of 8",
    "any.required": "New password is required",
  }),
  confirmPassword: joi.string().valid(joi.ref("newPassword")).required().messages({
    "any.only": "Passwords do not match",
    "any.required": "Confirm password is required",
  }),
});

// Schema for getting users with filters (query params)
export const getUsersQuerySchema = joi.object({
  role: joi
    .string()
    .valid("distributor", "channel_partner", "customer", "admin", "company")
    .optional(),
  createdVia: joi.string().valid("manual", "partner_program").optional(),
  parentDistributor: joi
    .string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .optional()
    .messages({
      "string.pattern.base": "parentDistributor must be a valid MongoDB ObjectId",
    }),
  source: joi
    .string()
    .valid("meethub", "geotrack", "tally", "workeye", "callifo","Intro_Indiamart", "hrms", "tally_bitix_middleware")
    .optional(),
  page: joi.number().integer().min(1).optional().default(1),
  limit: joi.number().integer().min(1).max(100).optional().default(10),
  search: joi.string().optional(),
});