// What Microsoft's email errors mean, in plain words (System Settings → Email delivery)
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.MICROSOFT_TENANT_ID = "";
const { explainEmailError } = await import("../../src/controllers/emailHealth.controller.js");
const { emailErrorText } = await import("../../src/services/email/transporter.js");

test("each common Microsoft failure gets the fix", () => {
  assert.match(explainEmailError("Missing required environment variable: EMAIL_FROM"), /EMAIL_FROM is not set/);
  assert.match(explainEmailError("invalid_client: AADSTS7000215: Invalid client secret provided"), /client secret is wrong or has expired/);
  assert.match(explainEmailError("ErrorAccessDenied: Access is denied. Check credentials and try again."), /Mail\.Send/);
  assert.match(explainEmailError("MailboxNotEnabledForRESTAPI: The mailbox is either inactive, soft-deleted, or is hosted on-premise."), /Exchange Online mailbox/);
  assert.match(explainEmailError("ErrorInvalidUser: The requested user 'x@y.com' is invalid."), /doesn't exist/);
  assert.match(explainEmailError("getaddrinfo ENOTFOUND login.microsoftonline.com"), /couldn't reach Microsoft/);
  assert.equal(explainEmailError("something nobody has seen"), null);
});

test("the outbox keeps Microsoft's error code with the message", () => {
  assert.equal(emailErrorText({ code: "ErrorAccessDenied", message: "Access is denied." }), "ErrorAccessDenied: Access is denied.");
  assert.equal(emailErrorText({ statusCode: 403, code: "Error", message: "Forbidden" }), "HTTP 403: Forbidden");
  assert.equal(emailErrorText(new Error("plain")), "plain");
});
