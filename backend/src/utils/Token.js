import jwt from "jsonwebtoken"
import { config } from "../config/env.config.js";

// Access-token lifetime. Short is safer; the dashboard refreshes automatically.
// Raise only for integrations that cannot call /refresh yet.
export const ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || "7h";

// Generate JWT token
export const generateToken = (payload, expiresIn = '1h') => {
    return jwt.sign(payload, config.jwtSecret, { expiresIn });
}

// Access token for a user document: tenant and token version travel with it
export const generateAccessToken = (user) =>
    generateToken(
        {
            userid: user._id,
            role: user.role,
            tenantId: user.tenantId || null,
            tv: user.tokenVersion || 0,
            typ: "access",
        },
        ACCESS_TOKEN_TTL
    );

// Verify JWT token — throws on an invalid or expired token
export const verifyAccessToken = (token) => {
    return jwt.verify(token, config.jwtSecret);
};
