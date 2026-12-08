# Mashariki Pavilion

A self-hosted hotel, restaurant, lounge, and event booking platform. `SPEC.md` is the source of truth; `AGENTS.md` records implementation rules.

## Current milestone

M1 foundation: Next.js App Router, TypeScript strict, Tailwind, PostgreSQL 16, Prisma schema and migrations, repeatable seed, home page, shared responsive layout, and database-backed room previews. Food delivery with Paystack card checkout has been added under the owner’s 2026-11-05 amendment. Room/event booking, reservations, and administration are later milestones. Demo photography and prices are illustrative.

## Quick start with Docker

Requirements: Docker Engine with Compose, working internet for the initial image/dependency downloads, ports 3000 and 5433 available.

```sh
cp .env.example .env
docker compose up --build
```

Open http://localhost:3000. The app waits for PostgreSQL, generates Prisma Client, applies migrations, seeds data, then starts Next.js. Named volumes retain the database and uploads. Development containers run as UID/GID 1000; this matches the project owner on this Linux workstation. The separate worker starts after the app is healthy. Its M1 job checks database connectivity; booking expiry and email retry arrive in M3.

To stop without deleting data: `docker compose down`. To see logs: `docker compose logs -f app worker`.

## Local development

The dev script uses Next.js’s Webpack option to avoid repeated Turbopack refreshes observed with this local Docker setup.

Use Node.js 24 LTS (Node 26 also supported).

```sh
cp .env.example .env
npm ci
docker compose up -d db
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

`DATABASE_URL` uses `localhost:5433` on the host; Compose overrides it to `db:5432` inside containers. Do not copy production secrets into a development environment. Set a unique `SESSION_SECRET` before implementing admin auth. `SEED_ADMIN_EMAIL` and a password of 12–72 characters create an ADMIN user; blank values skip admin creation. The seed never overwrites existing content or passwords.

## Commands and checks

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

Integration tests use a real isolated PostgreSQL 16 container through Testcontainers. Docker must be accessible. Alternatively set `TEST_DATABASE_URL` to a dedicated database whose name ends in `_test`. For a persistent test database in the development container, run `docker compose exec -T db createdb -U mashariki mashariki_test` once and set `TEST_DATABASE_URL=postgresql://mashariki:local-development-only@localhost:5433/mashariki_test` in your local `.env`. This is also a workaround for hosts that cannot stop temporary Docker containers. Tests never reset or truncate an existing database. They migrate it and clean up only their own records.

E2E tests need a migrated, seeded database and use `PESAPAL_ENV=mock`. Set `E2E_BASE_URL` to test an already running preview; otherwise Playwright starts Next.js. The suite checks home/room previews, responsive navigation, and food delivery with mock card payment success, failure, retry, cancellation, lookup, privacy, and receipts. Room/event booking coverage is added with its milestones.

Other commands: `npm run db:migrate`, `npm run db:seed`, `npm run worker:dev`, `npm run worker:build`, `npm run worker:start`. `npm run pesapal:register-ipn` currently exits with a clear M3 pending message and performs no API call.

## Assets and configuration

Brand tokens live in `src/app/globals.css`. Fonts are bundled through `next/font/local`, with no Google Fonts request. Replace stock images in `public/placeholder/` with property photos using the same filenames. File names and image descriptions mark them as placeholders. Contact and WhatsApp values come from the `business` Setting; no fabricated phone or location is displayed.

`.env.example` documents all configuration. SMTP and Pesapal credentials are not needed for M1. No real payments are accepted. See `HANDOFF.md` for decisions, remaining milestones, and verification results.

## Food delivery and Paystack (owner update, 2026-11-05)

Open http://localhost:3000/order-food. Customers choose menu quantities, a delivery area and full address, review the USD total, and pay through a hosted card checkout. Food orders can be found at `/booking/manage` with reference and matching email. Paid orders have a printable receipt.

Delivery is **USD 2 per order** to **Ruai, Utawala, Nairobi, and Ruiru**. Existing KES menu and accommodation price fields keep their meaning. Paystack is the primary food card provider. KCB Cybersource is a planned additional adapter after merchant onboarding; it is not presented as an active checkout option.

The default local setup uses `PAYSTACK_MODE=mock` and `DELIVERY_DEMO_PRICING=true`. It shows an explicit demo notice and illustrative USD food prices (an example KES 130 per USD conversion, not a live or approved rate). The demo page offers successful, failed, and cancelled payment simulation. No card details or real money are involved. Mock endpoints and the sample-price conversion refuse production.

### Approve food prices

The owner has confirmed the delivery fee but not USD food prices or an exchange rate. Before real checkout, either set each available `MenuItem.priceUsd` in integer USD cents, or supply an approved KES-per-USD rate:

```sh
npm run delivery:configure -- --kes-per-usd YOUR_APPROVED_RATE
```

Replace `YOUR_APPROVED_RATE` with the rate the owner has approved. The command does not choose a market rate or enable live payments. `Setting.delivery` stores the rate in hundredths, the delivery fee (200 cents), and minimum food subtotal (default 0). Explicit USD item prices take priority. Each saved order keeps its own line prices and rate snapshot. Price changes between review and payment require another review.

### Real Paystack test mode

Set `PAYSTACK_MODE=test`, `DELIVERY_DEMO_PRICING=false`, and the Paystack **test** secret key in the private `.env`. Configure approved USD prices/rate as above. Register your publicly reachable HTTPS webhook URL `/api/paystack/webhook` in Paystack. The server initializes `https://api.paystack.co/transaction/initialize` with USD cents and `channels: ["card"]`, then verifies `/transaction/verify/:reference`. Card data is entered only on Paystack.

For the new timestamped `Paystack-Signature`, set `PAYSTACK_WEBHOOK_SECRET` to the dashboard signing secret, and use `PAYSTACK_WEBHOOK_SECRET_PREVIOUS` during rotation. Without a new signing secret configured, legacy `x-paystack-signature` is checked using the API secret. Never trust callback parameters as proof of payment. Configure the new signing secret when your account's webhooks carry the new header; the handler rejects a bad new header rather than falling back to a weaker one.

### Live activation

After a successful real-provider test and owner price/content approval, configure a unique production session secret, HTTPS `PUBLIC_BASE_URL`, approved USD pricing, SMTP and `ADMIN_NOTIFY_EMAILS`, the live Paystack secret key, and these flags:

```text
PAYSTACK_MODE=live
PAYSTACK_USD_ENABLED=true
DELIVERY_LIVE_ENABLED=true
DELIVERY_DEMO_PRICING=false
```

USD processing must be enabled for the Paystack merchant account. Paystack states that Kenyan USD payouts require a USD account at a Kenyan bank: https://support.paystack.com/en/articles/2130690 . The app does not enable a bank feature or obtain merchant approval for you. Never send merchant keys in chat or commit them.

Payment and order records retain MOCK/TEST/LIVE identity; test orders cannot be resumed as live charges. Test notifications remain marked as tests and are excluded from live SMTP delivery. For a deliberate SMTP test in a non-live environment only, set `SMTP_SEND_TEST_EMAILS=true`; default is false. Pending payments are reconciled and unpaid food checkout expires through the worker. Unverifiable payments stay pending for a later check. Late paid expired orders require staff review. The customer and staff get one confirmation outbox entry per confirmed order; SMTP errors are retried up to three attempts.

Food E2E checks require the mock preview and refuse to proceed without its demo notice. CI configures the mock environment and a test session secret. `npm run build` checks generated client assets for server-only keys. The food work does not complete the remaining accommodation, event, or admin milestones.
