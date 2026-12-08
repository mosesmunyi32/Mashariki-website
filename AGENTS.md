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
