# Mashariki Pavilion

A self-hosted hotel, restaurant, lounge and event website: room booking and food delivery paid through **Pesapal**, with a staff **admin panel**. `SPEC.md` is the source of truth, `AGENTS.md` records the implementation rules, and `HANDOFF.md` records decisions and verification. To put it on a server, see `DEPLOY.md`.

**Currency:** everything is in **US dollars**. Room, venue, add-on and menu prices were converted from KES at **133 KES = 1 USD** (2026-12-08); staff edit prices in `/admin`.

## What's in it

- Public site: home, rooms, room details, venues, menu, policies, and `/booking/manage` (look up a booking with its reference + email).
- **Room booking** `/book/room`: search dates → available room types with server-calculated totals → guest details → Pesapal (card or M-Pesa). A physical room is held while the guest pays. Postgres exclusion constraints make double booking impossible.
- **Food delivery** `/order-food`: menu basket, delivery area, server-priced review, Pesapal (default) or Paystack.
- **Admin** `/admin` (staff login):
  - dashboard: occupancy, revenue, arrivals and departures, payments that need attention
  - bookings and orders: search, filters, CSV export, detail with payment history and an audit timeline; manual confirm (cash/bank), cancel, check-in/out, delivery progress, re-send confirmation, Pesapal status check, refunds (admins only)
  - rooms and prices: room types with USD price, capacity, amenities and photos; physical rooms; date blocks for maintenance
  - venues and add-ons, menu, room calendar
  - settings (admins only): business details, hold time, delivery fee, cancellation text, Pesapal status and "Test connection"
  - staff users (admins only): roles ADMIN/STAFF, deactivate, reset password
- Worker (`src/worker.ts`): re-checks pending payments, expires unpaid holds (releasing rooms), cancels stale Pesapal orders, and sends the email outbox.

## Local development

Requirements: Node.js 24 (26 also works) and Docker for PostgreSQL.

```sh
cp .env.example .env            # then set SESSION_SECRET to 32+ random characters
npm ci
docker compose up -d db         # PostgreSQL on localhost:5433
npm run db:generate && npm run db:migrate && npm run db:seed
npm run admin:create            # asks for email, name and a hidden password
npm run dev                     # http://localhost:3000  (admin: /admin)
npm run worker:dev              # in a second terminal, optional
```

`npm run dev` uses Webpack mode, because the Turbopack dev server kept reloading pages. Production builds are unaffected. The whole dev stack can also run with `docker compose up --build`.

## Payments

Pesapal API 3.0 is the default provider. All Pesapal calls live in `src/lib/pesapal/`.

| `PESAPAL_ENV` | Use |
|---|---|
| `mock` (default) | Local demo checkout at `/mock-payments/…` that drives the real IPN handler and callback. Refused in production. |
| `sandbox` | Pesapal's test system. Demo keys: https://developer.pesapal.com/api3-demo-keys.txt . Test cards that complete: Mastercard `5200000000002235`, Visa `4000000000001091` (any future expiry, CVV 123). |
| `live` | Real money. Also needs `PESAPAL_USD_ENABLED=true` (after Pesapal confirms USD), `ROOM_BOOKING_LIVE_ENABLED=true`, and `DELIVERY_LIVE_ENABLED=true` for food. |

You can override settings per run without editing `.env`, e.g. `PESAPAL_ENV=sandbox PESAPAL_CONSUMER_KEY=… PESAPAL_CONSUMER_SECRET=… npm run dev`. The browser is sent back to `/payment/callback`, which confirms with Pesapal. That's why a sandbox payment works on localhost, but Pesapal's server-to-server IPN only arrives at a public URL. `npm run pesapal:register-ipn` registers `<PUBLIC_BASE_URL>/api/pesapal/ipn`.

Food can use Paystack instead with `PAYMENT_PROVIDER=paystack` (`PAYSTACK_MODE=mock|test|live`, USD card only; webhook `/api/paystack/webhook`). Callback and IPN query strings are never trusted: every payment is re-verified with the provider before a booking changes.

## Commands and checks

```sh
npm run lint
npm run typecheck
npm test                         # unit + integration (real PostgreSQL)
npx playwright install chromium
npm run test:e2e                 # add --workers=1 when testing against `next dev`
npm run build
```

Integration tests start a throwaway PostgreSQL container, or use `TEST_DATABASE_URL` (its database name must end in `_test`). Create one with `docker compose exec -T db createdb -U mashariki mashariki_test`. E2E tests need a migrated, seeded database and run with `PESAPAL_ENV=mock`. The admin E2E creates and removes its own staff accounts.

Other scripts: `npm run admin:create` (create an admin or reset their password), `npm run pesapal:register-ipn`, `npm run worker:build`, `npm run worker:start`.

## Assets and configuration

Brand tokens are in `src/app/globals.css`, and admin styles in `src/app/admin.css`. Photos uploaded in the admin panel are converted to WebP and stored in `UPLOAD_DIR` (default `./uploads`), served from `/media/…`. Stock placeholder images in `public/placeholder/` still need to be replaced with real property photos. `.env.example` documents every setting. Never commit `.env` or paste keys into chat.
