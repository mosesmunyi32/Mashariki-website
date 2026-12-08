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
