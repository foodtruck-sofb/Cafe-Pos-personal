# Completion Report — 2026-10-19

Honest status of the Food Truck Business Management app. "Verified" means covered by an automated test that ran and passed, or exercised in the browser this session.

## Verification run (this session)

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `eslint src tests` | Pass (0 problems) |
| Vitest — unit + integration on real Postgres engine (PGlite) | **98 / 98 pass**, 20 files |
| `next build` (production) | Pass, 71 pages/route handlers |
| Route smoke test (51 admin/ops routes, signed in) | All HTTP 200, no error boundaries |
| Browser flow: POS sale → payment (UPI) → kitchen display (start → ready → picked up) → P&L report | Pass; ₹240 incl. 5% GST → net ₹228.57, tax ₹11.43, "no recipe cost" flagged |
| Playwright e2e suite | **Not run** — browsers not installed; flows above were checked manually |

## Implemented and verified by tests

- **Orders core**: server-side pricing, immutable price/tax/cost snapshots, idempotent intake (incl. concurrent duplicates), order-status state machine, payment status separate from fulfilment, stock deducted exactly once, reversal on early cancel only, refunds never restock.
- **Payments**: staff-recorded vs provider-verified distinction; refund limits and approval threshold; cash drawer with derived expected cash and variance.
- **Razorpay webhook** (fixed this session): HMAC verified; forged events can't block real ones; idempotent on event and payment id; confirms awaiting-payment orders; failures marked and alerted (previously: random event ids, invalid status transition that silently lost payments).
- **Multi-channel pricing**: precedence engine (override > rule > base), scheduled/time/day rules, conflict detection, draft → approval → publish, base edits never overwrite channel prices, historical orders unchanged, marketplace prices marked "manual action required" (never "published" without an API).
- **Kiosk / QR**: device pairing with one-time codes, revocation, item limits, public menus without pricing internals, public order tracking by random token.
- **Metrics** (new, single source of truth `src/server/services/metrics.ts`): recognised-order rule, net sales ex tax after refunds, COGS, fees, contribution, opex classification (inventory purchases / platform fees excluded), labor source, waste, cash collected. Dashboard, overview report, channel figures and P&L now reconcile (previously drafts/unpaid kiosk orders counted as sales, waste always ₹0, UTC hour buckets).
- **Report library** (new): 29 reports (daily/monthly/weekday/hourly sales, products, categories, channels, marketplaces, kiosks, QR, promotions, price changes, consumption, wastage, stock movements, valuation, supplier purchases, expenses, P&L, cash closing, payment reconciliation, settlements, locations, events, labor, refunds & cancellations, tax summary, exceptions) with filters and audited CSV export.
- **Purchasing** (fixed/extended): PO state machine, approval needs `purchasing.approve`, receipts validate supplier/PO/lines, weighted-average cost, expiry lots, supplier price history, purchase returns (new).
- **Finance**: recurring expenses (new; month-end safe, catch-up, idempotent, created as "submitted"), reimbursement marking, correct paid/unpaid display.
- **Security** (fixed this session): users can't grant roles/permissions they don't hold, can't edit the owner or their own roles; password policy on admin-set passwords; suspension/password change revokes sessions; CSV formula-injection neutralised in all exports.
- **Account page** (new): profile, password change (signs out other devices), TOTP MFA enrol/disable, session list/revoke. Owner-issued reset links for installs without email.
- **Customer privacy** (new): unsubscribe; anonymise (removes personal data incl. order snapshots, keeps amounts).
- **Jobs**: low stock, recurring expenses, expiry alerts, upcoming events, backup reminders; unknown job types now fail instead of reporting success.

## Implemented, exercised only by page loads (no dedicated tests)

Staff schedules & attendance UI, locations/events/catering bookings, food-safety checklists, promotions UI, notifications centre, devices/printers admin, settings, audit viewer, import/export, backup page, system health, help centre, settlements import UI. Services behind several of these have tests from the earlier commits (`admin-features`, `operational-functionality`, `data-management-purge`).

## Awaiting external access — not live

| Item | Status | Needed |
|---|---|---|
| Zomato orders/menu/price sync | Adapter boundary, encrypted credentials, webhook intake (shared secret), manual order entry, settlement CSV import | Zomato POS-integration approval + sandbox spec |
| Swiggy | Same as Zomato | Swiggy partner/POS access (portal is login-gated) |
| Razorpay online checkout | Webhook processing verified with signed test payloads; customer checkout UI on kiosk/QR **not built** | Razorpay keys; test in `rzp_test_` mode |
| Email (reset links) | Resend integration coded, not sent live | `RESEND_API_KEY`, `EMAIL_FROM` |
| Direct printer / cash drawer control | Browser print (58/80 mm) works; ESC/POS needs a local print bridge | Bridge app on POS device |

## Known limitations

- Expiry is tracked per received batch, not depleted batch-by-batch (FIFO).
- Offline POS: cash/UPI orders queue in localStorage and sync with idempotency; marketplace orders, coupons and online payments need a connection.
- Labor cost uses configured rates without statutory components — not payroll.
- Tax: configurable rates; the GST 5% preset is unverified for your registration. Not a tax return.
- JSON backups are not auto-restorable; use provider snapshots or `pg_dump` (see `docs/DEPLOYMENT.md`).
- Single business per deployment today; schema carries `business_id` for later multi-truck/business use.
- Profit figures are management estimates (recipe-cost and commission snapshots), not audited accounts.

## Environment variables

See `.env.example`. Production minimum: `DATABASE_URL`, `APP_ENCRYPTION_KEY`, `SETUP_TOKEN`, `APP_URL`, `CRON_SECRET`. Optional: `RESEND_API_KEY`, `EMAIL_FROM`, `S3_*`, `UPLOAD_DIR`, `SWIGGY_WEBHOOK_SECRET`, `ZOMATO_WEBHOOK_SECRET`.

## Database

Single Drizzle migration set in `drizzle/`; apply with `npm run db:migrate` (auto-applied for local PGlite). No schema changes were needed this session.

## Recommended next steps

1. Install Playwright browsers (`npx playwright install chromium`) and turn the manual flow above into `tests/e2e`.
2. Build Razorpay checkout on kiosk/QR and test in Razorpay test mode.
3. Apply for Zomato POS integration (or onboard via an aggregator) and implement the adapter against the sandbox.
4. Enter recipes and ingredient costs for every item — COGS, food cost and margins are only as good as this data.
5. Confirm tax configuration with your accountant; run the recovery drill in `docs/DEPLOYMENT.md`.
