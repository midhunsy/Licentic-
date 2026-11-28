# Integrating an application with Licentic

This guide is for the developers of an application (or website) whose licenses are sold through
Licentic. The same content, with copy buttons and your real URL, is on the dashboard's
**Developers** page.

Base URL: `https://dashboard.licentic.org` (your Licentic dashboard). All calls go from **your
server**, never from browser or mobile code: the API key gives access to your organization's licenses.

## 1. Get an API key

Dashboard → **API keys** → create a key, optionally limited to one product. It looks like
`lk_…` and is shown once. Send it as `x-api-key: lk_…` or `Authorization: Bearer lk_…`.

## 2. Check licenses (API v1)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/licenses/validate` | `{ licenseKey, deviceId?, productCode? }` → `{ valid, code, message, license }` |
| GET | `/api/v1/licenses/{licenseKey}` | Details, limits, usage, device count |
| POST | `/api/v1/licenses/{licenseKey}/activate` | `{ deviceId, name?, platform?, appVersion? }` — enforces the device limit |
| POST | `/api/v1/licenses/{licenseKey}/deactivate` | `{ deviceId }` — frees the seat |
| GET | `/api/v1/licenses/{licenseKey}/devices` | Active devices and the limit |
| POST | `/api/v1/licenses/{licenseKey}/usage` | `{ feature, quantity? }` — atomic, refuses to pass the limit |
| POST | `/api/v1/licenses/{licenseKey}/heartbeat` | `{ deviceId? }` — periodic check-in |
| GET | `/api/v1/customers/{email}/licenses` | A customer's licenses (`?productCode=&status=`) |
| POST | `/api/v1/license/extend` | `{ licenseId, email, days, referenceId }` — adds days to the expiry, once per `referenceId` (section 6) |

`validate` codes: `VALID`, `EXPIRED`, `SUSPENDED`, `REVOKED`, `NOT_ACTIVE`, `DEVICE_NOT_ACTIVATED`,
`PRODUCT_MISMATCH`, `LICENSE_NOT_FOUND`. `validate` always answers 200 so you can branch on `valid`.

Errors elsewhere: `{ "success": false, "message": "...", "error": { "code": "...", "message": "..." }, "requestId": "..." }`, e.g.
`API_KEY_REQUIRED` / `INVALID_API_KEY` (401), `LICENSE_NOT_FOUND` / `DEVICE_NOT_FOUND` (404),
`DEVICE_LIMIT_REACHED` / `USAGE_LIMIT_REACHED` (409), `SUSPENDED` / `EXPIRED` (403). Rate limit:
600 requests per minute per client.

**Device limit:** the license's `max-devices` limit, else its user limit, else unlimited. Set
`max-devices` on a plan's features or per license (enterprise customization).

### Node.js SDK

Download `licentic.js` from the Developers page (or `GET /api/developers/sdk/licentic.js`); it has
no dependencies (Node 18+).

```js
import { Licentic } from "./licentic.js";
const licentic = new Licentic({ apiKey: process.env.LICENTIC_API_KEY, baseUrl: "https://dashboard.licentic.org" });

const check = await licentic.validate({ licenseKey, deviceId });
if (!check.valid) throw new Error(check.code);
await licentic.activate(licenseKey, { deviceId, name: os.hostname() });
await licentic.recordUsage(licenseKey, "api-calls", 1);
```

Recommended pattern: validate at sign-in / start-up, `heartbeat` every few hours, cache the last
good answer for offline tolerance (e.g. 72 hours), and react to webhooks for immediate changes.

## 3. Receive webhooks

Dashboard → **Developers → Webhooks → Add endpoint**: an `https://` URL, the events to receive,
optionally limited to some products. Copy the signing secret (`whsec_…`, shown once).

Each request:

```
POST <your endpoint>
Content-Type: application/json
Licentic-Event: license.renewed
Licentic-Delivery: <delivery id>
Licentic-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>

{ "id": "evt_…", "type": "license.renewed", "createdAt": "…", "organizationId": "…", "data": { "license": { … } } }
```

Verify the signature over the **raw** body and reject timestamps older than 5 minutes:

```js
app.post("/licentic/webhook", express.raw({ type: "application/json" }), (req, res) => {
  const event = Licentic.verifyWebhook(req.body, req.get("Licentic-Signature"), process.env.LICENTIC_WEBHOOK_SECRET);
  // event.type, event.data.license.licenseKey, event.data.license.endDate ...
  res.sendStatus(200);
});
```

Reply 2xx within 10 seconds. Anything else is retried after 1 min, 5 min, 30 min, 2 h, 6 h and
12 h; after 50 consecutive failures the endpoint is switched off (switch it back on in the
dashboard). Events can arrive more than once or out of order: de-duplicate on `id` and compare
`license.endDate` / `status` rather than assuming order. The dashboard shows every delivery, its
reply and a **Retry now** button.

| Event | When |
|---|---|
| `license.created` | Issued to a customer (purchase: `data.source = "purchase"`; allocation: `"allocation"`) |
| `license.activated` | A queued license became active |
| `license.renewed` | Renewed; `data.license` is the new term, `data.previousLicenseId` the old one |
| `license.upgraded` | Moved to a higher plan |
| `license.seats_changed` | User limit changed (seat top-up or its refund) |
| `license.updated` | Limits customized |
| `license.suspended` / `license.reactivated` | Access paused / restored (also for every license below a suspended partner) |
| `license.expired` | Reached its end date |
| `license.revoked` | Revoked, e.g. after a full refund |
| `device.activated` / `device.deactivated` | Device added / removed |
| `pool.low_stock` | A license pool fell below 10% of its units |
| `payment.succeeded` / `payment.refunded` | Payment fulfilled (with invoice number) / refunded |
| `webhook.test` | Sent from the dashboard's Test button |

The `license` object in events and API responses:

```json
{
  "id": "…", "licenseKey": "LIC-XXXXX-XXXXX-XXXXX-XXXXX", "status": "active",
  "product": { "id": "…", "code": "GEOTRACK_…", "name": "GeoTrack" },
  "plan": { "id": "…", "name": "Professional" },
  "customer": { "id": "…", "name": "…", "email": "…", "organization": "…", "role": "customer" },
  "billingPeriod": "yearly", "startDate": "…", "endDate": "…",
  "limits": { "user-limit": 10, "max-devices": 3 }, "usage": { "user-limit": 4 }, "autoRenew": true
}
```

## 4. Show live pricing on your website

Your website's pricing page can follow the plans in Licentic: change a plan, its price,
discounts or features in the dashboard and every website shows it within a minute. No API key
is involved (a web page is public); the code only reads public prices by the product's code.
Copy the ready-made code from **API keys → Pricing on your website**, or write it yourself:

```html
<div data-licentic-pricing="GEOTRACK_X3QS" data-buy-url="licentic"></div>
<script src="https://dashboard.licentic.org/api/public/pricing-widget.js" async></script>
```

| Attribute | Meaning |
|---|---|
| `data-licentic-pricing` | The product code from the Products page (required) |
| `data-buy-url` | `licentic` (recommended): buttons open Licentic's checkout (below). Or your own link, with `{planId}` `{plan}` `{cycle}` `{licenseId}` filled in. Leave out for no buttons |
| `data-buy-text` | Button text (default "Get started") |
| `data-cycle` | Cycle shown first: `monthly`, `quarterly`, `half-yearly`, `yearly` |
| `data-accent` | Accent colour, e.g. `#0EA5E9` |
| `data-columns` | Cards per row on wide screens (default up to 4) |

The widget refreshes every 5 minutes while the page is open, keeps the last prices if a refresh
fails, and uses only safe text insertion. If your site has a Content-Security-Policy, allow
`https://dashboard.licentic.org` in `script-src` and `connect-src`.

**Your own design**: `GET /api/public/pricing/{productCode}` returns the same data as JSON (open
CORS, cached 60 s): every plan with `unitPrice`, `users`, `features[]` (readable labels), and per
billing cycle `subtotal`, `discountPct`, `gst`, `total`, `perMonth`, plus `licenseId`, the pool a
purchase would use (pass it to `POST /api/lms/purchase-license`). In the browser,
`LicenticPricing.load("GEOTRACK_X3QS")` returns it too, and the widget's element fires a
`licentic:pricing` event with it.

### Licentic checkout (no payment code on your site)

With `data-buy-url="licentic"`, a plan's button opens `https://dashboard.licentic.org/buy/{licenseId}?cycle=yearly`:
a secure page where the buyer picks the billing cycle, enters their name and email (and,
if they like, a password for the customer portal) and pays with Razorpay. Licentic creates the
payment order itself at the plan's real price, issues the license when Razorpay confirms the
payment, and emails the license key and GST invoice. Each plan in the JSON feed has this link as
`checkoutUrl`, so a custom design can use it too. Someone who already has an account is asked to
sign in first and comes straight back to the checkout.

### Taking payment on your own site

If your backend creates its own Razorpay order, charge what the feed shows: the cycle's `total`
(in paise: × 100), and send the same `amount` to `POST /api/lms/purchase-license`.

- Licentic compares that amount with the plan's price. A different amount is recorded in the
  organization's activity log (`PURCHASE_PRICE_CHECK=warn`, the default) or refused with a 400
  that states the correct price (`PURCHASE_PRICE_CHECK=enforce`). Switch to `enforce` once every
  product site charges the feed's prices.
- The pre-GST value and GST are stored with the purchase, so the GST invoice shows the right
  taxable value.
- A payment lower than its order (by ₹1 or more) issues no license: it is flagged under
  *paid, not fulfilled* in System status, to refund or settle by hand.

### Partner referrals on your site

Partners' referral links bring visitors to your site with `?ref=<code>`. The pricing widget keeps that
code for 30 days and adds it to Licentic checkout links (with your own `data-buy-url`, use `{ref}`).
If your backend creates purchases itself, pass the code on: `POST /api/lms/purchase-license`
`{ ..., "ref": "<code>" }`. The purchase, and the customer from then on, is credited to the partner.

## 5. Collect feedback

Everything sent arrives in the dashboard under **Feedback**, filed under the product (with the
average rating, filters, status, internal notes and CSV export). **Feedback → Add to a website**
builds the snippet for each product.

On the website, a floating "Feedback" button (no API key; the product's code names it):

```html
<script src="https://<dashboard>/api/public/feedback-widget.js" data-product="GEOTRACK_X3QS" async></script>
```

Or the form inside a page: `<div data-licentic-feedback="GEOTRACK_X3QS"></div>` plus the same
script without `data-product`. Options: `data-accent`, `data-title`, `data-email`
(`optional` | `required` | `hidden`), `data-position` (`right` | `left`), and `data-user-name` /
`data-user-email` when the visitor is signed in. Your own form can post
`POST /api/public/feedback/<code>` `{ rating 1-5, category idea|problem|praise|question|other,
message, name, email }` (rating or message required; 20 per hour per visitor).

From inside the software (server side, with the organization API key), tied to the customer:

```bash
curl -X POST https://<dashboard>/api/v1/feedback -H "x-api-key: lk_..." -H "Content-Type: application/json" \
  -d '{"licenseKey":"<license key>","rating":5,"category":"idea","message":"..."}'
```

Without a license key, send `productCode` instead. Feedback whose email matches a customer is
linked to that customer automatically.

**Screenshots (simplest):** send the picture itself with the feedback, up to 5, each a data URL
(`"data:image/png;base64,..."`), plain base64, or `{ "name", "data" }`; PNG, JPEG, GIF, WebP, BMP or
AVIF up to 5 MB each (shrink phone photos first if you can). The field may be called `images`,
`screenshot(s)`, `image`, `attachments` or `photos`. Licentic keeps them and shows them with the
feedback. The website widget has an "Add screenshot" button (`data-screenshots="off"` hides it).

```json
{ "licenseKey": "...", "message": "Map screen crashes", "screenshot": "data:image/jpeg;base64,/9j/4AAQ..." }
```

**Or from your own bucket:** upload the screenshots to your MinIO (or other S3-compatible) bucket
first, then send their object keys, up to 5:

```json
{ "licenseKey": "...", "message": "Sync fails", "images": ["feedback/2026/11/shot.png", "s3://other-bucket/photo.jpg"] }
```

Each image can be a key in the organization's bucket, `s3://bucket/key`, a path-style URL
(`https://minio.example.com/bucket/key`) or `{ "key", "bucket", "name" }`. Licentic reads them with
the storage settings under **Feedback → Image storage** (a read-only key is enough) and shows them
with the feedback; the bucket stays private. PNG, JPEG, GIF, WebP, BMP and AVIF up to 10 MB each;
SVG is not shown. The website form can't attach bucket images.

**Retries:** send your own id for each feedback as `externalId` (e.g. the row id in your database).
If a call times out, send it again with the same `externalId`: Licentic stores it once and answers
`200 { "duplicate": true, "id": ... }` for the repeat (`201` the first time). Keep feedback in your
own database until Licentic has answered 200/201, and retry the rest from a background job with a
timeout of at least 15 seconds.

## 6. Sign-up inside the app, and reward days (e.g. TallyConnect)

### Register from the app (no API key)

The app's own sign-up form posts the details; Licentic creates the customer, gives them an
active license of the product's free plan and emails a link to choose a password:

```bash
curl -X POST https://<dashboard>/api/external/register -H "Content-Type: application/json"   -d '{"name":"Rajesh Kumar","mobile":"9876543210","email":"rajesh@example.com","productId":"<product id or code>","plan":"Free"}'
```

- `201` → `{ "success": true, "message": "Registration successful! A link has been sent to your email to set your password.", "emailSent": true, "user": {...}, "license": { "id", "licenseKey", "plan", "status": "active", "startDate", "endDate" } }`
- `409` → `{ "success": false, "code": "USER_EXISTS", "message": "User already exists" }`
- `400` invalid name/email/mobile, or `PLAN_NOT_FREE`; `404` `PRODUCT_NOT_FOUND` / `PLAN_NOT_FOUND`;
  `409` `PLAN_UNAVAILABLE` when the free plan's pool has no units left (top it up on Licenses).

The plan is matched by name (any case) and must be priced 0 with a pool that has stock; paid plans
go through checkout. No key is needed because a desktop app can't keep one secret, so it is limited
to 20 calls per hour per IP. If you do send `x-api-key`, it must be one of this organization's keys.
A partner's referral code (`?ref=` on the link that brought the user, or one saved by the app) can be
sent as `"ref"`: the sign-up is then credited to that partner in Licentic's referral program.
After choosing a password the customer signs in to the app with email and password
(`POST /api/external/customer-login` with the API key from your backend, or `POST /api/user/login`).

### Add days to a subscription (Refer & Earn)

From **your backend** with the organization API key, when a reward is earned:

```bash
curl -X POST https://<dashboard>/api/v1/license/extend -H "x-api-key: lk_..." -H "Content-Type: application/json"   -d '{"licenseId":"<license id>","email":"user@example.com","days":7,"referenceId":"TC-REF-1042"}'
```

→ `200 { "success": true, "message": "Subscription extended successfully", "newEndDate": "2026-12-08T18:30:00.000Z", "previousEndDate": "...", "licenseId": "...", "referenceId": "TC-REF-1042", "days": 7, "alreadyApplied": false }`

- The new expiry is the **current expiry + days**, not counted from today. The customer's queued
  renewals for the product move back by the same days.
- `referenceId` is your id for the reward (up to 100 characters). Sending it again adds nothing and
  answers `200` with the current expiry and `"alreadyApplied": true`, so retries are safe. The same
  `referenceId` for a different license is `409 REFERENCE_ALREADY_USED`.
- `email` must be the license owner's (`403 EMAIL_MISMATCH`); `days` is a whole number 1–365.
- If the license was renewed or upgraded, the days go to the customer's current plan for that
  product (`licenseId` in the answer). An expired license that the days bring back into date
  becomes active again. Revoked licenses can't be extended (`409 LICENSE_NOT_EXTENDABLE`).
- Every extension is in the audit log (`license.extended`). Errors carry `success: false` and
  `message` next to the usual `error.code`.

## 7. Support tickets (help desk)

Every request becomes a numbered ticket (#1001, #1002…) in Licentic under **Support**, with stages
**Open → In progress → Waiting on customer → Resolved → Closed**, a priority, the person handling it,
a conversation with images, and the customer's 1–5 rating once it's resolved. The customer is
emailed a private link to follow it, reply and add screenshots (no account needed); signed-in
customers also see their requests under **Support** in the customer portal.

**On a product's website** (no key): Support → Website & API builds the snippet.

```html
<script src="https://<dashboard>/api/public/support-widget.js" data-product="GEOTRACK_X3QS" async></script>
<!-- or a form inside a page -->
<div data-licentic-support="GEOTRACK_X3QS"></div>
<script src="https://<dashboard>/api/public/support-widget.js" async></script>
```

Your own form can post `POST /api/public/support/<code>` `{ name, email, subject, message,
category?, images? }` (10 per hour per visitor) → `{ reference: "#1042", url }`.

**From inside a product** (server side, organization API key):

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/support/tickets` | `{ email, name, subject, message, category?, priority?, licenseKey? \| productCode?, images?, externalId?, phone?, company? }` → `201 { ticket, url }` |
| GET | `/api/v1/support/tickets?email=` | A customer's tickets (`&status=`) |
| GET | `/api/v1/support/tickets/{number}` | The ticket and its conversation (no internal notes) |
| POST | `/api/v1/support/tickets/{number}/messages` | The customer's reply `{ message, images? }` (reopens a waiting or resolved ticket) |
| POST | `/api/v1/support/tickets/{number}/feedback` | `{ rating 1-5, comment? }` once resolved |

- `images`: up to 5 per message, each `"data:image/png;base64,..."` or `{ "name", "data" }`;
  PNG, JPEG, GIF, WebP, BMP or AVIF up to 3 MB (SVG is refused).
- `externalId`: your own id for the ticket; sending it again returns the same ticket (`200`,
  `"duplicate": true`), so retries are safe.
- `url` is the customer's page for the ticket: open it from your app to show the conversation.
- `category`: `TECHNICAL_SUPPORT`, `BUG_REPORT`, `BILLING_QUESTION`, `FEATURE_REQUEST`,
  `SALES_INQUIRY`, `DEMO_REQUEST`, `ENTERPRISE_CUSTOM_PLAN`, `OTHER`. `priority`: `low`, `normal`,
  `high`, `urgent`.
- Use the organization's own key (a product-limited key sees that product's tickets only); the old
  global `EXTERNAL_API_KEY` is refused for tickets.

## 8. Go-live checklist

The Developers page shows it per product: features → plans → a pool with stock → API key →
(optional) webhook → first API call. The full API description is at `/api/docs/openapi.json`.
