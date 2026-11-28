# Licentic API — README and operations runbook

Licentic is a multi-tenant license management system: organizations sell product plans, distribute
license pools through distributors and channel partners, take payments via Razorpay, and issue
GST invoices. This folder is the API (Node 22, Express 5, MongoDB 7 replica set).

```
Licentic-LMS/
  backend/        API (this folder)          -> container lms-backend  :4000
                  controllers/<area>/ = one file per feature area (license, payment, user, purchase),
                  re-exported by controllers/<area>.controller.js
  frontend/       dashboard (React + Vite)   -> container lms-frontend :80, proxies /api
  LMS--website/   marketing site             -> container lms-website  :80, proxies /api
  deploy/         Mongo replica-set init and nightly backup scripts
  docker-compose.yaml
```

## 1. Local development

```bash
cd backend
npm install
cp .env.example .env        # fill in JWT_SECRET (32+ chars) at minimum
npm run dev                 # needs MongoDB running as a replica set (transactions)
```

No MongoDB at hand? `npm run sandbox` starts the API on :4000 with an in-memory replica set and
demo users (`admin|company|distributor|partner|customer|customer2@sandbox.example.com`, password
`Demo@12345`) and a year of demo activity: 4 products, 12 plans, 5 distributors (`north` is
`distributor@`, plus `south@`, `west@`, `east@`, `central@`), 11 channel partners (`partner@`, `pune@`,
`chennai@`, `kolkata@` ...), about 65 customers across every zone, revenue, expiring and suspended
licenses, partner applications and support tickets. `SANDBOX_DEMO=off` skips the demo activity;
`PORT` and `SANDBOX_FRONTEND_URL` move it to other ports. It takes 1 to 3 minutes to start.
Then run the dashboard with `cd ../frontend && npm run dev` (Vite proxies `/api` to :4000).

### Tests

| Command | What it runs | Time |
|---|---|---|
| `npm run test:unit` | node:test unit tests: pricing, GST, invoice numbering, TOTP, tenant isolation, cron locks, email outbox | ~10 s |
| `npm run test:e2e` | boots the API on an in-memory replica set and runs ~290 end-to-end checks over HTTP (security, payments/webhooks, renewals, tenancy, sessions, MFA, audit, GST) | ~10 min |
| `npm test` | both | |

CI (`.github/workflows/ci.yml`) runs both, `npm audit` on production dependencies, checks the
OpenAPI file is current, builds the dashboard and website, and builds all three Docker images.

### API description

`npm run openapi` regenerates `api-docs/openapi.json` from the route files (commit the result).
It's served at `GET /api/docs/openapi.json`; import it into Postman or editor.swagger.io.

## 2. Configuration

All configuration is environment variables (see `.env.example`, which documents each one).
The important ones:

| Variable | Notes |
|---|---|
| `MONGODB_URI` | Must point at a replica set. With compose auth: `mongodb://USER:PASS@mongo:27017/licentic_lms?replicaSet=rs0&authSource=admin` |
| `JWT_SECRET` | 32+ random characters; the server refuses to start otherwise. Rotating it logs everyone out. |
| `ACCESS_TOKEN_TTL` / `REFRESH_TOKEN_TTL_DAYS` | Access token default `7h`; lower to `15m` once all clients use `/api/user/refresh`. |
| `PRODUCT_AUTH_MODE` | `warn` logs product-app calls without a valid key; `enforce` rejects them. |
| `EXTERNAL_API_KEY` | Legacy global product key. Prefer per-organization keys (Settings → API keys). |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Webhook URL: `https://<dashboard>/api/payment/webhook`, events `payment.captured`, `payment.failed`, `refund.processed`. |
| `MICROSOFT_*`, `EMAIL_FROM` | Email via Microsoft Graph. Failed sends are retried from the outbox. |
| `LMS_WEBHOOK_SECRET`, `GEOTRACK_WEBHOOK_SECRET` | Sign outbound webhooks to product backends. |
| `AUTO_RENEW_MODE` | `link` (default): auto-renew emails a ready-to-pay renewal. `charge`: customers can save a card and renewals are charged automatically (needs Razorpay recurring payments; see §5). |
| `PURCHASE_PRICE_CHECK` | Product sites that make their own Razorpay order: `warn` (default) logs a price that differs from the plan's in the activity log; `enforce` refuses the purchase (switch once every site charges the public pricing feed's prices); `off`. |
| `INVITE_TTL_HOURS` | How long an invitation link stays valid (default 72). |
| `BCRYPT_ROUNDS` | Password hash work factor (default 12, 10 to 14). Older hashes are upgraded when the person next signs in. |
| `TRUST_PROXY` | Number of proxies in front of the API: `1` (nginx only) or `2` (TLS proxy + nginx). |
| `CRON_ENABLED` | `false` disables scheduled jobs on that instance. |
| `DEFAULT_ORG_NAME` | Name for the organization that pre-multi-tenant data is assigned to. |

Never commit `.env` files, and keep `docs/` (credentials) out of shared folders.

## 3. First deployment (Docker Compose)

Prerequisites: a Linux server with Docker 24+ (Compose v2), and DNS for `dashboard.licentic.org`
and `licentic.org` pointing at it.

**HTTPS.** Something must terminate TLS in front of the containers:
- the server already has a proxy on `prod-network`: route `dashboard.licentic.org` →
  `lms-frontend:80` and `licentic.org` → `lms-website:80`; or
- no proxy yet: use the bundled Caddy (`docker-compose.caddy.yaml`, automatic Let's Encrypt
  certificates). Uncomment the four HTTPS lines in `.env` (`COMPOSE_FILE=...`, `ACME_EMAIL`,
  domains). It needs ports 80 and 443 free.

Either way there are two proxies in front of the API, so `TRUST_PROXY=2` in `backend/.env`.

```bash
cd Licentic-LMS
cp .env.compose.example .env                 # MONGO_ROOT_PASSWORD, MONGO_APP_* (see below), HTTPS lines
cp backend/.env.example backend/.env         # production values
bash deploy/deploy.sh
```

`deploy/deploy.sh` creates the Docker networks, `secrets/mongo-keyfile` and `backups/` if missing,
builds the images, runs `check:env` inside the new API image (stops on any FAIL; prints names,
never values), backs up the database when the stack is already running, starts everything and
waits until each service is healthy, then checks dashboard → API → database. Run it again for
every update (`git pull && bash deploy/deploy.sh`).

**Database login for the API.** `MONGO_APP_DB`, `MONGO_APP_USER` and `MONGO_APP_PASSWORD` in `.env`
give the API its own user with `readWrite` on one database; `mongo-init` creates it, or resets its
password to the `.env` value, on every start (so rotating it is: change both files, run deploy).
`MONGODB_URI` in `backend/.env` must use the same values:
`mongodb://USER:PASSWORD@lms-mongo:27017/DB?authSource=DB&replicaSet=rs0`. Leave the three empty to
log in as the root user instead (`authSource=admin`).

Then:

1. **Create the platform admin** (the API refuses to create admin/company accounts):
   `docker compose exec lms-backend node src/scripts/create-user.mjs --role admin --email you@licentic.org --name "Platform Admin"`
   The temporary password is printed once; it must be changed at first login. Turn on 2FA (Security page).
2. **Organizations**: the admin console creates organizations and their owner accounts.
3. **GST details**: each organization's owner fills Settings → Organization (legal name, GSTIN,
   address, invoice prefix). The GSTIN's state decides CGST+SGST vs IGST on invoices.
4. **Product keys**: each organization creates API keys (Settings → API keys) for its product
   backends, which send them as `x-api-key`.
5. **Staff** (optional): the organization owner adds employees under Staff and picks the sections
   each may use (products, licenses, partners, users, payments, support, reports, settings).
   Staff act on the organization's data; the audit log names the staff member. Only the owner
   manages staff.
6. **Razorpay webhook**: configure the URL and secret above.

## 4. Upgrading an existing installation to this release

This release adds multi-tenancy, sessions/MFA, audit logs, GST invoicing and locked crons. Data
migrations run automatically on first start and are idempotent.

1. **Back up first**: `mongodump --gzip --archive=pre-upgrade.archive.gz --uri "<current URI>"`.
   **Then rehearse the upgrade on that copy** (on any machine with Node and this repo, not the server):
   `cd backend && npm ci && npm run upgrade:dryrun -- path/to/pre-upgrade.archive.gz`.
   It loads the dump into a throwaway in-memory database, runs this release's startup migrations,
   and checks that no license, user, product, plan or transaction was lost or changed. Upgrade only
   when it prints `OK`. (Run against the 22 Sep 2026 dump: 575 licenses, 546 users, 626 transactions
   unchanged; one user's license reference stored as text was repaired.)
2. **Enable MongoDB authentication on the existing data** (the old compose ran without auth).
   `MONGO_INITDB_ROOT_*` only applies to an empty data directory, so create the user by hand
   while auth is still off, *before* switching to the new compose file:
   ```bash
   docker exec -it lms-mongo mongosh --eval '
     db.getSiblingDB("admin").createUser({ user: "licentic_root", pwd: "<MONGO_ROOT_PASSWORD>", roles: ["root"] })'
   ```
   Then fill `.env` as in §3 (same `MONGO_ROOT_PASSWORD`; `MONGO_APP_*` matching `MONGODB_URI`)
   and run `bash deploy/deploy.sh`. `mongo-init` creates the API's database user.
   If the old replica set was initiated with a member host other than `mongo:27017`
   (check `rs.conf().members`), the API can't connect: `rs.reconfig` it to `mongo:27017`.
3. **What happens on first start**: a default organization (`DEFAULT_ORG_NAME`) is created and
   every existing record is assigned to it; user and transaction indexes are rebuilt (the old
   global unique invoice-number index is replaced by a per-organization one).
4. **Product integrations**: start with `PRODUCT_AUTH_MODE=warn`, hand each product team a
   per-organization API key, watch the logs for "productAuth: unauthenticated product call allowed" warnings, then
   switch to `enforce`. Tell product teams about the renewal API changes (renewals now return a
   payable Razorpay order; activation happens on the payment webhook).
5. **Rotate secrets** that were ever stored in plain files or shared folders: `JWT_SECRET`,
   Razorpay keys and webhook secret, Microsoft client secret, `EXTERNAL_API_KEY`, database password.
   `node src/scripts/generate-secrets.mjs --keyfile` writes fresh values for everything Licentic
   generates itself (and the Mongo keyfile) to `Licentic-LMS/secrets/`, and lists where to rotate the
   Razorpay and Microsoft ones. Copy them into place, restart, delete the generated file.

## 5. Operations

### Health and status

| Endpoint | Use |
|---|---|
| `GET /health` | Liveness (Docker healthcheck). |
| `GET /health/ready`, `GET /api/health` | Readiness: 503 when MongoDB is unreachable. |
| `GET /api/admin/system-status` (admin token) | Email outbox counts and recent failures, last run/error of every cron job, and payments captured but not fulfilled. |

### Request IDs and logs

Every response has an `X-Request-Id` header (nginx generates it; the API reuses it), also included
in error bodies. Search the logs for it: `docker compose logs lms-backend | grep <id>`.
Logs are JSON (winston/morgan) and rotated by Docker (5 × 20 MB per container).
In production, unexpected errors return a generic message; details are only in the logs.

### Scheduled jobs

Jobs (license activation/expiry, reminders, renewals, daily summary, pending-payment cleanup,
analytics, email outbox) run on every API instance but take a lease in the `joblocks` collection,
so each run happens once. A crashed run's lease expires by itself. Running several API replicas
is safe.

All schedules are in business time: `TIMEZONE` (default `Asia/Kolkata`), whatever the server's
own clock is set to. "Today", reminder hours and dashboard months are IST too.

| Job | Schedule (IST) | What it does |
|---|---|---|
| `license-activation` | every minute | Activates queued licenses whose start time has come |
| `license-expiry` | every 5 minutes | Expires licenses past their end date; starts the next queued one |
| `expiry-reminders` | hourly | Emails 7, 3 and 1 day(s) before expiry, at the hour the customer usually uses the product (IST) |
| `auto-renewal` | every 6 hours | Prepares (link mode) or charges (charge mode) renewals expiring within 3 days |
| `auto-renewal-reminders` | 9:00 AM | Tells customers an auto-renewal is 3 days away |
| `daily-summary` | 6:00 PM | Summary email to platform admins |
| `pending-checkout-cleanup` | every 2 hours | Cancels checkouts left unpaid for 24 h (a late payment still gets fulfilled) |
| `user-analytics` | 11:55 PM | Nightly users / active users snapshot |
| `email-outbox` | every minute | Retries failed emails |
| `webhook-delivery` | every minute | Retries webhook deliveries with backoff |

`GET /api/admin/jobs` (platform admin) lists every job with its schedule, time zone, last run and
last error. Run a job now: `POST /api/admin/jobs/<job>/run`; for `auto-renewal` optionally
`{ "licenseId": "..." }` to process one license whatever its expiry date. Manual runs share the
schedule's lease, so they never overlap a scheduled run.

### Automatic card charging for auto-renew

With `AUTO_RENEW_MODE=charge`, a customer who turned auto-renew on can **Save a card** in the
portal: Razorpay Checkout takes an INR 1 verification payment with recurring enabled, the webhook
stores the card token and refunds the INR 1. Three days before expiry the renewal is charged to
that card (up to 1.2 × the yearly price, the limit set when the card was saved); the usual
`payment.captured` webhook activates the renewal. If the charge fails the customer gets the
payment-link email instead. Turning auto-renew off deletes the token at Razorpay.

Before enabling it in production: ask Razorpay to enable recurring payments (card tokenisation)
on the account, then try the whole flow with test keys (save a card with a Razorpay test card,
run `POST /api/admin/jobs/auto-renewal/run` with that license, confirm the renewal activates).

### Integrations: API v1, webhooks, SDK

Product teams integrate with `INTEGRATION.md` (also shown on the dashboard's Developers page).

- **API v1** (`/api/v1/...`) authenticates with organization API keys and is limited to 600
  requests per minute per client IP. Device activations live in the `licensedevices` collection.
- **Webhooks**: endpoints are in `webhookendpoints`; deliveries in `webhookdeliveries` (kept 30
  days). First attempt is immediate; the `webhook-delivery` cron retries every minute with backoff
  (1 min to 12 h, 7 attempts). After 50 consecutive failures an endpoint is switched off and shown
  as such on the Developers page. In production, endpoints must be https and resolve to public
  addresses (private, loopback and cloud-metadata addresses are refused).
- **SDK**: `backend/sdk/licentic.js`, served at `/api/developers/sdk/licentic.js`.
- **Reports**: `/api/reports/licenses` (explorer + CSV), `/summary`, `/partners`, `/product-setup`,
  `/dashboard` (home-page widgets). Partners only see their own part of the tree; the platform admin
  sees every organization. `zone` and `state` filters work on licenses and partners.

### Dashboards, personalization and zones

- **Home page** (everyone except customers): a widget dashboard with an IST greeting and clock,
  7 key-number tiles with month-on-month trends, 14 widgets, a 3/6/12-month range, product and
  organization filters, auto-refresh every 5 minutes, and an expand view per chart with its data
  table and CSV download. Edit layout mode: drag cards, sizes S/M/L/XL, hide and add widgets,
  ready-made layouts (Complete, Executive, Renewals and operations, Partner channel, Minimal).
- **Customize panel**: 10 one-click themes, 18 accent colours plus any colour, 14 sidebar themes,
  18 backgrounds (gradients, patterns, drawn scenes), the user's own photo (resized in the browser,
  stored in `users.backgroundImage`, up to ~1 MB) or an https image link with visibility and blur,
  4 card styles, 3 corner styles, 3 text sizes, 3 spacings, 6 chart palettes, chart options
  (legends, value labels, smooth lines, grid, animations), greeting style and nickname, and which
  key numbers to show. Customers get the look-and-feel tabs on their portal. Settings are saved per
  user (`users.preferences`), so they follow the user to any device.
- **Detailed analytics** stay one click away: `/organizations` (admin), `/analytics` (organization),
  `/distributor-dashboard` and `/cp-dashboard`.
- **Zones** come from each user's GST state code (`users.stateCode`): North, South, East, West,
  Central and North-East. The state is set from a GSTIN (always wins, because it decides GST), the
  customer's billing details, the partner application's `state` field, the user's own Customize
  panel, or the organization in Partners overview (`PATCH /api/user/:id/location`).

### Email delivery

A failed send is stored in `emailoutboxes` and retried after 1 min, 5 min, 30 min, 2 h and 6 h,
then marked `failed`. Message bodies are deleted once delivered or failed (they can contain
temporary passwords); finished entries expire after 7 days.

**Emails not arriving?** Open **System Settings → Email delivery** (platform admin, or the default
organization's owner). It shows whether the four settings are present, what is waiting or gave
up, Microsoft's exact error for each, and what to do; **Send a test email** sends one right away
and reports Microsoft's answer. Common causes:

- `AADSTS7000215` / `invalid_client`: the Azure client secret expired. Create a new one, set
  `MICROSOFT_CLIENT_SECRET`, restart.
- `ErrorAccessDenied`: the app registration needs the **Mail.Send application** permission with
  admin consent, and any Exchange application access policy must include the `EMAIL_FROM` mailbox.
- `ErrorInvalidUser` / `MailboxNotEnabledForRESTAPI`: `EMAIL_FROM` must be a real Exchange Online
  mailbox (licensed user or shared mailbox) in the same tenant.
- Test says "sent" but nothing arrives: check spam, and add SPF/DKIM/DMARC for the sending domain.

While email is down, nobody is blocked: when someone is added, the dashboard shows their
invitation link to copy and send another way (WhatsApp, chat), and licenses can be allocated to
them straight away.

### Payments needing attention

Before a `payment.captured` or `refund.processed` webhook changes anything, the API fetches that
payment or refund from Razorpay with the API key and checks the id, order, amount and status
match. A mismatch is answered 400 and logged as "Webhook payment does not match Razorpay" (a
forged webhook, or the wrong Razorpay account); if Razorpay can't be reached the webhook gets a
500 and Razorpay retries it. So a weak or leaked webhook secret can't fake payments, but still
rotate it.

A payment that Razorpay captured but that couldn't be fulfilled (e.g. the pool ran out of seats)
is marked `FAILED` with `failureReason` starting `PAID_NOT_FULFILLED`. They're listed under
`paidNotFulfilled` in system status: refund it from the dashboard or fulfil it manually.
Stuck `PROCESSING` payments can be released with `POST /api/payment/recover-stuck-transactions`.

### Invoices and credit notes

Invoice numbers are consecutive per organization and financial year (`PREFIX/2026-27/00001`),
allocated inside the payment transaction so a failed payment never leaves a gap. A full refund
issues a credit note (`PREFIX-CN/2026-27/00001`). PDFs: `GET /api/payment/invoice/:id` and
`GET /api/payment/invoice/:id?type=credit-note`. SAC code 997331 is printed on every invoice.

### Backups

The `mongo-backup` service writes `backups/licentic-YYYYMMDD-HHMM.archive.gz` nightly and keeps
14 days (`BACKUP_RETENTION_DAYS`). Copy them off the server (e.g. object storage). Restore:

```bash
docker compose exec mongo mongorestore --gzip --archive=/backups/<file> --drop \
  -u "$MONGO_ROOT_USER" -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin
```
(mount `./backups` into the mongo service, or `docker cp` the file in first). Test a restore every quarter.

### Accounts and security

- Lost 2FA device: after verifying the person's identity, an operator turns 2FA off in the database
  and the user enrols again from the Security page:
  `db.users.updateOne({ email: "<email>" }, { $set: { mfaEnabled: false, mfaSecret: null, mfaPendingSecret: null } })`
- Compromised account: deactivate it (revokes all its sessions immediately) or change its password.
- Every sensitive action is in the audit log (Settings → Audit log; append-only).

### Accounts and invitations

Nobody is ever sent a password. When someone is added (users, staff, a new organization's owner,
an approved partner, or a buyer who bought without choosing a password), their account gets a
password nobody knows and they are emailed a one-time link to choose their own. The link is stored
only as a hash, works once and expires after `INVITE_TTL_HOURS`.

- **Didn't get the email?** The person who added them sees the link once and can copy it; from User
  Management or Partner Program, *Send a new invitation* issues a fresh link (the old one stops working).
- **Forgot password** on an account that never chose a password sends a new invitation instead of a reset.
- **Accounts from before this change** that still have an emailed temporary password keep working;
  *Send a new invitation* retires that temporary password. Customers that the old *Create customer*
  form made with a random password (never emailed) show "Hasn't chosen a password yet" in User
  Management, with *Email them an invitation*.
- **One account per customer.** A customer has one login per organization for every product they
  hold. Buying or being given a second product with the same email adds the license to that account
  (an anonymous buyer is asked to log in first; adding the email again from the dashboard picks the
  existing customer). Older versions made a separate account per product; on start the API folds
  those into one (the account whose password was set most recently is kept; licenses, payments,
  commission lines and usage move to it; the others are closed as "merged" and their sessions end).
  Each fold is logged as "Merged duplicate customer accounts".
- Partners only see their own people: channel partners see the customers under their licenses and
  the ones they added; distributors also see their channel partners and those partners' customers.
  A partner can't give a license to another partner's customer.
- Passwords chosen in the dashboard need 10+ characters, letters and numbers, not the person's name
  or email, and not a common password. Sign-ups from product apps keep their own 8-character minimum.

### Allowed websites (CORS)

Websites that call the API from a browser (a product site showing a customer's license details, a
pricing page) must be on the allowed list. Manage it in **System Settings**: paste the site's
address and it is saved as the origin a browser sends (`https://Shop.example.com/pricing` →
`https://shop.example.com`); changes apply immediately, without a restart or code change.
`https://` vs `http://` and `www.` vs no `www.` are different websites: add each one used.
Because the list is shared by every organization, only the platform admin and the owner (or staff
with Settings) of the default organization can change it; other organizations' owners can read it.

### Bulk import (spreadsheets)

**Bulk Import** in the sidebar adds customers, partners (organization only) or license allocations
from a CSV or Excel (.xlsx) file instead of one by one.

- **Templates**: each kind has a template with the expected headings and two example rows. Column
  names may differ a little ("Email address", "Company", "GST no").
- **Preview first**: uploading checks every row and saves nothing. Each row shows *Ready*,
  *Already there* or the exact error, with its spreadsheet row number; *Rows with errors*
  downloads just the failing rows with an `error` column to fix and upload again.
- **Import** then does each row on its own, with the same rules as the dashboard: one customer
  account per email, partner privacy, the caller's own pools (the one with the most units left),
  customers get exactly 1 unit, and a customer with an active license for the product is refused. A bad row
  changes nothing and never stops the others. The import is recorded in the activity log.
- **Any length (trials):** nothing is fixed to 30/90/180/365 days. A plan can have a **fixed
  length** (License Types → edit → Fixed length, e.g. 7 for a trial): every license of it lasts
  exactly that, however it is given (allocated, checkout page, app purchase, free sign-up), and the
  checkout offers that one length. When allocating, the organization can also choose **Number of
  days** or **Until a date** for any plan (API: `durationDays` or `endDate` on
  `POST /api/license/allocate`; bulk import: `days` or `end_date` columns). Partners give the
  plan's periods. A pool's own end date does not shorten the licenses it gives out.
- **Support (help desk):** Support in the sidebar. Tickets come from product websites (widget or
  form, `support-widget.js`), from products' backends (`/api/v1/support/tickets`, organization API
  key), from customers in their portal, from the organization (New ticket) and from licentic.org's
  contact form. Stages Open → In progress → Waiting on customer → Resolved → Closed; replies email
  the customer a private link (`/support/t/<token>`) where they answer, add screenshots and rate the
  help. Internal notes stay inside the organization. Staff need the Support module. Images are
  kept in the database (3 MB each, 5 per message). Emails need working email delivery.
- **Feedback images (MinIO/S3):** products send the object keys of screenshots with
  `POST /api/v1/feedback` (`images`, up to 5). Each organization enters its storage on
  **Feedback → Image storage** (endpoint, bucket, access key, secret key; Test checks it). For the
  main organization the server's `MINIO_ENDPOINT`, `MINIO_BUCKET`, `MINIO_ACCESS_KEY`,
  `MINIO_SECRET_KEY` (and `MINIO_REGION`, `MINIO_BUCKETS`) work without that. Use a key that can
  only read the bucket. Other organizations' storage must be on a public address
  (`FEEDBACK_STORAGE_ALLOW_PRIVATE=true` lifts that). Images pass through Licentic to signed-in
  staff only; nothing is copied.
- **Two-factor:** every user can add up to 5 authenticator apps (Security page); any one gives the
  code. Adding another needs the password; removing the last one turns two-factor off. Recovery
  codes (10, one-time) are made when two-factor is turned on and can be renewed with an app code or
  the password. A user who lost every authenticator signs in with a recovery code, then adds a new
  authenticator.
- **One active license per customer per product:** giving a customer a plan they already have
  active, or any other plan of that product, is refused with "This user already has an active
  license under the <plan> plan." Nothing is created, queued or upgraded; a new license can be given
  once the current one has ended. Queued licenses made before this rule still start on time.
- **Allocations** find the person by email; with a `name` column, someone new is added as a
  customer first. Products by name or code, plans by name.
- **Invitations**: on by default, everyone new is emailed an invitation to choose their password;
  off, send them later from User Management.
- At most **1,000 rows** per file (split bigger files).
- **Export**: customers (in the import template's columns, so a file can be exported, edited and
  re-imported), partners and licenses download as CSV from the same page.

### Partner referrals and rewards

Partners (distributors, channel partners) create referral links under **Referrals**: one per product
(and per campaign if they like). A link is `https://<dashboard>/r/<code>`; it opens either
Licentic checkout for a plan or a page of the product's website (only sites on the allowed-websites
list in System Settings, so a link can't send people elsewhere), with `?ref=<code>` added.

- **Credited:** the click, the account the visitor creates, their first purchase and every later
  payment (renewals, upgrades, extra users) of that customer; refunds are taken off. The first link a
  customer comes through keeps them (first touch). A referral code is remembered in the visitor's
  browser for 30 days, on Licentic's checkout and on product sites that use the pricing widget.
- **Rewards** (Referrals → *Program & rewards*, organization only; off until turned on): a % of the
  pre-GST amount or a fixed ₹ per payment, with per-product and per-partner rates (partner wins, then
  product, then the default); paid on the client's first purchase only, or on every payment for N
  months (0 = always). Each qualifying payment earns one reward line, payable after the **hold
  period** (the refund window). A refund cancels an unpaid reward in full or takes its share back
  from the next payout; retried Razorpay webhooks never earn or take back twice. Rewards start from
  when the program is turned on (earlier payments aren't rewarded retroactively).
- **Payouts:** *Rewards* tab → *Pay* records a bank / UPI / cheque payment with its reference, or
  credits the partner's Licentic wallet (if they have one). TDS at the program's rate is deducted;
  everything ready is paid in one database transaction, so nothing is paid twice.
- **Who sees what:** a channel partner their own links, clients, rewards and payouts, plus the
  program's terms; a distributor also their channel partners' (only the partner or the organization
  pauses a link); the organization, and staff with the Partners section, everyone's. Referred
  customers count as the partner's customers.

### Partner wallets (prepaid credit)

Off for every organization until it is turned on under **Partner Wallets → Terms**. Get your CA's
view first: a partner buys credit at a discount and you issue them a GST invoice on what they
paid; the partner then bills their own customer, and Licentic issues no customer invoice for
wallet activations.

- **Top-ups:** partners pay on the Wallet page (Razorpay); the webhook adds the credit. For a bank
  payment use **Partner Wallets → Partners → Bank payment**: credit and GST invoice follow.
- **Spending:** Activate a customer takes the plan's list price (before GST) from the balance. The
  customer who already has an active license for the product is refused (nothing charged). Stock comes from the organization's pool, so a sold-out plan
  can't be activated.
- **Undo:** a partner can undo an activation or renewal for the days set in Terms; the organization
  at any time. Upgrades are corrected by hand (a wallet correction, plus the license).
- **Refunds:** a top-up can be refunded through Razorpay only while its credit is unspent. A bank
  top-up is refunded by bank, then corrected in the wallet.
- **Corrections:** every balance change is a statement line that can't be edited. Use Correct, with
  a reason, to put something right.
- **Commission into the wallet:** when recording a payout, choose *Partner's wallet* as the method.
- **Extra users:** *Add users* raises a customer's user limit until their license ends, priced for
  the days left (the same as buying them online), and takes it from the wallet.
- **Not covered yet:** a partner referral link on Licentic checkout, and undoing an upgrade or
  extra users from the wallet (use a correction).

## 6. Troubleshooting

| Symptom | Check |
|---|---|
| API exits at start with "JWT_SECRET is missing" | Set a 32+ character secret. |
| "Transaction numbers are only allowed on a replica set" | `MONGODB_URI` must include `replicaSet=rs0`; check `mongo-init` completed. |
| Every user hits rate limits together | `TRUST_PROXY` is too low for the number of proxies in front. |
| Emails not arriving | `system-status` → emailOutbox `lastError`; check Microsoft Graph credentials. |
| Product app gets 401 | It needs an organization API key in `x-api-key` (or `PRODUCT_AUTH_MODE=warn` during rollout). |
| Invoice shows "GSTIN: not registered" | The organization hasn't filled Settings → Organization. |

**Down the partner chain.** With *Channel partners get credit from their distributor* (the default),
a channel partner under a distributor can't top up from the organization: the distributor passes
credit to them (Wallet → Channel partners → Pass credit) at a discount the distributor sets for
them, never above the distributor's own. Each transfer records what the channel partner owes the
distributor (price + GST, the distributor's own invoice) and the distributor's margin; the
distributor marks it paid, or takes back unpaid credit that hasn't been spent. Channel partners
without a distributor still buy from the organization.

**Selling tools.** Partners keep their own sales team (Wallet → Sales team); activations, renewals
and transfers record the sales person and a comment. Activations can cover more users than the
plan's own, with the volume tiers and bonus months set under Terms. The Renewals tab lists
customers due or expired with last use, follow-up date and notes, and renews in one click; the
Overview tab shows new vs renewal revenue, renewals before/after expiry, users sold and, for a
distributor, credit passed on, margin, amount owed and their channel partners' sales.
