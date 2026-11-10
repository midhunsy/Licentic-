/**
 * Removes MongoDB operators from request bodies. A JSON body can carry objects such as
 * { "email": { "$ne": null } }; passed into a query unchecked, that changes what the query
 * matches. Keys starting with "$" are dropped at any depth (no legitimate field starts with one).
 * Query strings need no cleaning: Express 5 parses them flat, so they can't carry objects.
 */
const isPlainObject = (v) => v !== null && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;

const strip = (value, depth = 0) => {
  if (depth > 20) return value;
  if (Array.isArray(value)) return value.map((v) => strip(v, depth + 1));
  if (!isPlainObject(value)) return value;
  for (const key of Object.keys(value)) {
    if (key.startsWith("$")) delete value[key];
    else value[key] = strip(value[key], depth + 1);
  }
  return value;
};

export const sanitizeBody = (req, res, next) => {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) strip(req.body);
  next();
};
