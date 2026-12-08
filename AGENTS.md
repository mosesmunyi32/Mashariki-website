# Instructions for coding agents (Codex)

You are building the Mashariki Pavilion website and booking platform.

**`SPEC.md` is the source of truth. Read all of it before writing code.**

## Rules

- Use the stack fixed in SPEC §2. Do not swap frameworks or add services (Redis, queues, CMS) that the spec does not list.
- Build milestone by milestone (SPEC §15). Each milestone must leave the app running and its tests green.
- Money is integer minor units: KES for existing inventory prices and USD cents for food checkout (SPEC §18). Prices are computed only on the server.
- All Pesapal HTTP calls live in `src/lib/pesapal/`. All payment/booking state changes go through `applyPaymentStatus` and the booking service in `src/lib/booking/`.
- Double-booking protection is enforced by Postgres exclusion constraints (SPEC §6.3). Do not remove or weaken them.
- Never trust Pesapal callback/IPN query strings. Always confirm with GetTransactionStatus.
- Check Pesapal endpoint shapes against the official v3 docs. Record any difference from the spec in `HANDOFF.md`.
- If the spec is ambiguous, choose the simplest option and record it in `HANDOFF.md`. Do not invent extra features.
- Never commit secrets. Keep `.env.example` up to date.

## Commands (keep these working)

```
npm run dev            # local dev
npm run lint
npm run typecheck
npm test               # unit + integration (needs Docker for Postgres)
npm run test:e2e       # Playwright, uses PESAPAL_ENV=mock
npm run db:migrate
npm run db:seed
npm run pesapal:register-ipn
```

## Definition of done

All items in SPEC §14 are delivered, and every check in SPEC §16 would pass.

## Owner update — 2026-11-05

Food ordering/delivery is authorized and governed by SPEC §18. Paystack is the primary card provider; KCB Cybersource links are a future adapter after onboarding. Keep all Paystack HTTP calls in `src/lib/paystack/`. Delivery is USD 2 per order within Ruai, Utawala, Nairobi, and Ruiru. Keep KES source prices intact; use approved USD prices or a recorded rate for real charges. Mock/demo prices must never enable live charges. Preserve shared transactional `applyPaymentStatus` and provider identity on payments.

## Owner update — 2026-12-08

Supersedes the KES rule above: **all prices and charges are USD** (integer cents). Existing KES prices were converted at the owner-approved 133 KES = 1 USD (migration `202612080001_usd_pricing`); staff now set USD prices in `/admin`. Pesapal is the default provider for rooms and food (Paystack switchable for food via `PAYMENT_PROVIDER`). Keep all Pesapal HTTP calls in `src/lib/pesapal/`, all booking state changes (including staff actions) in `src/lib/booking/`, and guard every admin page and server action with `requireAdmin()` (ADMIN-only operations re-checked in services). Live USD charging requires `PESAPAL_USD_ENABLED=true`. Non-3DS ("2D") card acceptance is a Pesapal merchant-account setting, not an app setting.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
