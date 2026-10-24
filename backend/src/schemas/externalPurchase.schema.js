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

export const externalLicenseSchema = Joi.object({
  licenseId: objectId("licenseId"),

  name: Joi.string().required().messages({
    "string.empty": "Name cannot be empty",
    "any.required": "Name is required",
  }),

  email: Joi.string().email().required().messages({
    "string.email": "Invalid email format",
    "string.empty": "Email cannot be empty",
    "any.required": "Email is required",
  }),

  source: Joi.string().required().messages({
    "string.empty": "Source cannot be empty",
    "any.required": "Source is required, this is website product name",
  }),

  transaction: Joi.object({
    paymentId: Joi.string().required().messages({
      "string.empty": "Payment ID cannot be empty",
      "any.required": "Payment ID is required",
    }),

    orderId: Joi.string().required().messages({
      "string.empty": "Order ID cannot be empty",
      "any.required": "Order ID is required",
    }),

    amount: Joi.number().positive().required().messages({
      "number.base": "Amount must be a number",
      "number.positive": "Amount must be positive",
      "any.required": "Amount is required",
    }),

    currency: Joi.string().required().messages({
      "string.empty": "Currency is required",
      "any.required": "Currency is required",
    }),

    paymentMethod: Joi.string().required().messages({
      "string.empty": "Payment method is required",
      "any.required": "Payment method is required",
    }),

    rawResponse: Joi.object().required().messages({
      "any.required": "Raw Razorpay response is required",
    }),
  })
    .required()
    .messages({
      "any.required": "Transaction details are required",
    }),
});
