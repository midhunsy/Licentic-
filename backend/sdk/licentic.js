/**
 * Licentic SDK for Node.js 18+ (no dependencies). Use it on your server, never in
 * browser code: the API key gives access to your organization's licenses.
 *
 *   import { Licentic } from "./licentic.js";
 *   const licentic = new Licentic({ apiKey: process.env.LICENTIC_API_KEY, baseUrl: "https://dashboard.licentic.org" });
 *
 *   const check = await licentic.validate({ licenseKey, deviceId });
 *   if (!check.valid) console.log(check.code);           // EXPIRED, SUSPENDED, DEVICE_NOT_ACTIVATED, ...
 *
 *   await licentic.activate(licenseKey, { deviceId, name: os.hostname() });
 *   await licentic.recordUsage(licenseKey, "api-calls", 1);
 *
 * Webhooks (Express; keep the raw body for the signature check):
 *   app.post("/licentic/webhook", express.raw({ type: "application/json" }), (req, res) => {
 *     const event = Licentic.verifyWebhook(req.body, req.get("Licentic-Signature"), process.env.LICENTIC_WEBHOOK_SECRET);
 *     if (event.type === "license.expired") { ... }
 *     res.sendStatus(200);
 *   });
 */
import crypto from "crypto";

export class LicenticError extends Error {
  constructor(status, code, message, requestId) {
    super(message);
    this.name = "LicenticError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export class Licentic {
  constructor({ apiKey, baseUrl = "https://dashboard.licentic.org", timeoutMs = 10000 } = {}) {
    if (!apiKey) throw new Error("Licentic: apiKey is required");
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
  }

  async request(method, path, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}/api/v1${path}`, {
        method,
        headers: { "Content-Type": "application/json", "x-api-key": this.apiKey },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new LicenticError(res.status, data.error?.code || "HTTP_ERROR", data.error?.message || `HTTP ${res.status}`, data.requestId);
      }
      return data;
    } catch (err) {
      if (err.name === "AbortError") throw new LicenticError(0, "TIMEOUT", `No reply within ${this.timeoutMs} ms`);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  // { valid, code, message, license, device? } — never throws for an invalid license
  validate({ licenseKey, deviceId, productCode } = {}) {
    return this.request("POST", "/licenses/validate", { licenseKey, deviceId, productCode });
  }

  getLicense(licenseKey) {
    return this.request("GET", `/licenses/${encodeURIComponent(licenseKey)}`);
  }

  customerLicenses(email, { productCode, status } = {}) {
    const qs = new URLSearchParams(Object.entries({ productCode, status }).filter(([, v]) => v)).toString();
    return this.request("GET", `/customers/${encodeURIComponent(email)}/licenses${qs ? `?${qs}` : ""}`);
  }

  activate(licenseKey, { deviceId, name, platform, appVersion } = {}) {
    return this.request("POST", `/licenses/${encodeURIComponent(licenseKey)}/activate`, { deviceId, name, platform, appVersion });
  }

  deactivate(licenseKey, deviceId) {
    return this.request("POST", `/licenses/${encodeURIComponent(licenseKey)}/deactivate`, { deviceId });
  }

  devices(licenseKey) {
    return this.request("GET", `/licenses/${encodeURIComponent(licenseKey)}/devices`);
  }

  recordUsage(licenseKey, feature, quantity = 1) {
    return this.request("POST", `/licenses/${encodeURIComponent(licenseKey)}/usage`, { feature, quantity });
  }

  heartbeat(licenseKey, deviceId) {
    return this.request("POST", `/licenses/${encodeURIComponent(licenseKey)}/heartbeat`, { deviceId });
  }

  /**
   * Verifies a webhook and returns the parsed event. Throws when the signature is
   * wrong or older than `toleranceSeconds` (replay protection).
   * rawBody: the exact bytes received (Buffer or string), not re-serialized JSON.
   */
  static verifyWebhook(rawBody, signatureHeader, secret, toleranceSeconds = 300) {
    if (!signatureHeader || !secret) throw new LicenticError(400, "INVALID_SIGNATURE", "Missing signature or secret");
    const parts = Object.fromEntries(String(signatureHeader).split(",").map((p) => p.trim().split("=")));
    const timestamp = Number(parts.t);
    if (!timestamp || !parts.v1) throw new LicenticError(400, "INVALID_SIGNATURE", "Malformed Licentic-Signature header");
    if (Math.abs(Date.now() / 1000 - timestamp) > toleranceSeconds) throw new LicenticError(400, "SIGNATURE_EXPIRED", "Webhook timestamp is too old");
    const body = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody);
    const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(String(parts.v1));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new LicenticError(400, "INVALID_SIGNATURE", "Signature doesn't match");
    return JSON.parse(body);
  }
}

export default Licentic;
