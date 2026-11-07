/**
 * Rules for passwords people choose in the dashboard (accepting an invitation, resetting, changing).
 * Kept short and checkable: length matters most, plus a few easy-to-guess cases are refused.
 * The dashboard shows the same rules (frontend/src/lib/passwordPolicy.js).
 */
import ApiError from "./ApiError.js";

export const MIN_LENGTH = 10;
export const MAX_LENGTH = 128;

// The most used passwords and keyboard runs: refused whatever their length
const COMMON = new Set([
  "password", "password1", "password12", "password123", "password1234", "passw0rd", "p@ssw0rd", "p@ssword",
  "qwerty", "qwerty123", "qwertyuiop", "asdfghjkl", "zxcvbnm", "1q2w3e4r", "1qaz2wsx", "iloveyou",
  "123456", "1234567890", "0987654321", "admin", "admin123", "administrator", "welcome", "welcome1",
  "welcome123", "letmein", "changeme", "default", "licentic", "licentic123", "india123", "abcd1234",
]);

const words = (s) =>
  String(s || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);

/** Returns the problems with a password (empty when it's acceptable). */
export const passwordProblems = (password, { email, name } = {}) => {
  const value = typeof password === "string" ? password : "";
  const lower = value.toLowerCase();
  const problems = [];
  if (value.length < MIN_LENGTH) problems.push(`at least ${MIN_LENGTH} characters`);
  if (value.length > MAX_LENGTH) problems.push(`at most ${MAX_LENGTH} characters`);
  if (!/[a-z]/i.test(value) || !/[0-9]/.test(value)) problems.push("both letters and numbers");
  const personal = [...words(String(email || "").split("@")[0]), ...words(name)];
  if (personal.some((w) => lower.includes(w))) problems.push("not your name or email");
  const stripped = lower.replace(/[^a-z0-9]/g, "");
  if (COMMON.has(lower) || COMMON.has(stripped) || /^(.)\1+$/.test(value)) problems.push("not a common password");
  return problems;
};

export const assertStrongPassword = (password, person = {}) => {
  const problems = passwordProblems(password, person);
  if (problems.length) throw new ApiError(400, `Choose a password with ${problems.join(", ")}.`);
};
