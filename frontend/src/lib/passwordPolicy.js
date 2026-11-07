// The same password rules the API enforces (backend/src/utils/passwordPolicy.js), for live hints
export const MIN_LENGTH = 10;

const COMMON = new Set([
  "password", "password1", "password12", "password123", "password1234", "passw0rd", "p@ssw0rd", "p@ssword",
  "qwerty", "qwerty123", "qwertyuiop", "asdfghjkl", "zxcvbnm", "1q2w3e4r", "1qaz2wsx", "iloveyou",
  "123456", "1234567890", "0987654321", "admin", "admin123", "administrator", "welcome", "welcome1",
  "welcome123", "letmein", "changeme", "default", "licentic", "licentic123", "india123", "abcd1234",
]);

const words = (s) => String(s || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);

/** Each rule with whether the password meets it. */
export const passwordRules = (password, { email, name } = {}) => {
  const value = password || "";
  const lower = value.toLowerCase();
  const personal = [...words(String(email || "").split("@")[0]), ...words(name)];
  const stripped = lower.replace(/[^a-z0-9]/g, "");
  return [
    { label: `At least ${MIN_LENGTH} characters`, ok: value.length >= MIN_LENGTH && value.length <= 128 },
    { label: "Letters and numbers", ok: /[a-z]/i.test(value) && /[0-9]/.test(value) },
    { label: "Not your name or email", ok: !!value && !personal.some((w) => lower.includes(w)) },
    { label: "Not a common password", ok: !!value && !COMMON.has(lower) && !COMMON.has(stripped) && !/^(.)\1+$/.test(value) },
  ];
};

export const passwordOk = (password, person) => passwordRules(password, person).every((r) => r.ok);
