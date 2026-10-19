# Food Truck Manager

One system for running the truck: staff POS, self-service kiosk, QR ordering, kitchen display, menu & multi-channel pricing, recipes & food cost, ingredient inventory, purchasing, expenses, cash closing, settlements, staff, customers, food safety, reports and admin.

Stack: Next.js 16 (App Router) · TypeScript · Tailwind v4 · Drizzle ORM · PostgreSQL (embedded PGlite for local dev) · Zod · Vitest.

## Quick start (local)

```bash
npm install
npm run dev
```

Open http://localhost:3000 — the first visit shows **Set up your food truck** (creates the owner; works once). No database install needed: with no `DATABASE_URL`, an embedded Postgres (PGlite) is stored in `.data/pglite` and migrated automatically.

Optional demo data (clearly flagged, excluded from reports by default, purgeable under Import & Export):

```bash
npm run db:demo
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` · `npm run lint` · `npm test` | Checks (Vitest runs on in-memory Postgres) |
| `npm run verify` | All of the above + build |
| `npm run db:generate` | New migration from schema changes (`src/server/db/schema/*`) |
| `npm run db:migrate` | Apply migrations (required step for real Postgres) |
| `npm run db:backup` / `npm run db:restore` | Backup / restore (see `docs/DEPLOYMENT.md`) |

## Production checklist

1. Postgres (Supabase / Neon / RDS): set `DATABASE_URL`, run `npm run db:migrate` on each deploy.
2. Set `APP_ENCRYPTION_KEY` (32 bytes), `SETUP_TOKEN`, `APP_URL`, `CRON_SECRET`.
3. Schedule `POST /api/jobs/run` with `Authorization: Bearer $CRON_SECRET` (e.g. every 15 min): low stock, expiry, recurring expenses, upcoming events, backup reminders.
4. Uploads: persistent `UPLOAD_DIR` volume, or S3/R2 (`S3_*`) on serverless hosts.
5. Email (password reset): `RESEND_API_KEY` + `EMAIL_FROM`. Without it, the owner issues reset links from Users & Roles.
6. Verify tax rates with your accountant (Business Settings). The GST preset is only a starting point.

See `.env.example` for every variable.

## Documentation

- `docs/COMPLETION_REPORT.md` — what's built, verified, and still pending
- `docs/IMPLEMENTATION_PLAN.md` — architecture decisions and invariants
- `docs/INTEGRATIONS.md` — Swiggy / Zomato / Razorpay status and onboarding
- Metric definitions: `src/server/services/metrics.ts` (header comment)
- Pricing precedence: `src/lib/pricing/engine.ts` (header comment)
