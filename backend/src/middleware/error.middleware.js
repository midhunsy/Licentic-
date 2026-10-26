import logger from "../config/logger.config.js";
import ApiError from "../utils/ApiError.js";

const isProduction = () => process.env.NODE_ENV === "production";

// Global error handling middleware
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  // Well-known library errors become client errors instead of 500s
  let statusCode = err.statusCode || err.status;
  let message = err.message;
  if (!statusCode) {
    if (err.name === "CastError") {
      statusCode = 400;
      message = `Invalid ${err.path}`;
    } else if (err.name === "ValidationError") {
      statusCode = 400;
    } else if (err.code === 11000) {
      statusCode = 409;
      message = "A record with these details already exists";
    } else if (err.type === "entity.parse.failed") {
      statusCode = 400;
      message = "Request body is not valid JSON";
    } else if (err.message === "Not allowed by CORS") {
      statusCode = 403;
    }
  }
  if (!statusCode || statusCode < 400 || statusCode > 599) statusCode = 500;

  const meta = {
    requestId: req.id,
    method: req.method,
    url: req.originalUrl,
    statusCode,
    userId: req.user?.userid,
  };
  if (statusCode >= 500) {
    logger.error(`Unhandled error: ${err.message}`, { ...meta, stack: err.stack });
  } else {
    logger.warn(`Request failed: ${message}`, meta);
  }

  // Internal details (driver errors, stack-derived text) never reach clients in production
  const expose = statusCode < 500 || err.isOperational || !isProduction();
  // The activity log records why a change failed (client-safe text only)
  res.locals.errorMessage = expose ? String(message).slice(0, 300) : "Server error";
  res.status(statusCode).json({
    success: false,
    message: expose ? message : "Something went wrong. Please try again or contact support.",
    requestId: req.id,
  });
};

// Handle invalid routes
export const notFound = (req, res, next) => {
  next(new ApiError(404, `Not Found - ${req.originalUrl}`));
};
