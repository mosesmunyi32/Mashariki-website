# Mashariki Pavilion — implementation handoff

## Progress

M1 foundation is complete and locally verified (2026-11-03). M2–M6 are not complete. The owner’s 2026-11-05 food delivery/Paystack amendment is implemented as a separate addition; see below. The specification remains the implementation and acceptance contract.

Delivered: pinned Next.js App Router and React, strict TypeScript, Tailwind tokens, local fonts, PostgreSQL 16 Compose environment, full Prisma data model, SQL exclusion constraints and validation checks, repeatable seed, worker lifecycle, health endpoint, branded responsive home and room previews, lint/typecheck/unit/integration/E2E setup.

## Decisions and placeholders

- Development stays in the supplied local project and uses self-hosted Docker, as required by SPEC. The Sites skill's local workflow applies; Cloudflare hosting would conflict with the required stack.
- Prisma 7.10.1 uses its PostgreSQL driver adapter and `prisma.config.ts` (official guidance: https://www.prisma.io/docs/orm/v7). Node 24 is used in Docker; local Node 26 is supported.
- Room previews are included in M1 to make seeded data reviewable. Search filters by adult capacity only; it does not promise availability or create holds. Full date validation and physical-room assignment belong to M3.
- Three physical rooms per type. Venue session rates, all menu content, amenities, and all prices are illustrative seed data, preserved on re-seeding.
- Real property photos, logo, address, telephone, WhatsApp, map, social links, and business hours await the owner. The text mark/pavilion motif is provisional. Contact email is the specification's placeholder. Blank phone/WhatsApp/map values are omitted from the preview.
- Stock image sources (illustrative, not the actual property): images.unsplash.com. Source identifiers and filenames are in `public/placeholder/SOURCES.md`.
- Development app/worker run as UID/GID 1000 (the local owner) so shared generated source stays editable. Dockerfile also uses the unprivileged Node user.
- No admin account is created unless both seed credentials are supplied. No default admin password.
- The preview is marked noindex until real content, policies, and booking flows are ready. Public caching/ISR and final SEO arrive in M2/M6.
- The original M1 worker has been extended for food-payment reconciliation, unpaid checkout expiry and email outbox retry. The legacy Pesapal CLI remains unused; Paystack uses dashboard webhook registration.
- Shared food order/payment state services now exist in `src/lib/booking/`; room/event payment flows still belong to their later milestones.

## Pesapal

Official API v3 base URLs were checked at https://developer.pesapal.com/how-to-integrate/e-commerce/api-30-json/api-reference on 2026-10-30 and match SPEC. Endpoint payload verification will accompany implementation in M3. Sandbox transaction has not run: sandbox keys have not been supplied.

## Verification — 2026-11-03

- `docker compose up -d --build`: app, worker and PostgreSQL start successfully. App and database report healthy; the app runs as UID/GID 1000. Home page reads seeded database content.
- `npm run build`: Next.js production compilation and the separate `dist/worker.js` build pass.
- `npm run typecheck` and `npm run lint`: pass with no errors or warnings. Host Prisma generation also works after Docker startup.
- `npm test`: 9 tests pass (5 unit, 4 real PostgreSQL integration). Ten simultaneous writes for one room produce exactly one success and nine SQLSTATE `23P01` overlap violations. Adjacent stays, released inventory, FULL_DAY conflicts, and adjacent event sessions are also covered. HTTP booking concurrency will be added in M3.
- `npm run test:e2e`: 6 checks pass across desktop Chromium and Pixel 7 emulation: seed content, image loading/alt text, no horizontal overflow, room capacity filtering, room details, and responsive navigation. Screenshots were visually inspected. These are foundation checks; complete booking E2E flows are later work.
- Built worker smoke test connects to the database and handles SIGTERM. The Compose worker logs successful database heartbeats.
- Migration and seed run successfully; repeated seeding preserves existing catalog content. `.env`, generated client files, build outputs and dependencies are ignored by Git.
- `npm audit --omit=dev --json`: 0 runtime vulnerabilities after updating Nodemailer and Sharp. The full development tree still reports 23 moderate advisories through tooling dependencies. ESLint 9 matches the current Next.js plugins' supported peers; forcing major transitive replacements was avoided. Recheck these upstream fixes during M6.
- CI is configured; a hosted CI run has not occurred because no remote repository has been configured.
- Lighthouse targets, full security/booking acceptance, real Pesapal sandbox payment, production TLS, and a fresh-server deployment dry run are pending their respective milestones.

### Local Docker notes

This host denied Docker's attempt to stop the initial temporary Testcontainers database after its assertions passed. The temporary database was subsequently stopped gracefully and cleaned up. The ignored local `.env` points integration tests to the dedicated `mashariki_test` database in the project PostgreSQL container; README documents this option. Fresh checkouts default to Testcontainers. No host security policy was changed.

Development app/worker containers use the unprivileged Node user. The existing generated source and development volumes were corrected to UID/GID 1000 so Docker no longer blocks host edits. Database data was preserved. Environment files, uploads, dependencies, and generated source are excluded from new Docker image contexts.

## Owner content checklist before launch

- [ ] Approve brand identity and replace the provisional logo and stock photography.
- [ ] Confirm room inventory, amenities, prices and venue session/add-on rates.
- [ ] Confirm address, map, phone, WhatsApp, email, social links and opening hours.
- [ ] Replace sample menu and approve tax/cancellation/privacy/terms wording.
- [ ] Supply sandbox credentials for M3; live credentials, SMTP and domain/server details before launch.

## Next milestones

M2: complete public content routes, menus, gallery/lightbox, policies and performance checks.
M3: room booking, price/date validation, Pesapal mock/sandbox client, verified callback/IPN, manage booking, email outbox and expiry worker.
M4: event deposit/balance, custom enquiries and restaurant reservations.
M5: admin CRUD, authentication and roles, refunds, calendar, CSV and audit history.
M6: security hardening, SEO, production Compose/Nginx/TLS and backup/runbook, full acceptance checks.

## Owner addition — food delivery and USD card checkout (2026-11-05)

Owner instructions supersede the original v1 exclusion for food delivery and the original Pesapal-only design. SPEC §18 and AGENTS.md record the amendment.

Delivered: homepage delivery coverage and links; `/order-food` database-driven menu, quantity basket, chosen area/address and optional landmark; server-priced review with **USD 2 delivery once per order** across Ruai, Utawala, Nairobi and Ruiru; Paystack USD card-only initialize/verify adapter; signed webhook and callback reconciliation; private session/reference+email lookup; payment retry; paid printable receipt; guest/staff transactional outbox; worker reconciliation and expiry; delivery terms; and an explicitly labelled mock checkout.

Existing KES data remains KES. Food delivery stores USD cents and its own price snapshot. Real USD food prices or an owner-approved conversion rate are still needed. Local mock prices use an explicitly enabled illustrative rate, never an approved live rate. A configuration script accepts the owner's rate; it does not choose one. No bank keys were supplied or real provider charge attempted.

The payment provider boundary and database provider identity allow a future **KCB Cybersource Pay by Link** adapter. KCB merchant approval, account-specific integration/link setup, USD support, and verified payment notification details are pending. No KCB payment method is advertised as active. Cybersource Pay by Link notifications are documented at https://developer.cybersource.com/docs/cybs/en-us/paybylink/developer/all/rest/paybylink/paybylink-webhooks-intro.html ; bank-specific terms must be confirmed with KCB.

Official Paystack docs checked for USD/card initialization, transaction verification and raw-body signature validation:

- https://paystack.com/docs/payments/accept-payments/
- https://paystack.com/docs/api/transaction/
- https://paystack.com/docs/payments/webhooks/
- https://support.paystack.com/en/articles/2130690

The current docs add the timestamped `Paystack-Signature`/`whsec_` scheme alongside legacy `x-paystack-signature`; both are supported with the configured scheme and no downgrade on a bad new header. Card amounts are integer cents, not the decimal-major-unit amounts used by the old Pesapal design. All Paystack HTTP requests stay in `src/lib/paystack/`. Shared `applyPaymentStatus` locks the Payment and Booking rows and deduplicates confirmation/email effects. Amount, currency, reference and card channel are verified before food is marked received. An expired checkout paid later goes to NEEDS_ATTENTION.

Environment identity is persisted on food orders/payments; demo/test orders and queued emails cannot become live fulfillment when settings change. The default local setup is mock-only, and live activation requires separate launch flags, approved pricing, active USD processing, credentials, SMTP, staff recipients and HTTPS/session configuration. The frontend never contains provider secret keys. See README for configuration.

Final validation (2026-11-05): `npm run lint`, `npm run typecheck`, all **27 unit/integration tests**, the Next.js/worker production build, and the generated-client secret check (**25 assets**) pass. All **12 desktop/mobile E2E checks** pass, including card success/failure/retry/cancellation, the USD 2 fee, private order access, wrong-email lookup rejection, receipts, and the existing home/room flows. Menu, review and paid-order screenshots were visually inspected. The compiled worker completed a payment/email cycle during its smoke test, and the Docker app/database remain healthy. No real Paystack test/live charge or KCB transaction has been made because merchant credentials and setup are still pending. The room concurrency test also exposed PostgreSQL's valid `40P01` deadlock abort under competing GiST inserts; it now requires exactly one winner, permits only known exclusion/deadlock aborts for the other writes, and separately asserts `23P01` for an overlap with the committed winner. The exclusion constraints are unchanged. Room assignment implementation should retry transient transaction deadlocks in M3.

Known scope: staff receive paid-food details by configured email; the full staff admin panel and delivery status controls are still a later milestone. No fixed delivery ETA, distance pricing, live currency feed or automatic refund is promised. Production/domain and real merchant validation remain pending the existing deployment milestone.

Development preview note: the installed Next.js 16.4.3 Turbopack dev server repeatedly sent `reloadPage` on unchanged pages during final browser QA, resetting forms. `npm run dev` now uses Next.js's supported `--webpack` development option. Production `next build` continues to use its normal bundler and passed. This is a development-tool workaround, not a framework or hosting change.

The stable final browser run used Webpack development mode. Interactive checkout, lookup and retry controls remain disabled until hydrated so an early click cannot be lost. The private mock checkout uses a relative URL to preserve the guest cookie whether local preview is opened on localhost or 127.0.0.1.

## Owner photos — 2026-11-05

- Owner phone photos from `photos/` are processed (normalised, lightly sharpened, resized ≤1200px) into `public/photos/`: `garden-lounge.jpg`, `celebration-terrace.jpg`, `dining-hall.jpg`. `photos/image4.jpg` is a byte-identical duplicate of `imag2.jpg` and was skipped. `image5.png` was a screenshot; its dark border was cropped. `dining-hall.jpg` is only 467px wide, so keep it at tile size.
- They appear in the homepage "Inside Mashariki" gallery (`#gallery`), alongside the Unsplash placeholders, which still need replacing before launch.
- `<body suppressHydrationWarning>` in `src/app/layout.tsx` stops a hydration warning caused by browser extensions that add classes to `<body>` (e.g. `ud-body-normal`).
- Update (same day): `garden-lounge.jpg` cropped to remove a bystander. Owner photos now also replace stock in the homepage dining section (`dining-hall.jpg`), the lounge banner (`garden-lounge.jpg`), and the "Lounge Private Area" venue (`celebration-terrace.jpg`, in `prisma/seed.ts`). The seed's venue upsert uses `update: {}`, so an existing DB needs `UPDATE venue SET images = ARRAY['/photos/celebration-terrace.jpg'] WHERE slug = 'lounge-private-area';` (done on the local dev DB). Still stock: hero, rooms, Garden Pavilion, Conference Hall.

## Pesapal integration + M3 room booking — 2026-12-08

Owner received Pesapal's API 3.0 integration pack and asked for Pesapal as the **default provider**, with Paystack kept switchable (`PAYMENT_PROVIDER=pesapal|paystack`, default pesapal), plus room booking.

Delivered:
- `src/lib/pesapal/` (only Pesapal caller): token cache (refresh 30 s early), RegisterIPN/GetIpnList, SubmitOrderRequest, GetTransactionStatus, RefundRequest, CancelOrder, IPN-id resolution (`PESAPAL_IPN_ID` → Setting `pesapal` per env+URL → register on first use), checkout-host validation, redacted logging (path/HTTP/error code only), and a mock (`PESAPAL_ENV=mock`, refused in production) reusing `mock_card_payment`.
- Shared provider layer: `payments/config.ts` (provider + environment), `payments/readiness.ts` (live launch gates), `booking/payment-service.ts` (`startPayment`, `refreshPayment`, unsubmitted-attempt cleanup). `applyPaymentStatus` now handles FOOD and ROOM, records confirmation code/method/account/tracking id, and only enforces the card channel for Paystack (Pesapal may be M-Pesa).
- `GET|POST /api/pesapal/ipn`: logs `PaymentNotification`, verifies with GetTransactionStatus, always HTTP 200 with the documented JSON body (`status: 500` only when processing failed).
- `/payment/callback` accepts Pesapal's `OrderTrackingId`/`OrderMerchantReference` (matched together) and Paystack's `reference`; never trusts either.
- M3 room booking: `/book/room` (search → available types with server totals → details + review → Pay with Pesapal), `booking/room-service.ts` (SPEC §5.1 date rules, free physical room assignment, exclusion-constraint/deadlock retry, hold from Setting `booking.holdMinutes`), `/booking/room/[reference]` (private, polling, retry), `/policies/booking`, lookup for MPR-/MPF- on `/booking/manage`, "Book this room" on room pages.
- Worker: reconciles pending Pesapal and Paystack payments, expires food and room holds (room inventory released), and best-effort cancels the open Pesapal order of an expired hold. Late payment → NEEDS_ATTENTION (unchanged rule).
- `npm run pesapal:register-ipn` implemented. Client secret scan includes Pesapal keys.

Differences from SPEC §7 / docs found in a live sandbox run (Kenyan demo keys):
- An **unpaid** order returns `status_code: 0`, `payment_status_description: "INVALID"`, `error.code: "payment_details_not_found"` and body `status: "500"`. The app maps status 0 to PENDING (not INVALID); holds lapse via the expiry job instead.
- Unknown tracking id: `error.code: "invalid_order_tracking_id"` → treated as an error, not a status.
- SubmitOrderRequest with an already-used merchant reference returns the **same** order; the app relies on this to safely resubmit an attempt whose response was lost.
- GetIpnList returned `[]` immediately after a successful RegisterIPN; RegisterIPN returns the existing id for a known URL, so the script uses RegisterIPN as the source of truth.
- Bad token → HTTP 500 with `error.code: "invalid_api_credentials_provided"` (cached token is dropped).
- Amounts are decimal major units; converted with rounding to integer cents.

Decisions: review and guest details share one step on `/book/room` (summary beside the form). Food stays in USD when paid via Pesapal; live USD requires `PESAPAL_USD_ENABLED=true` after Pesapal confirms USD on the merchant account (M-Pesa is KES-only, so USD food will mostly be card). Live room booking additionally needs `ROOM_BOOKING_LIVE_ENABLED=true` because rates are still illustrative. Test-only email flag now follows each payment's environment. Admin refunds/cancel UI belong to M5; the client functions exist.

Verification (2026-12-08): lint, typecheck, build + secret scan (27 assets) pass. `npm test`: 46 pass (8 new Pesapal unit, 11 new room/IPN integration incl. 5-way race for 2 rooms, repeated IPN idempotency, expiry+release, late payment, amount mismatch, food via Pesapal). E2E serial run: 12 pass incl. new room booking (fail → retry → pay → lookup) on desktop and mobile; 2 fail on a **pre-existing** copy mismatch (`food-delivery.spec.ts` expects "Test order only." but the order page shows "Take your order"). Parallel E2E against `next dev` dropped connections; run with `--workers=1`. Real sandbox: token, IPN registration, SubmitOrder (KES), idempotent resubmit, and status check passed through the app client. A **paid** sandbox transaction still needs a public URL for IPN delivery and a manual payment on Pesapal's page.

## USD everywhere, admin panel, production deploy, paid sandbox — 2026-12-08 (round 2)

Owner instructions: price everything in USD, including food; convert room rates at **133 KES = 1 USD**; add an admin login to adjust prices and add rooms; set up production deployment; complete a real, fully paid sandbox transaction; and enable "2D" (non-3-D Secure) cards. If the app can't do the last item, the owner will ask Pesapal. Events and restaurant reservations remain out of scope.

### USD
- Migration `202612080001_usd_pricing` converts room, venue and add-on prices with `round(KES/133)` to whole dollars (minimum $1). Menu items use the existing `price_usd`, or else the KES price rounded to $0.50. The migration drops `menu_item.price_usd`, defaults booking/payment currency to USD, and records Setting `currency` = `{code: USD, convertedFromKesRate: 133, convertedOn: 2026-12-08}`. Results: Standard $49, Deluxe $71, Premium $113, Executive $165. The delivery fee stays $2.
- Older KES bookings keep their own currency and are displayed with it (`formatMoney(amount, booking.currency)`). `scripts/configure-delivery.ts`, `DELIVERY_DEMO_PRICING` and the demo conversion rate were removed.
- Live charging needs `PESAPAL_USD_ENABLED=true` (rooms and food), set once Pesapal confirms USD on the merchant account.
- Observed in sandbox: the Kenyan demo merchant accepts USD orders but **shows the payer the KES equivalent** on Pesapal's page. $49.00 was shown as KES 6,378 (about 130.2). Pesapal still reports the order as `currency: USD, amount: 49`, and that's what the app verifies. The live account's behaviour depends on its USD setup (see the request below).

### Admin panel (`/admin`)
- Auth: iron-session cookie `mashariki-admin` (httpOnly, SameSite=Strict, Secure in production, 8 h). bcrypt (cost 12) with constant-time handling of unknown emails, a per-email lockout (5 failures → 15 min) and a per-IP limit (10/min). Every page and server action calls `requireAdmin()`. Settings, staff users and refunds need ADMIN and are re-checked in the service layer (`src/lib/admin/catalog.ts`, `src/lib/booking/admin-service.ts`). Every change writes an `AuditLog` row. `/admin` is `no-store` and `noindex`, and the public header, footer and WhatsApp button are hidden there.
- Booking operations go through `src/lib/booking/admin-service.ts`, per AGENTS.md:
  - Manual confirm re-holds the room; it fails cleanly if someone else has taken it.
  - Cancel releases inventory and cancels an open Pesapal order.
  - Stay and delivery progress.
  - Refunds: Pesapal only, one per payment as Pesapal requires, amount ≤ paid. A full refund moves the booking to REFUNDED and releases the room.
- Catalogue rules:
  - Room types can't have a zero price, and price changes affect new bookings only.
  - A room with booking history can only be deactivated, not deleted.
  - A room's type can't change while it has future bookings.
  - A date block can't cover a held booking.
  - The last active admin can't be demoted or deactivated.
- Uploads: JPEG/PNG/WebP ≤ 5 MB, re-encoded with sharp (EXIF stripped, ≤1800 px, WebP), random file names, served by `/media/[name]` with a strict name check.
- `npm run admin:create` creates an admin or resets the password through a hidden prompt, so the password never appears in shell history or chat. No default password exists.
- CSV export neutralises spreadsheet formulas and is audit-logged.

### Production deploy
`Dockerfile` (multi-stage; standalone server + worker + CLI tools), `deploy/docker-compose.prod.yml` (db without a published port, a one-shot `migrate`, app on 127.0.0.1:3000, worker, log rotation), `deploy/nginx.conf` + `deploy/mashariki-proxy.conf` (host Nginx with certbot; X-Forwarded-For is overwritten to prevent rate-limit spoofing; 8 MB body limit; login rate limit), `deploy/backup.sh` (nightly pg_dump + uploads, 14-day retention), and DEPLOY.md (full runbook, including restore, the live switch and updates). Security headers are in `next.config.ts` (HSTS in production, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP). Server Action body limit: 6 MB.

The production image is named `mashariki-prod`. The dev compose project already owns `mashariki-app:latest`; using that name made the first dry run start the 5-week-old dev image.

### Real Pesapal sandbox — fully paid (2026-12-08)
Run against the app with `PESAPAL_ENV=sandbox` and the Kenyan demo keys, set as environment variables. `.env` stays on mock.
1. Booked Standard Room for 1 night on `/book/room` → **MPR-J4NAZB**, $49.00, room 101 held.
2. Redirected to cybqa.pesapal.com. Paid by card: Mastercard `5200000000002235`, exp 12/2028, CVV 123.
3. Pesapal redirected to `/payment/callback`, which verified the payment with GetTransactionStatus. The booking became **CONFIRMED**: payment COMPLETED, MasterCard `520000XXXXXX2235`, confirmation code `7967537804416057704005`, amount paid 4900 USD cents.
4. IPN: `GET /api/pesapal/ipn` with the real tracking id returned `{status: 200}`. Repeating it changed nothing (idempotent). A forged tracking id was acknowledged without changing anything. Pesapal can't deliver its own IPN to localhost; the production URL is registered in DEPLOY.md §6.
5. Refund through the admin refund service: Pesapal answered `Refund request successfully`. The refund is ACCEPTED, the booking is REFUNDED, and room 101 was released.

Other sandbox findings:
- Visa `4111111111111111` → Failed ("Error processing card transaction").
- Visa `4000000000002701` → Failed ("Request Failed. Contact Pesapal").
- Visa `4000000000001091` → Completed.
- M-Pesa in sandbox waits for a phone prompt that never arrives.
- Pesapal publishes no sandbox test cards. The ones above were found by testing.
- A localhost IPN URL can be registered in sandbox (it's stored per mode and URL).

### 2D (non-3-D Secure) cards
The app can't enable this. Pesapal's hosted page decides 3-D Secure per merchant account, and API 3.0 has no request parameter for it. Message for the owner to send to Pesapal (merchant support / account manager):

> Subject: Merchant account configuration — USD and non-3DS ("2D") card acceptance
>
> Hello Pesapal team,
> We are integrating Pesapal API 3.0 (SubmitOrderRequest + IPN) for Mashariki Pavilion's website (room bookings and food delivery). Please could you:
> 1. Enable and confirm **USD** as a transaction and settlement currency on our merchant account, and tell us whether card payers will be charged in USD or shown a KES conversion (in sandbox, the Kenyan demo merchant shows the KES equivalent).
> 2. Enable **non-3-D Secure ("2D") card processing** for Visa and Mastercard on our account, falling back to 3-D Secure where the issuer requires it, and tell us about any risk or chargeback conditions that apply.
> 3. Issue our **live** consumer key and secret, and confirm that our IPN URL `https://<our domain>/api/pesapal/ipn` (GET) can be registered.
> 4. Confirm that refunds via `/api/Transactions/RefundRequest` are enabled for our account, and the approver/username we should send.
> 5. Share any official sandbox test cards and the sandbox M-Pesa test procedure.
> Thank you.

### Verification (2026-12-08, round 2)
- `npm run lint` and `npm run typecheck` pass.
- `npm test`: **55 pass**, including 9 new admin integration tests:
  - USD price input
  - zero/invalid prices rejected
  - blocks hide availability and can be removed
  - a block over a held booking is refused
  - STAFF can't change settings or users
  - the last-admin guard
  - manual confirm → check-in → check-out
  - cancel releases the room
  - refund: STAFF refused, ADMIN accepted, a second refund refused
- Admin E2E: **6 pass** (desktop + mobile):
  - sign-in required, with a generic error on a wrong password
  - STAFF is sent to `/admin/forbidden` for Settings
  - an admin creates a room type at $123.45, adds a room, sees "USD 246.90 for 2 nights" on the public site, blocks the dates (the room disappears from search), and unblocks them (it reappears)
- Admin pages were screenshotted and inspected. Invisible outline buttons and small serif card headings were fixed.
- Production image dry run on an isolated compose project (port 3100, throwaway DB): migrate, seed and `admin:create` succeed. The pages, `/api/health` and HSTS respond as expected, and `/admin` redirects to the login page. Sign-in works, a photo upload is converted to WebP and served, and the worker completes a cycle.
- **This host cannot stop or kill Docker containers** ("permission denied", AppArmor `docker-default`). It affects every container, so the dry-run containers `mashariki-dryrun-app-1` and `mashariki-dryrun-db-1` are still running on localhost only. The owner needs to clear this with sudo; see the DEPLOY.md troubleshooting section.
- `next dev` prints a Next.js 16.4.3 security advisory notice and sometimes exits on the first start. Upgrading Next.js is recommended, as a separate change.
