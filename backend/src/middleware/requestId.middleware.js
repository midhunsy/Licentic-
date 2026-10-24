import crypto from "crypto";

// Tags every request with an ID (kept from X-Request-Id when nginx already set one),
// echoed in the response header and in error bodies so a user's report can be traced in the logs.
const VALID_ID = /^[\w.-]{8,64}$/;

export const requestId = (req, res, next) => {
  const incoming = req.get("x-request-id");
  req.id = incoming && VALID_ID.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
};
