# Mashariki Pavilion — Website & Booking Platform Specification

| | |
|---|---|
| **Version** | 1.0 (2026-10-30) |
| **Owner** | Moses Munyi |
| **Spec author / reviewer** | Claude (senior dev: writes spec, verifies build) |
| **Implementer** | Codex (builds, tests, documents) |
| **Target** | Self-hosted on the owner's Linux server |

---

> **Owner amendment — 2026-11-05:** Food ordering and delivery are now in scope. Paystack is the primary card-payment provider, USD is the food-checkout currency, and delivery is USD 2 per order to Ruai, Utawala, Nairobi, and Ruiru. KCB Cybersource payment links are planned after merchant onboarding. See §18; it takes precedence over the original Pesapal/KES-only assumptions below.

## 1. Overview

Mashariki Pavilion is a **hotel, lounge and restaurant** that also rents **premium rooms** and hosts **events**. The website must:

1. Present the business well (rooms, restaurant, lounge, events, gallery, contact).
2. Let guests **book and pay for rooms online** by card through **Pesapal (API v3)**.
3. Let customers **book event venues and pay a deposit online** through Pesapal, or send a quote request for anything custom.
4. Let diners **reserve a restaurant table** (free, no payment).
5. Give staff a simple **admin panel** to manage bookings, rooms, venues, menu, prices and settings.

Keep it **simple, fast, mobile-first and reliable**. Do not add features that are not in this document. If something is unclear, choose the simplest reasonable option and record it in `HANDOFF.md` (see §14).

### 1.1 Out of scope (v1)
- Channel managers / OTA sync (Booking.com, Airbnb)
- Loyalty programmes, coupons and gift cards
- Multi-property and multi-currency (KES only)
- Customer accounts and logins. Guests manage a booking with its **reference + email**.
- Automatic refunds. Staff start refunds from the admin panel, and the refund goes through the Pesapal Refund API (§7.7).

---

## 2. Tech stack (fixed — do not substitute)

| Concern | Choice |
|---|---|
| Framework | **Next.js (current stable, App Router) + TypeScript (strict)** |
| Styling | Tailwind CSS. No heavy UI kit; small local components are fine (shadcn/ui style). |
| Database | **PostgreSQL 16** |
| ORM | **Prisma**, plus raw SQL migrations where needed (exclusion constraints, §6.3) |
| Validation | Zod, on every server input |
| Admin auth | Email + password (argon2 or bcrypt), httpOnly secure session cookie (iron-session or Auth.js credentials) |
| Email | Nodemailer over SMTP, templates in React Email or plain HTML |
| Images | Local uploads to a mounted volume (`/app/uploads`), served via Next/Image |
| Scheduled jobs | One in-app worker started by a separate `worker` container (`node dist/worker.js`) running on an interval. No external queue. |
| Tests | Vitest (unit/integration), Playwright (E2E), a Pesapal **mock server** for tests |
| Deploy | **Docker Compose** (`app`, `worker`, `db`) behind **Nginx** with Let's Encrypt TLS |
| Timezone / locale | `Africa/Nairobi`, `en-KE`, currency KES |

All money is stored as **integers in KES minor units (cents)**. Format it for display only.

---

## 3. Brand & design direction

- Name: **Mashariki Pavilion** ("Mashariki" is Swahili for "East").
- Mood: warm, premium, calm. East African hospitality, not generic corporate.
- Palette (placeholder until the owner supplies a brand kit): deep ebony `#1B1714`, warm brass/gold `#B08D57`, sand `#EFE6D8`, off‑white `#FAF7F2`, muted green accent `#3F5A4A`. Define them as CSS variables or Tailwind theme tokens so they are easy to swap.
- Type: a serif for headings (e.g. *Cormorant Garamond* or *Playfair Display*), a clean sans for body text (e.g. *Inter*). Self-host the fonts with `next/font`.
- Photography-led layouts: large hero images, generous whitespace.
- Use placeholder images in `/public/placeholder/`, named clearly so they can be replaced.
- Accessibility: WCAG 2.1 AA contrast, full keyboard navigation, visible focus states, alt text on every image.
- A floating **WhatsApp click-to-chat** button that links to the number in Settings.

---

## 4. Sitemap & page requirements

### 4.1 Public pages

| Route | Purpose / required content |
|---|---|
| `/` | Hero (image, tagline, **availability search widget**: check-in, check-out, guests → `/book/room`). Four highlight cards (Rooms, Restaurant, Lounge, Events). Featured room types. Short "About" section. Gallery strip. Location map embed + contact strip. |
| `/rooms` | Grid of active room types: photo, name, from-price per night, max guests, key amenities, "View" / "Book" buttons. |
| `/rooms/[slug]` | Image gallery, description, amenities list, occupancy, price per night, policies (check-in/out times), a booking widget prefilled with the room type. |
| `/book/room` | Multi-step booking flow (§5.1). |
| `/restaurant` | Intro, opening hours, **menu** grouped by category (from the DB), **table reservation form** (§5.3). |
| `/lounge` | Intro, hours, ambience photos, drinks highlights, a dress code / policies text block, link to table reservation. |
| `/events` | Overview of hosting, list of venues (capacity, from-price), event types (weddings, conferences, birthdays, corporate), FAQ. |
| `/events/[slug]` | Venue detail: gallery, capacities (seated/standing), sessions & prices, available add-ons, booking widget. |
| `/book/event` | Event booking flow (§5.2). |
| `/gallery` | Masonry/grid gallery with categories (Rooms, Restaurant, Lounge, Events), and a lightbox. |
| `/contact` | Address, map, phone, email, WhatsApp, contact form (stored in DB and emailed to admin). |
| `/booking/manage` | Lookup form (reference + email) that shows booking status, details, payment status, a **"Pay now"** button if a payment is still due and the hold is valid, and a **"Download receipt"** button (PDF or printable HTML) if paid. |
| `/payment/callback` | Pesapal redirect target (§7.5). Shows a "Confirming your payment…" state, then the result. |
| `/payment/cancelled` | Shown when the user cancels at Pesapal. Offers "Try again". |
| `/policies/terms`, `/policies/cancellation`, `/policies/privacy` | Static content, editable later as Markdown files in `/content/`. |
| `404`, `500` | On-brand error pages. |

Global: sticky header (logo, nav, **Book Now** button), footer (contact, hours, social links, policy links, © year).

### 4.2 Admin pages (`/admin`, auth required)

| Route | Purpose |
|---|---|
| `/admin/login` | Login. Rate-limited, generic error message. |
| `/admin` | Dashboard: today's check-ins and check-outs, upcoming events (7 days), pending payments, revenue this month (sum of completed payments), occupancy % for today. |
| `/admin/bookings` | Table of all bookings. Filters: type (room/event), status, date range, search (reference, name, email, phone). Pagination. CSV export. |
| `/admin/bookings/[id]` | Full detail, payment attempts, status timeline (audit log). Actions: confirm manually (cash/bank payment, requires a note), cancel, mark checked-in / checked-out (rooms) or completed (events), **request refund** (§7.7), resend confirmation email, **generate balance payment link** (events). |
| `/admin/calendar` | Month view: room occupancy per room and venue bookings per day. Read-only in v1. |
| `/admin/rooms` | CRUD for room types (name, slug, description, amenities, max adults/children, price per night, images, active, sort order) and physical rooms (number/name, room type, active). **Block dates** per room (maintenance). |
| `/admin/venues` | CRUD for venues (name, slug, description, seated/standing capacity, price per session, images, active) and add-ons (name, price type FLAT / PER_GUEST, price, venues it applies to, active). |
| `/admin/restaurant` | CRUD for menu categories and items (name, description, price, image, available, sort). List of table reservations with confirm / cancel / mark seated / no-show. |
| `/admin/messages` | Contact form submissions, mark as read. |
| `/admin/settings` | Business info (name, phone, WhatsApp, email, address, map embed URL, social links, hours text), check-in/out times, payment hold minutes (default 20), event deposit % (default 50), tax display text, cancellation policy summary. **Pesapal status panel**: environment (sandbox/live, read from env), registered IPN ID, a "Test connection" button. |
| `/admin/users` | ADMIN role only. CRUD for staff users (roles: `ADMIN`, `STAFF`). STAFF cannot access users or settings, or issue refunds. |

---

## 5. Booking flows

### 5.1 Room booking (`/book/room`)

**Step 1: Search.** Check-in date, check-out date, adults, children.
- Rules: check-in ≥ today (Nairobi time); check-out > check-in; max stay 30 nights; bookings at most 365 days ahead.

**Step 2: Choose room type.** Show only room types where **at least one physical room** is free for every night of the range and occupancy fits. For each, show nightly price × nights = total.

**Step 3: Guest details.** First name, last name, email, phone (validate Kenyan and international E.164; default country code +254), country, arrival time (optional), special requests (optional, max 500 chars), and a checkbox accepting the terms and cancellation policy (required).

**Step 4: Review & pay.** Summary with dates, nights, room type, guests, price breakdown and total. Pressing **"Pay with Pesapal"** makes the server:
1. Re-validate all inputs and **recompute the price on the server**. Never trust client prices.
2. In one DB transaction, **assign a specific free room** and create the `Booking` with status `PENDING_PAYMENT` and `holdExpiresAt = now + holdMinutes`. The exclusion constraint (§6.3) guarantees that no overlap is possible. If assignment fails, return "Sorry, that room was just taken" and send the user back to Step 2.
3. Create a `Payment` attempt and call Pesapal `SubmitOrderRequest` (§7.3).
4. Redirect the browser to Pesapal's `redirect_url`.

**After payment:** see §7.5–7.6. On confirmation, the guest gets a confirmation email and the admin gets a notification email.

Room bookings are paid in full online (100%).

### 5.2 Event booking (`/book/event`)

**Step 1: Venue, date & session.** Venue, event date, session, event type (Wedding, Conference/Meeting, Birthday, Corporate, Other), expected guests.
- Sessions (stored in a config constant, editable in code):
  - `MORNING` 08:00–13:00
  - `AFTERNOON` 14:00–18:00
  - `EVENING` 18:00–23:00
  - `FULL_DAY` 08:00–23:00
- A venue/session is unavailable if it overlaps an existing `PENDING_PAYMENT` (unexpired) or `CONFIRMED` event booking on that venue. `FULL_DAY` conflicts with all other sessions.
- Guests must be ≤ the venue's standing capacity. Event date must be at least 3 days ahead and at most 18 months ahead.

**Step 2: Add-ons.** Checkboxes and quantities for the venue's active add-ons (e.g. catering per guest, PA system, décor, projector). Show a live price.

**Step 3: Contact details.** Name, organisation (optional), email, phone, notes (max 1000 chars), terms checkbox.

**Step 4: Review & pay deposit.** Total = venue session price + add-ons. **Amount due now = deposit % of the total** (from Settings, rounded up to the whole shilling). The pay flow is the same as for rooms. Status is `PENDING_PAYMENT`, then `CONFIRMED` once the deposit is paid. The balance is shown as outstanding.

**Balance:** from the booking page, admin can **generate a balance payment link** that creates a new Payment attempt for the outstanding amount. It is emailed to the customer and opens `/booking/manage`. When the balance is paid, `amountPaid == total`.

**Quote request alternative:** a "Need something custom? Request a quote" form on `/events` (venue optional, date, guests, details). It is stored as an `EventEnquiry` and emailed to admin. No payment and no inventory hold.

### 5.3 Restaurant table reservation (`/restaurant`)
Fields: name, phone, email, date, time (15-minute slots within opening hours from Settings; default 07:00–22:00), party size (1–20), notes. It is stored as a `TableReservation` with status `REQUESTED`. The guest gets a "request received" email; admin gets a notification. Admin confirms or declines, and the guest is emailed. No payment and no capacity engine in v1.

### 5.4 Booking reference format
- Rooms: `MPR-` + 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no ambiguous chars). Example: `MPR-7K3QX9`.
- Events: `MPE-XXXXXX`. Table reservations: `MPT-XXXXXX`.
- References must be unique (DB unique constraint plus a retry loop on collision).

---

## 6. Data model

Prisma models. The names are indicative; keep the semantics.

```text
AdminUser        id, email (unique), name, passwordHash, role(ADMIN|STAFF), active, createdAt, lastLoginAt

RoomType         id, slug(unique), name, description, amenities(string[]), maxAdults, maxChildren,
                 pricePerNight(int cents), images(string[]), active, sortOrder, createdAt, updatedAt
Room             id, roomTypeId→RoomType, name (e.g. "101"), active
RoomBlock        id, roomId→Room, startDate(date), endDate(date, exclusive), reason, createdById

Venue            id, slug(unique), name, description, capacitySeated, capacityStanding,
                 priceMorning, priceAfternoon, priceEvening, priceFullDay (int cents, nullable = session not offered),
                 images(string[]), active, sortOrder
AddOn            id, name, description, priceType(FLAT|PER_GUEST), price(int cents), active
VenueAddOn       venueId, addOnId (join)

Booking          id, reference(unique), type(ROOM|EVENT),
                 status(PENDING_PAYMENT|CONFIRMED|CHECKED_IN|COMPLETED|CANCELLED|EXPIRED|REFUNDED|NEEDS_ATTENTION),
                 firstName, lastName, email, phone, country, organisation?, notes?,
                 subtotal, total, amountDueNow, amountPaid (int cents), currency('KES'),
                 holdExpiresAt?, confirmedAt?, cancelledAt?, createdAt, updatedAt
RoomStay         bookingId (1:1), roomId→Room, roomTypeId, checkIn(date), checkOut(date, exclusive),
                 nights, adults, children, nightlyRate, arrivalTime?
EventDetail      bookingId (1:1), venueId→Venue, eventDate(date), session, startsAt(timestamptz), endsAt(timestamptz),
                 eventType, guests, addOns(json: [{addOnId,name,priceType,unitPrice,qty,lineTotal}])

Payment          id, bookingId→Booking, merchantReference(unique, ≤50 chars), orderTrackingId(unique, nullable),
                 purpose(FULL|DEPOSIT|BALANCE), amount(int cents), currency,
                 status(INITIATED|PENDING|COMPLETED|FAILED|INVALID|REVERSED),
                 paymentMethod?, confirmationCode?, paymentAccount?, statusDescription?,
                 rawLastStatus(json), redirectUrl?, createdAt, updatedAt, completedAt?
PaymentNotification id, orderTrackingId, merchantReference, type(IPNCHANGE|CALLBACKURL|RECURRING), rawQuery(json), receivedAt, processedAt?, result?
Refund           id, paymentId, amount, remarks, requestedById, status(REQUESTED|ACCEPTED|REJECTED), pesapalResponse(json), createdAt

TableReservation id, reference, name, email, phone, date, time, partySize, notes, status(REQUESTED|CONFIRMED|DECLINED|SEATED|NO_SHOW|CANCELLED), createdAt
EventEnquiry     id, name, email, phone, venueId?, date?, guests?, details, status(NEW|CONTACTED|CLOSED), createdAt
MenuCategory     id, name, sortOrder, active
MenuItem         id, categoryId, name, description, price(int cents), image?, available, sortOrder
ContactMessage   id, name, email, phone?, subject, message, read, createdAt
Setting          key(unique), value(json)
AuditLog         id, actorType(SYSTEM|ADMIN|GUEST|PESAPAL), actorId?, entity, entityId, action, data(json), createdAt
```

### 6.1 Status rules
- `PENDING_PAYMENT → CONFIRMED`: when the payment covering `amountDueNow` reaches `COMPLETED`.
- `PENDING_PAYMENT → EXPIRED`: when the hold expires and Pesapal confirms that payment is not completed (§7.8).
- `EXPIRED → CONFIRMED`: if a late payment completes **and** the inventory is still free. If the inventory is no longer free, set `NEEDS_ATTENTION` and alert admin by email (they will refund or rebook).
- `CONFIRMED → CANCELLED`: by admin only. A refund is a separate, explicit admin action.
- Every status change writes an `AuditLog` row.

### 6.2 Inventory-holding statuses
A booking holds inventory if its status is `CONFIRMED`, `CHECKED_IN` or `NEEDS_ATTENTION`, or if it is `PENDING_PAYMENT` with `holdExpiresAt > now()`.

### 6.3 Double-booking protection (mandatory)
Enforce this at the **database level**, not only in application code:
- Enable `btree_gist`.
- Add a denormalised `holdsInventory boolean` to `RoomStay` and `EventDetail`. Keep it in sync with the booking status in the same transaction. The expiry job flips it to false.
- `RoomStay`: `EXCLUDE USING gist (room_id WITH =, daterange(check_in, check_out, '[)') WITH &&) WHERE (holds_inventory)`.
- `RoomBlock`: application-level check in the same transaction. Blocked rooms are excluded from assignment.
- `EventDetail`: `EXCLUDE USING gist (venue_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (holds_inventory)`.
- Catch the exclusion-violation error (SQLSTATE `23P01`) and turn it into a friendly "just taken" response.
- There **must** be a test that fires concurrent booking requests for the last free room and asserts that exactly one succeeds.

---

## 7. Original Pesapal design (superseded for current implementation by §18)

### 7.1 Environments & config

| Env | Base URL |
|---|---|
| Sandbox | `https://cybqa.pesapal.com/pesapalv3` |
| Live | `https://pay.pesapal.com/v3` |

Env vars: `PESAPAL_ENV` (`sandbox`|`live`), `PESAPAL_CONSUMER_KEY`, `PESAPAL_CONSUMER_SECRET`, `PESAPAL_IPN_ID` (optional; if empty, register on boot and store it in `Setting`), `PUBLIC_BASE_URL`.

Codex must check endpoint paths and field names against the **current official Pesapal v3 docs** (developer.pesapal.com). If they differ from this section, follow the docs and record the difference in `HANDOFF.md`.

Put all Pesapal code in **one module**: `src/lib/pesapal/` (`client.ts`, `types.ts`, `status.ts`). No Pesapal calls anywhere else.

### 7.2 Authentication
`POST /api/Auth/RequestToken` with `{ consumer_key, consumer_secret }` returns `{ token, expiryDate }`. Cache the token in memory and refresh it about 30 s before expiry (tokens are short-lived, about 5 min). Every later call sends `Authorization: Bearer <token>`, `Accept: application/json` and `Content-Type: application/json`.

### 7.3 IPN registration
`POST /api/URLSetup/RegisterIPN` with `{ url: "<PUBLIC_BASE_URL>/api/pesapal/ipn", ipn_notification_type: "GET" }` returns `ipn_id`. Provide the CLI script `npm run pesapal:register-ipn`. It is idempotent: it checks `GET /api/URLSetup/GetIpnList` first.

### 7.4 Submit order
`POST /api/Transactions/SubmitOrderRequest`:
```json
{
  "id": "<Payment.merchantReference>",
  "currency": "KES",
  "amount": 12500.00,
  "description": "Mashariki Pavilion – Deluxe Room, 2 nights (MPR-7K3QX9)",
  "callback_url": "<PUBLIC_BASE_URL>/payment/callback",
  "cancellation_url": "<PUBLIC_BASE_URL>/payment/cancelled?ref=<reference>",
  "notification_id": "<ipn_id>",
  "billing_address": {
    "email_address": "...", "phone_number": "...", "country_code": "KE",
    "first_name": "...", "last_name": "..."
  }
}
```
- `merchantReference` = `<bookingReference>-<attemptNo>` (e.g. `MPR-7K3QX9-1`). It is unique for every attempt, so a retry never reuses one.
- `description` must be ≤ 100 chars.
- Store `order_tracking_id` and `redirect_url` on the Payment and set `status = PENDING`.
- If Pesapal returns an error, mark the Payment `FAILED`, keep the booking `PENDING_PAYMENT` (still held), and show "Payment could not be started, please try again" with a retry button.
- Use a full-page redirect, not an iframe. It is more reliable on mobile.
- Pesapal's hosted page may also offer mobile money (M-Pesa). That is acceptable, and the flow is the same.

### 7.5 Callback (browser redirect)
Pesapal redirects to `/payment/callback?OrderTrackingId=…&OrderMerchantReference=…&OrderNotificationType=CALLBACKURL`.
- **Never trust the query string.** Look up the Payment, then call **GetTransactionStatus** (§7.6) on the server and apply the result.
- If the status is still pending, show "We're confirming your payment…". Poll a lightweight status endpoint every 3 s for up to 60 s, then show "Payment is processing; we'll email you once confirmed" with a link to `/booking/manage`.

### 7.6 IPN & status check
- Route: `GET /api/pesapal/ipn` (also accept `POST` defensively).
- Log the raw notification in `PaymentNotification` first.
- Call `GET /api/Transactions/GetTransactionStatus?orderTrackingId=<id>`.
- Map `status_code`: `0 → INVALID`, `1 → COMPLETED`, `2 → FAILED`, `3 → REVERSED`. Anything else stays `PENDING`.
- Before marking `COMPLETED`, verify that the **amount and currency match** the Payment record. On a mismatch, set the booking to `NEEDS_ATTENTION` and alert admin.
- Processing must be **idempotent**. Use one shared function, `applyPaymentStatus(paymentId, statusResponse)`, for the callback, IPN, expiry job and admin "refresh status". It runs in a transaction with `SELECT … FOR UPDATE` on the Payment row, and it is a no-op if the status has not changed. Side effects (confirmation emails, amountPaid increment) happen **exactly once**, even if Pesapal sends the IPN several times.
- Respond to Pesapal with HTTP 200 and JSON:
  `{ "orderNotificationType": "IPNCHANGE", "orderTrackingId": "...", "orderMerchantReference": "...", "status": 200 }`
  Return `status: 500` in the body only if processing actually failed, so Pesapal retries.

### 7.7 Refunds (admin)
`POST /api/Transactions/RefundRequest` with `{ confirmation_code, amount, username, remarks }`. Only ADMIN users can do this. A confirmation dialog is required. Store the request and response in `Refund`. Set the booking to `REFUNDED` only after Pesapal accepts the refund. Partial refunds are allowed (amount ≤ paid).

### 7.8 Expiry job (worker, every 2 minutes)
For each `PENDING_PAYMENT` booking where `holdExpiresAt < now()`:
1. For each of its Payments with an `orderTrackingId`, call GetTransactionStatus and apply it.
2. If the booking is now confirmed, stop. Otherwise set it to `EXPIRED`, release inventory (`holdsInventory = false`) and audit-log the change.

Also, every 10 minutes, re-check `PENDING` payments created in the last 48 h. This catches missed IPNs.

### 7.9 Security notes
- Card data never touches our servers (Pesapal hosted page). No card fields in our forms.
- Secrets live only in env, never in client bundles. Add a test or lint check that `PESAPAL_` vars are not referenced from client components.
- Log Pesapal request/response bodies with secrets and tokens redacted.

---

## 8. Emails (transactional)

All emails share a branded HTML layout with a plain-text fallback. Sender: `SMTP_FROM`. Admin recipients come from the `ADMIN_NOTIFY_EMAILS` env var (comma-separated).

| Trigger | To | Content |
|---|---|---|
| Booking confirmed (room) | Guest | Reference, dates, room type, guests, amount paid, check-in/out times, address, map link, cancellation policy, manage-booking link |
| Deposit paid (event) | Customer | Reference, venue, date/session, guests, add-ons, total, paid, **balance due**, manage link |
| Balance payment link | Customer | Amount, link |
| Payment failed | Guest | Retry link (only if the hold is still valid) |
| Booking expired | Guest | "Your hold expired, no charge was made", link to book again |
| New confirmed booking / NEEDS_ATTENTION | Admin | Summary + admin link |
| Table reservation received / confirmed / declined | Guest | Details |
| New table reservation / enquiry / contact message | Admin | Details |

If an email fails to send, log it. The booking flow must not fail because of email. Add a retry in the worker (max 3 attempts, stored in an `EmailOutbox` table).

---

## 9. Non-functional requirements

- **Performance:** Lighthouse mobile ≥ 90 for Performance, Accessibility, Best Practices and SEO on `/`, `/rooms` and `/events`. Images go through `next/image` with proper sizes. Public pages are static/ISR where possible.
- **SEO:** per-page `<title>`/meta description, Open Graph tags, `sitemap.xml`, `robots.txt` (disallow `/admin`, `/api`, `/payment`, `/booking`), `schema.org` JSON-LD (`Hotel`, `Restaurant`, `EventVenue`).
- **Security:** HTTPS only; security headers (CSP, HSTS, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy); CSRF protection on forms (Server Actions or tokens); rate limiting (in-memory or DB-backed) on booking creation, login, contact and reservation forms (e.g. 10/min/IP); honeypot field on public forms; parameterised queries only; admin session timeout 8 h; image upload checks (type, ≤ 5 MB, re-encoded with `sharp`).
- **Privacy:** collect only the fields listed. The privacy page explains data use (Kenya Data Protection Act 2019).
- **Reliability:** all multi-step writes in transactions; health endpoint `GET /api/health` (DB ping) for monitoring; structured JSON logs (pino).
- **Dates:** store stays as `date` (no time). Store event times as `timestamptz`. Compute "today" in `Africa/Nairobi`. Write tests around midnight boundaries.
- **Browser support:** last 2 versions of Chrome, Safari (iOS), Firefox, Edge, and Samsung Internet.

---

## 10. Configuration (`.env.example`)

```bash
# App
NODE_ENV=production
PUBLIC_BASE_URL=https://www.masharikipavilion.co.ke   # placeholder
SESSION_SECRET=change-me-32+chars
DATABASE_URL=postgresql://mashariki:password@db:5432/mashariki

# Pesapal
PESAPAL_ENV=sandbox
PESAPAL_CONSUMER_KEY=
PESAPAL_CONSUMER_SECRET=
PESAPAL_IPN_ID=

# Email
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Mashariki Pavilion <bookings@masharikipavilion.co.ke>"
ADMIN_NOTIFY_EMAILS=

# Bootstrap admin (used only by the seed script)
SEED_ADMIN_EMAIL=
SEED_ADMIN_PASSWORD=
```

---

## 11. Seed data (for dev and the demo)

`npm run db:seed` creates:
- 1 ADMIN user from the env vars.
- Room types: **Standard Room** (KES 6,500/night, 2 adults), **Deluxe Room** (KES 9,500, 2 adults + 1 child), **Premium Suite** (KES 15,000, 3 adults + 1 child), **Executive Suite** (KES 22,000, 4 adults). Each has 2–5 physical rooms.
- Venues: **Garden Pavilion** (300 standing / 200 seated), **Conference Hall** (120/80), **Lounge Private Area** (60/40), with session prices.
- Add-ons: Catering buffet (PER_GUEST KES 1,500), PA system (FLAT KES 5,000), Projector & screen (FLAT KES 3,000), Basic décor (FLAT KES 15,000).
- A sample menu (5 categories, ~25 items) and default Settings.

**All prices and content are placeholders** that the owner will replace in admin.

---

## 12. Project structure (suggested)

```
/                     Next.js app root
  src/app/(public)/   public routes
  src/app/admin/      admin routes
  src/app/api/        route handlers (pesapal/ipn, health, status polling)
  src/lib/pesapal/    Pesapal client (only place that calls Pesapal)
  src/lib/booking/    availability, pricing, assignment, applyPaymentStatus
  src/lib/email/      mailer + templates + outbox
  src/worker.ts       scheduled jobs (expiry, pending re-check, email retry)
  prisma/             schema, migrations (incl. raw SQL exclusion constraints), seed
  content/            policy markdown
  tests/unit, tests/integration, tests/e2e, tests/mocks/pesapal-mock
  deploy/             nginx.conf, docker-compose.prod.yml, backup script
```

Business logic (pricing, availability, status transitions) must be **pure, testable functions** in `src/lib/booking/`, not inline in route handlers or components.

---

## 13. Testing requirements

Codex must deliver passing tests and run them in CI (`npm test`, `npm run test:e2e`). Required coverage:

**Unit**
- Price calculation: nights, deposit rounding, add-on PER_GUEST/FLAT, cents handling.
- Date validation: Nairobi "today", min/max rules, overlapping logic, the check-out day being reusable as a check-in day.
- Pesapal status-code mapping and amount/currency verification.
- Reference generator format and uniqueness retry.

**Integration** (real Postgres via Docker/testcontainers + Pesapal mock)
- Room booking happy path: create → submit order → IPN COMPLETED → booking CONFIRMED, amountPaid set, exactly 1 confirmation email in the outbox.
- **IPN delivered 3× → still exactly one confirmation and one email.**
- Callback arrives before IPN, and IPN arrives before callback. Both orders give the same final state.
- **Concurrency:** 10 parallel requests for the last free room → exactly 1 succeeds, 9 get "just taken".
- Event session overlap: FULL_DAY blocks MORNING and vice versa; adjacent sessions don't conflict.
- Expiry job: an unpaid hold expires and releases inventory. A paid-but-missed-IPN booking is confirmed by the job instead.
- Late payment after expiry: inventory free → CONFIRMED; inventory taken → NEEDS_ATTENTION + admin email.
- Amount mismatch in the status response → NEEDS_ATTENTION.
- Pesapal SubmitOrder error → Payment FAILED, booking still held, retry creates attempt `-2`.
- Admin auth: STAFF cannot refund or open settings/users; unauthenticated users are redirected from all `/admin` routes and get 401 from admin APIs.

**E2E (Playwright, mobile and desktop viewports)**
- Room booking from home search through mock Pesapal page to the confirmation page.
- Event booking with add-ons through deposit paid, then admin generates the balance link and the balance is paid.
- Table reservation submission and admin confirmation.
- Manage-booking lookup (correct and wrong email).
- Admin: create a room type, block dates, and check that availability reflects the block.

**Pesapal mock server:** implements RequestToken, RegisterIPN, GetIpnList, SubmitOrderRequest (returns a redirect to a mock payment page with "Pay" / "Fail" / "Cancel" buttons), GetTransactionStatus and RefundRequest. It fires the IPN on "Pay" or "Fail". It is selected with `PESAPAL_ENV=mock`, and the mock must refuse to run when `NODE_ENV=production`.

Codex must also do **at least one manual run against the real Pesapal sandbox** (when the owner provides sandbox keys) and record the result in `HANDOFF.md`.

---

## 14. Deliverables from Codex

1. Working source code meeting this spec.
2. `README.md`: local setup (Docker Compose dev), scripts, env vars, running tests.
3. `DEPLOY.md`: step-by-step for an Ubuntu 22.04/24.04 server covering Docker install, clone, `.env`, `docker compose -f deploy/docker-compose.prod.yml up -d`, migrations, seed, Nginx config with Let's Encrypt (certbot), IPN registration, switching sandbox → live, a **nightly `pg_dump` backup** cron with 14-day retention, an uploads-volume backup, and how to update/redeploy.
4. `HANDOFF.md`: what was built, any deviations from the spec and why, known limitations, the sandbox test result, and a checklist of placeholders the owner must replace.
5. Green test suites, plus `npm run lint` and `npm run typecheck` with zero errors.

---

## 15. Milestones (build in this order; each must be demoable)

| # | Milestone | Done when |
|---|---|---|
| M1 | Foundation: repo, Docker dev env, Prisma schema + migrations (incl. exclusion constraints), seed, layout/header/footer, design tokens | `docker compose up` serves the home page with seeded data |
| M2 | Public content pages: home, rooms, room detail, restaurant (menu), lounge, events, venue detail, gallery, contact, policies | All pages are responsive and pass the Lighthouse targets |
| M3 | Room booking + Pesapal (mock + sandbox), callback, IPN, manage-booking, emails, expiry worker | Room integration tests (§13) pass |
| M4 | Event booking + deposit + balance link + quote requests; table reservations | Event + reservation tests pass |
| M5 | Admin panel (all §4.2 pages), roles, refunds, CSV export, audit log | Admin E2E passes |
| M6 | Hardening: security headers, rate limits, SEO, health check, logging, backups, DEPLOY.md, HANDOFF.md | Full suite green; deploy dry-run works on a fresh VM |

---

## 16. Verification (Claude's acceptance review)

After Codex finishes, Claude will check at least the following. Build to pass them:

- [ ] Fresh clone → `cp .env.example .env` → `docker compose up` → the site works with seeded data, with no manual steps beyond the README.
- [ ] `npm run lint`, `typecheck`, `test` and `test:e2e` all pass.
- [ ] Code review: Pesapal calls exist only in `src/lib/pesapal/`; prices are computed only on the server; `applyPaymentStatus` is the only place that changes payment state; there are no secrets in client bundles (`grep` the `.next/static` output).
- [ ] DB inspection: the exclusion constraints exist (`\d room_stay`), and the concurrency test really runs in parallel.
- [ ] Manual flows against the mock: room booking pay / fail / cancel / abandon (wait for expiry), and duplicate IPN replay with `curl`.
- [ ] Tampering: changing the amount or room in the request payload, replaying the callback with a fake `OrderTrackingId`, or hitting the IPN for an unknown order does not change state, and responses are safe.
- [ ] Admin role enforcement, session expiry, login rate limit.
- [ ] Lighthouse mobile scores on the key pages; keyboard-only booking walkthrough.
- [ ] Sandbox run with real Pesapal sandbox credentials.
- [ ] `DEPLOY.md` followed on the target server: TLS works, the IPN URL is reachable publicly, backups run.

---

## 17. Open questions for the owner (do not block the build — use placeholders)

1. Logo, brand colours and fonts, if any already exist.
2. Real room types, number of rooms each, prices, photos and amenities.
3. Event venues, capacities, session prices, add-ons, and the deposit % (default 50%).
4. Are prices **VAT-inclusive**? Is the catering levy shown separately? (Default: all prices shown are inclusive.)
5. Cancellation & refund policy wording (e.g. free cancellation until 48 h before check-in?).
6. Domain name and server details (OS, RAM, is Docker allowed, other sites on the same server?).
7. Pesapal merchant account: sandbox keys now, live keys before launch.
8. SMTP provider (e.g. Zoho, Google Workspace, Brevo) and the sending address.
9. Restaurant/lounge opening hours, and the menu with prices.
10. Phone, WhatsApp, email, physical address, Google Maps link, social media handles.
11. Is Swahili needed in addition to English? (Default: English only in v1.)


## 18. Owner amendment — online food delivery and card payments (2026-11-05)

- Customers order food online for their chosen address within Ruai, Utawala, Nairobi, and Ruiru. The owner confirmed **USD 2 delivery per order** across all four areas. No extra minimum-order restriction has been requested.
- A database-driven menu, quantity basket, guest name/email/phone, delivery area/address, optional landmark/notes, review, hosted card checkout, private order tracking, and printable paid receipt are in scope.
- **Paystack** is the first card provider. Initialize and verify transactions on the server; use `channels: ["card"]`, explicit `currency: "USD"`, and integer USD cents. All Paystack HTTP calls live in `src/lib/paystack/`. No card fields are hosted by this app.
- **KCB Cybersource Pay by Link** is a future adapter after merchant approval and account-specific link/notification details. Do not show it as an active method or infer that opening a payment link proves payment.
- Existing room/venue/menu KES price fields retain their meaning. Food checkout uses explicit `MenuItem.priceUsd` values, or an owner-approved KES-per-USD rate recorded in `Setting.delivery`. The owner has not yet provided USD food prices or an approved rate. Never relabel KES numbers as dollars. USD payment/booking constraints are added without weakening room or event exclusion constraints.
- Local demo checkout may use an explicitly enabled illustrative rate for sample food prices. It must be visibly labelled, use mock payments only, refuse production, and never persist the demo rate as an approved live rate. The USD 2 delivery fee is confirmed; food prices remain placeholders until approved.
- References: `MPF-` plus six characters using the existing unambiguous alphabet. Food orders use the shared Booking and Payment records with provider identity plus a FoodDelivery detail holding an immutable item/price/address snapshot.
- All payment state changes go through `applyPaymentStatus`; all order state changes go through the booking service. Signed Paystack webhooks and browser callbacks verify the transaction on the server. Check amount, currency, reference, and card channel; confirm each paid order and queue its emails exactly once. Late payment on expired food checkout requires manual review.
- Support Paystack’s timestamped `Paystack-Signature` with its webhook signing secret and 300-second tolerance, and legacy `x-paystack-signature` where no newer signing secret has been configured. Verify raw bytes. Keep provider secrets server-only.
- The worker reconciles pending food payments, expires unpaid checkout after verification, and retries transactional email up to three attempts. Guest and staff notifications contain the order and delivery details.
- Live food checkout requires an explicit launch flag, approved USD food pricing, active USD card processing, Paystack live credentials, SMTP, staff notification recipients, and the production session/HTTPS configuration. Real provider tests and KCB approval remain external prerequisites.
- Delivery tests must cover server pricing and USD 2 fee, area/address validation, forged webhooks, duplicate notifications and callback ordering, amount/currency mismatch, retries, late payments, and private guest order access.
