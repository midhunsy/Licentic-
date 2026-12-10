import Joi from "joi";
import mongoose from "mongoose";


const objectIdValidator = (value, helpers) => {
  if (!mongoose.Types.ObjectId.isValid(value)) {
    return helpers.error("any.invalid");
  }
  return value;
};

// Extras to buy on top of the plan (e.g. { slug: "dashboard-users", label: "Users", price: 500, included: 1 })
export const addOnsSchema = Joi.array().max(10).items(Joi.object({
    slug: Joi.string().pattern(/^[a-z0-9][a-z0-9_-]{0,59}$/).invalid("user-limit", "users", "user").required().messages({
      "string.pattern.base": "Add-on code: lowercase letters, numbers, - and _",
      "any.invalid": "Use the plan's own quantity for users; give an add-on another code",
    }),
    label: Joi.string().max(60).allow("").optional(),
    price: Joi.number().min(0).required(),
    included: Joi.number().integer().min(0).default(0),
  })).unique("slug");

export const licTypeCreateSchema = Joi.object({
  addOns: addOnsSchema.optional(),
  name: Joi.string().min(2).max(50).required().messages({
    "string.base": "License type name must be a string",
    "string.empty": "License type name is required",
    "string.min": "License type name must be at least 2 characters",
    "string.max": "License type name cannot exceed 50 characters",
    "any.required": "License type name is required",
  }),

  productId: Joi.string()
    .custom(objectIdValidator)
    .required()
    .messages({
      "string.base": "Product ID must be a string",
      "any.invalid": "Invalid Product ID",
      "any.required": "Product ID is required",
    }),

  price: Joi.object({
    amount: Joi.number().min(0).required().messages({
      "number.base": "Price amount must be a number",
      "number.min": "Price amount cannot be negative",
      "any.required": "Price amount is required",
    }),

    currency: Joi.string().default("INR").messages({
      "string.base": "Currency must be a string",
    }),

    billingPeriod: Joi.string()
    .valid("monthly")
    .default("monthly"),
    }).required(),

  /**
   * 🔑 CORE CHANGE
   * featureSlug -> boolean | number
   */
  features: Joi.object()
    .pattern(
      Joi.string(),
      Joi.alternatives().try(
        Joi.boolean(),
        Joi.number().min(0)
      )
    )
    .min(1)
    .required()
    .messages({
      "object.base": "Features must be an object of featureSlug → value",
      "object.min": "At least one feature is required",
      "any.required": "Features are required",
    }),

    validityConfig: Joi.object({
    monthly: Joi.number().min(1).default(30),
    quarterly: Joi.number().min(1).default(90),
    "half-yearly": Joi.number().min(1).default(180),
    yearly: Joi.number().min(1).default(365),
  }).optional(),
   // ✅ OPTIONAL fallback (legacy support)
  validityDays: Joi.number().min(1).optional(),
  // One fixed length in days for every period (e.g. 7 for a trial); null: per-period validity
  fixedDays: Joi.number().integer().min(1).max(3650).allow(null).optional().messages({
    "number.base": "Fixed length must be a number of days",
    "number.min": "Fixed length must be at least 1 day",
    "number.max": "Fixed length can be up to 3650 days",
  }),
   discountConfig: Joi.object({          // ✅ ADD THIS
    monthly:        Joi.number().min(0).max(100).default(0),
    quarterly:      Joi.number().min(0).max(100).default(5),
    "half-yearly":  Joi.number().min(0).max(100).default(10),
    yearly:         Joi.number().min(0).max(100).default(20),
  }).optional(),
})
  // ✅ Enforce at least one validity source
  .or("validityConfig", "validityDays", "fixedDays")
  .messages({
    "object.missing":
      "Give the plan its validity: days per period (validityConfig), or one fixed length (fixedDays)",
});


export const licTypeUpdateSchema = Joi.object({
  addOns: addOnsSchema.optional(),
  name: Joi.string().min(2).max(50).messages({
    "string.base": "License type name must be a string",
    "string.min": "License type name must be at least 2 characters",
    "string.max": "License type name cannot exceed 50 characters",
  }),

  price: Joi.object({
    amount: Joi.number().min(0).messages({
      "number.base": "Price amount must be a number",
      "number.min": "Price amount cannot be negative",
    }),

    currency: Joi.string().messages({
      "string.base": "Currency must be a string",
    }),

 billingPeriod: Joi.string()
  .valid("monthly")
  .optional(),


  }),

  features: Joi.object()
    .pattern(
      Joi.string(),
      Joi.alternatives().try(
        Joi.boolean(),
        Joi.number().min(0)
      )
    )
    .min(1)
    .messages({
      "object.base": "Features must be an object of featureSlug → value",
      "object.min": "At least one feature is required",
    }),

   // ✅ Allow updating validityConfig
 validityConfig: Joi.object({
  monthly: Joi.number().min(1),
  quarterly: Joi.number().min(1),
  "half-yearly": Joi.number().min(1),
  yearly: Joi.number().min(1),
}).min(1),


  // ✅ Legacy fallback
  validityDays: Joi.number().min(1),
  fixedDays: Joi.number().integer().min(1).max(3650).allow(null).messages({
    "number.base": "Fixed length must be a number of days",
    "number.min": "Fixed length must be at least 1 day",
    "number.max": "Fixed length can be up to 3650 days",
  }),
   discountConfig: Joi.object({          // ✅ ADD THIS
    monthly:        Joi.number().min(0).max(100),
    quarterly:      Joi.number().min(0).max(100),
    "half-yearly":  Joi.number().min(0).max(100),
    yearly:         Joi.number().min(0).max(100),
  }).optional(),

  propagateFeatures: Joi.boolean().optional(), // ✅ ADD THIS TOO (already being sent from frontend)
});
