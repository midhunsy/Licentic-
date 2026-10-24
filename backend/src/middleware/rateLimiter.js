import rateLimit from "express-rate-limit";

export const rateLimiter = (max = 10, windowMinutes = 15) =>
    rateLimit({
        windowMs: windowMinutes * 60 * 1000,
        max, // limit each IP to max requests per windowMs
        message: {
            success: false,
            message: "Too many requests, please try again later."
        },
        standardHeaders: true, // return rate limit info in headers
        legacyHeaders: false,
        skip: () => process.env.RATE_LIMIT_DISABLED === "true",
    });

// Shared limiters for sensitive public endpoints
export const authLimiter = rateLimiter(20, 15);       // login / register
export const passwordResetLimiter = rateLimiter(5, 15);
export const publicFormLimiter = rateLimiter(10, 60);  // tickets, partner applications
