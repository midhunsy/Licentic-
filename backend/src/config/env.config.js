import dotenv from "dotenv";
dotenv.config({ quiet: true });

export const config = {
    jwtSecret: process.env.JWT_SECRET,
    dbUri: process.env.MONGODB_URI,
    port: process.env.PORT || 4000,
    nodeEnv: process.env.NODE_ENV || "development",
    clientUrl: process.env.CLIENT_URL || "http://localhost:5173",
    frontendUrl: process.env.FRONTEND_URL || null,
    dashboardUrl: process.env.DASHBOARD_URL || null,
    allowedOrigins: [
        process.env.CLIENT_URL,
        process.env.FRONTEND_URL,
        process.env.DASHBOARD_URL,
        "http://localhost:5173",
        "http://localhost:4000",
    ].filter(Boolean),
}
