import { isOriginAllowed } from "../services/corsStore.js";

export const apiConfig = {
  externalApiKey: process.env.EXTERNAL_API_KEY,

  corsOptions: {
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-api-key"],
  },
};