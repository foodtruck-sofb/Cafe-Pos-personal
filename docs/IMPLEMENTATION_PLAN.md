# Implementation Plan

## 1. Audit result (2026-10-15)

| Item | Finding |
|---|---|
| Existing code | None. `cafe-pos01/` was an empty folder (no git, no package.json). Greenfield build. |
| Existing assets | `../menu/Food_Truck_Final_Menu.pdf` — the real internal menu: 10 categories, 42 items, ingredients, serving sizes, preliminary protein/kcal. **No prices.** Used as the menu seed (prices left for the owner; demo prices are clearly flagged). |
| Design conventions | None in code. Menu PDF uses deep green `#1d4a3a`; adopted as brand primary. |
| Tooling | Node 24, npm 11. No Docker, no local Postgres. |
| External approvals needed | Swiggy / Zomato partner API access, Razorpay keys, email provider (Resend) key, hosting/DB provider. |

Nothing to preserve or refactor — everything below is new.

## 2. Stack decisions

| Concern | Choice | Why |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript strict | Proposed default; current stable. `cacheComponents` disabled: this is an operational app where every screen is request-time data. |
| Styling | Tailwind CSS v4 + small in-repo component set | No heavy UI kit; fast POS. |
| Database | PostgreSQL via Drizzle ORM | Typed schema + SQL migrations. |
| Local DB | PGlite (embedded Postgres in WASM) when `DATABASE_URL` is unset | Real Postgres semantics with zero install. Tests use in-memory PGlite. Production must set `DATABASE_URL` (Supabase/Neon/RDS). |
| Auth | In-repo session auth: scrypt password hashes, random session tokens stored as SHA-256 hashes, httpOnly cookies, TOTP MFA, DB-backed rate limit | Lucia-style pattern; no external dependency; works with any Postgres. |
| Validation | Zod 4 schemas shared by forms and server | |
| Charts | Recharts | Maintained, MIT. |
| Tests | Vitest (unit + integration on PGlite), Playwright (e2e) | |
| Jobs | DB-backed job table + `/api/jobs/run` (cron-triggered, secret-protected) | No extra infra for one truck. |

## 3. Core invariants

1. Money is integer paise everywhere. Rates are basis points. Rounding is half-up at line level, documented in `src/lib/money.ts`.
2. Orders snapshot prices, taxes, recipe cost and commission at creation; later menu/recipe/price edits never change them.
3. Inventory changes only through `stock_movements` (ledger); `stock_levels` is a projection updated in the same transaction. Every movement has a unique idempotency key → duplicate events cannot double-deduct.
4. Payment status is separate from order/kitchen status; an order is paid only when server-recorded payments cover the total.
5. Every mutation checks permissions server-side and writes an audit log row.
6. External integrations never report success they did not receive.

## 4. Phases

1. **Foundation** — schema + migrations, db client, auth/sessions/RBAC, audit log, owner setup, business settings, app shell + navigation.
2. **Core operations** — catalog (categories, products, variants, modifiers, combos), recipes + costing, ingredients + stock ledger, order service, payments/refunds, POS, KDS, receipts, cash sessions/daily close.
3. **Customer ordering** — device pairing, kiosk mode, QR codes + public ordering, order tracking.
4. **Advanced pricing** — channel overrides, rule engine, simulator, price change batches/publishing, history, promotions/coupons.
5. **Procurement & finance** — suppliers, POs, goods receipt, invoices, supplier payments, expenses, settlements + reconciliation.
6. **Integrations** — provider adapter interface, hub UI, mappings, webhook intake with idempotency, Razorpay adapter, Swiggy/Zomato boundary.
7. **People & operations** — staff, shifts, attendance, customers/loyalty, locations/events/catering, food-safety checklists, notifications, devices/printers.
8. **Analytics & hardening** — report center, dashboard, import/export, backup, health, help; tests, build, docs.

See `docs/COMPLETION_REPORT.md` for what was actually delivered and verified.
