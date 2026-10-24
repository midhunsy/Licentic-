// Generic middleware to validate req.body against a Joi schema
const validate = (schema) => (req, res, next) => {
  const { error } = schema.validate(req.body, { abortEarly: false });

  if (error) {
    return res.status(400).json({
      success: false,
      errors: error.details.map((err) => err.message),
    });
  }

  next();
};

/**
 * Validate req.params against a given Joi schema.
 * If validation fails, send a 400 response with the validation errors.
 * If validation succeeds, call next().
 * @param {Joi.Schema} schema - Joi schema to validate against
 * @returns {Function} - Middleware function
 */
export const validateParams = (schema) => (req, res, next) => {
  const { error } = schema.validate(req.params, { abortEarly: false });

  if (error) {
    return res.status(400).json({
      success: false,
      errors: error.details.map((err) => err.message),
    });
  }

  next();
};

export default validate;