import crypto from "crypto";
import User from "../models/user.model.js";
import RefreshToken from "../models/refreshToken.model.js";
import ApiError from "../utils/ApiError.js";
import { generateAccessToken, ACCESS_TOKEN_TTL } from "../utils/Token.js";
import { withoutTenantScope } from "../utils/tenantPlugin.js";

const REFRESH_TTL_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 14;
const COOKIE_PATH = "/api";

const durationMs = (value) => {
  const match = /^(\d+)\s*([smhd])$/.exec(String(value).trim());
  if (!match) return 60 * 60 * 1000;
  return Number(match[1]) * { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2]];
};

const cookieBase = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
});

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const storeRefreshToken = async (req, userId, family) => {
  const token = crypto.randomBytes(48).toString("base64url");
  await RefreshToken.create({
    userId,
    tokenHash: hashToken(token),
    family,
    expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 86_400_000),
    userAgent: req.headers["user-agent"]?.slice(0, 300) || null,
    ip: req.ip || null,
  });
  return token;
};

const setSessionCookies = (res, accessToken, refreshToken) => {
  // accessToken cookie serves browser file downloads; refresh cookie is only sent to /api
  res.cookie("accessToken", accessToken, { ...cookieBase(), maxAge: durationMs(ACCESS_TOKEN_TTL) });
  res.cookie("refreshToken", refreshToken, {
    ...cookieBase(),
    path: COOKIE_PATH,
    maxAge: REFRESH_TTL_DAYS * 86_400_000,
  });
};

export const clearSessionCookies = (res) => {
  res.clearCookie("accessToken", cookieBase());
  res.clearCookie("refreshToken", { ...cookieBase(), path: COOKIE_PATH });
};

// New login: fresh token family
export const issueSession = async (req, res, user) => {
  const accessToken = generateAccessToken(user);
  const refreshToken = await storeRefreshToken(req, user._id, crypto.randomUUID());
  setSessionCookies(res, accessToken, refreshToken);
  return { token: accessToken, refreshToken, accessTokenExpiresIn: ACCESS_TOKEN_TTL };
};

const presentedRefreshToken = (req) => req.cookies?.refreshToken || req.body?.refreshToken || null;

// Kills every session of a user: outstanding access tokens and all refresh tokens
export const revokeAllSessions = async (userId) => {
  await withoutTenantScope(() => User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } }));
  await RefreshToken.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
};

/**
 * Exchanges a refresh token for a new access token and a new refresh token.
 * A token that was already used is evidence of theft: every session is revoked.
 */
export const rotateSession = async (req, res) => {
  const presented = presentedRefreshToken(req);
  if (!presented) throw new ApiError(401, "No refresh token");

  const record = await RefreshToken.findOne({ tokenHash: hashToken(presented) });
  if (!record) throw new ApiError(401, "Invalid refresh token");

  if (record.revokedAt || record.replacedAt) {
    await revokeAllSessions(record.userId);
    clearSessionCookies(res);
    throw new ApiError(401, "Refresh token reuse detected. All sessions were signed out.");
  }
  if (record.expiresAt < new Date()) throw new ApiError(401, "Refresh token expired");

  const user = await withoutTenantScope(() => User.findById(record.userId));
  if (!user || user.isDeleted) {
    await RefreshToken.updateOne({ _id: record._id }, { $set: { revokedAt: new Date() } });
    throw new ApiError(401, "Account is not active");
  }

  // Claim this token atomically so two parallel refreshes can't both succeed
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: record._id, replacedAt: null, revokedAt: null },
    { $set: { replacedAt: new Date() } }
  );
  if (!claimed) throw new ApiError(401, "Refresh token already used");

  const accessToken = generateAccessToken(user);
  const refreshToken = await storeRefreshToken(req, user._id, record.family);
  setSessionCookies(res, accessToken, refreshToken);
  return { token: accessToken, refreshToken, user };
};

// Logout: revoke the presented token's family (this device), clear cookies
export const endSession = async (req, res) => {
  const presented = presentedRefreshToken(req);
  if (presented) {
    const record = await RefreshToken.findOne({ tokenHash: hashToken(presented) });
    if (record) {
      await RefreshToken.updateMany(
        { family: record.family, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }
  }
  clearSessionCookies(res);
};
