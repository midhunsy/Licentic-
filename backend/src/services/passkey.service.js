import crypto from "crypto";
import { config } from "../config/env.config.js";
import ApiError from "../utils/ApiError.js";

const PASSKEY_BYTES = 32;
const DIGEST_LENGTH = 32;

const pepper = () => {
  const value = config.passkeyPepper || process.env.PASSKEY_PEPPER;
  if (typeof value !== "string" || value.length < 32) {
    throw new ApiError(500, "Passkey authentication is not configured on this server");
  }
  return value;
};

const digest = (userId, version, passkey) =>
  crypto
    .createHmac("sha256", pepper())
    .update(`${String(userId)}:${Number(version) || 0}:${String(passkey)}`)
    .digest();

export const createPasskeySecret = () => crypto.randomBytes(PASSKEY_BYTES).toString("base64url");

export const hashPasskey = ({ userId, version = 0, passkey }) =>
  digest(userId, version, passkey).toString("hex");

export const verifyPasskey = ({ userId, version = 0, passkey, verifier }) => {
  const expected = digest(userId, version, passkey);
  const stored = typeof verifier === "string" && /^[0-9a-f]{64}$/i.test(verifier)
    ? Buffer.from(verifier, "hex")
    : Buffer.alloc(DIGEST_LENGTH);
  return crypto.timingSafeEqual(expected, stored);
};
