import Joi from "joi";
import mongoose from "mongoose";

const objectId = (fieldName) =>
  Joi.string()
    .custom((value, helpers) => {
      if (!mongoose.Types.ObjectId.isValid(value)) {
        return helpers.error("any.invalid");
      }
      return value;
    })
    .required()
    .messages({
      "any.invalid": `Invalid ${fieldName} ID format`,
      "any.required": `${fieldName} ID is required`,
    });

// CREATE ROOT LICENSE
export const createLicenseSchema = Joi.object({
  // LICENSE TYPE ID
  licenseTypeId: objectId("license type"),

  // UNITS
  totalUnits: Joi.number().integer().min(1).required().messages({
    "number.integer": "Total units must be a whole number",
    "number.min": "Total units must be at least 1",
    "any.required": "Total units are required",
  }),

  // START DATE (optional)
  startDate: Joi.date().optional(),

  // ✅ ADD: Billing period for root license
  billingPeriod: Joi.string()
    .valid("monthly", "quarterly", "half-yearly", "yearly")
    .default("monthly")
    .optional()
    .messages({
      "any.only": "Billing period must be one of: monthly, quarterly, half-yearly, yearly",
    }),

  // END DATE cannot be manually set — auto-calculated
  endDate: Joi.any().forbidden(),

  // USER IS NOT ALLOWED TO SEND maxLimits
  maxLimits: Joi.any().forbidden(),

  // USER IS NOT ALLOWED TO SEND usage
  usage: Joi.any().forbidden(),

  // USER IS NOT ALLOWED TO SEND status
  status: Joi.any().forbidden(),

  // USAGE CYCLE (override allowed but verified later)
  usageCycle: Joi.object({
    period: Joi.string()
      .valid("monthly", "quarterly", "half-yearly", "yearly") // ✅ UPDATED: Added all periods
      .optional(),
  }).optional().messages({
    "any.only": "Usage cycle period must be: monthly, quarterly, half-yearly, or yearly",
  }),
});


// UPDATE LICENSE
export const updateLicenseSchema = Joi.object({
  licenseType: Joi.object({
    name: Joi.string().min(2).max(50),

    price: Joi.object({
      amount: Joi.number().min(0),
      currency: Joi.string().valid("INR"),
      billingPeriod: Joi.string().valid("monthly", "yearly"),
    }).optional(),

    metrics: Joi.object({
      users: Joi.number().min(1),
      storageGB: Joi.number().min(1),
      apiCalls: Joi.number().min(0),
    }).optional(),

    features: Joi.array().items(Joi.string().min(2).max(100)).optional(),

    validityDays: Joi.number().min(1),
  }).optional(),

  totalUnits: Joi.number().integer().min(1),

  endDate: Joi.date(),
});

// PARAM VALIDATION
export const licenseIdParamSchema = Joi.object({
  id: objectId("license ID"),
});

// ALLOCATE LICENSE
export const allocateLicenseSchema = Joi.object({
  licenseId: objectId("license"),
  newOwnerId: objectId("user"),

  units: Joi.number()
    .integer()
    .min(1)
    .required()
    .messages({
      "number.base": "Units must be a number",
      "number.integer": "Units must be a whole number",
      "number.min": "Units must be at least 1",
      "any.required": "Units field is required",
    }),

  // The plan's billing period; not needed when a length of the organization's choosing is given
  billingPeriod: Joi.string()
    .valid("monthly", "quarterly", "half-yearly", "yearly")
    .when("durationDays", {
      is: Joi.exist(),
      then: Joi.optional(),
      otherwise: Joi.when("endDate", { is: Joi.exist(), then: Joi.optional(), otherwise: Joi.required() }),
    })
    .messages({
      "string.base": "Billing period must be a string",
      "any.only": "Billing period must be one of: monthly, quarterly, half-yearly, yearly",
      "any.required": "Billing period is required",
    }),

  // Any length instead of the plan's period (the organization only): a number of days, or the
  // day the license ends (checked in the allocation)
  durationDays: Joi.number().integer().min(1).max(3650).optional().messages({
    "number.base": "durationDays must be a number of days",
    "number.integer": "durationDays must be a whole number",
    "number.min": "durationDays must be at least 1",
    "number.max": "durationDays can be up to 3650",
  }),
  endDate: Joi.string().max(40).optional(),

  // Filling a partner's stock request (closes it in the same transaction)
  stockRequestId: Joi.string().hex().length(24).optional(),
}).oxor("durationDays", "endDate");
