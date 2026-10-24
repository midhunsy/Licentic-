import crypto from "crypto";

// RFC 6238 TOTP (SHA-1, 6 digits, 30 s), compatible with Google Authenticator, Authy, 1Password.

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const generateTotpSecret = () => {
  const bytes = crypto.randomBytes(20);
  let bits = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  let out = "";
  for (let i = 0; i + 5 <= bits.length; i += 5) out += BASE32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
};

const base32ToBuffer = (secret) => {
  let bits = "";
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) {
    const v = BASE32.indexOf(ch);
    if (v < 0) continue;
    bits += v.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
};

export const totpCode = (secret, time = Date.now()) => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(time / 1000 / 30)));
  const hmac = crypto.createHmac("sha1", base32ToBuffer(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(value).padStart(6, "0");
};

// Accepts the current code and one step either side, for clock drift
export const verifyTotp = (secret, code, time = Date.now()) => {
  if (!secret || !/^\d{6}$/.test(String(code || ""))) return false;
  return [-1, 0, 1].some((step) => {
    const expected = Buffer.from(totpCode(secret, time + step * 30_000));
    const given = Buffer.from(String(code));
    return crypto.timingSafeEqual(expected, given);
  });
};

export const otpauthUrl = ({ secret, account, issuer = "Licentic" }) =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
