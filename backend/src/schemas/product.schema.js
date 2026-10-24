import joi from "joi";

const productIdSchema = joi
    .string()
    .min(3)
    .max(40)
    .pattern(/^[A-Z0-9_]+$/)
    .messages({
        'string.min': 'Product ID should have a minimum length of 3',
        'string.max': 'Product ID should have a maximum length of 40',
        'string.pattern.base': 'Product ID may contain only uppercase letters, numbers and underscores',
    });

const dashboardWebhooksSchema = joi.array().items(joi.string().uri()).max(20).messages({
    'array.items': 'Each webhook must be a valid URL',
    'array.max': 'At most 20 webhooks per product',
});

export const createProductSchema = joi.object({
    name: joi.string().min(3).max(100).required().messages({
        'string.min': 'Name should have a minimum length of 3',
        'string.max': 'Name should have a maximum length of 100',
        'any.required': 'Name is required'
    }),
    productId: productIdSchema.allow('').optional(),
    description: joi.string().max(500).messages({
        'any.required': 'Description is required',
        'string.max': 'Description should have a maximum length of 500',

    }),
    category: joi.string().min(6).messages({
        'string.min': 'Category should have a minimum length of 6',
        'any.required': 'Category is required'
    }),
    dashboardWebhooks: dashboardWebhooksSchema.optional(),
}); 
export const updateProductSchema = joi.object({
    name: joi.string().min(3).max(100).messages({
        'string.min': 'Name should have a minimum length of 3',
        'string.max': 'Name should have a maximum length of 100',
    }),
    productId: productIdSchema.optional(),
    description: joi.string().max(500).messages({
        'any.required': 'Description is required',
        'string.max': 'Description should have a maximum length of 500',

    }),
    category: joi.string().messages({
        'any.required': 'Category is required'
    }),
    dashboardWebhooks: dashboardWebhooksSchema.optional(),
}); 