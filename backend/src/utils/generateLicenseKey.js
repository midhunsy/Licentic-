import crypto from "crypto";

// Crockford base32 (no I, L, O, U) keeps keys unambiguous when read aloud or typed
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

// LIC-XXXXX-XXXXX-XXXXX-XXXXX: 100 bits from a CSPRNG
export const generateLicenseKey = () => {
  const bytes = crypto.randomBytes(20);
  const chars = Array.from(bytes, (b) => ALPHABET[b % 32]).join("");
  return `LIC-${chars.match(/.{5}/g).join("-")}`;
};
