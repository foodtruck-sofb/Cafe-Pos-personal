# Deployment, Backup & Recovery

## Hosting

Any Node 20+ host works (Vercel, Render, Railway, a VPS). Steps:

1. Provision PostgreSQL 15+ (Supabase, Neon, RDS). Set `DATABASE_URL`.
2. Set secrets: `APP_ENCRYPTION_KEY` (64 hex chars — **back this up separately**; losing it makes stored provider credentials and MFA secrets unreadable), `SETUP_TOKEN`, `CRON_SECRET`, `APP_URL`.
3. Build & migrate on every deploy:
   ```bash
   npm ci && npm run db:migrate && npm run build
   ```
4. Start: `npm start`.
5. Open `APP_URL/setup`, enter `SETUP_TOKEN`, create the owner.
6. Schedule the job runner every 15 minutes:
   `curl -X POST -H "Authorization: Bearer $CRON_SECRET" $APP_URL/api/jobs/run`
7. Uploads: serverless disks are ephemeral — configure `S3_*` (R2/S3) or mount a persistent `UPLOAD_DIR`.

The embedded PGlite database refuses to start in production unless `ALLOW_EMBEDDED_DB=true` (single-device trial only; no concurrent instances).

## Backups

| Method | Covers | Restores automatically? |
|---|---|---|
| Provider snapshots / PITR (Supabase, Neon, RDS) | Whole database | **Yes** — recommended primary backup |
| `pg_dump "$DATABASE_URL" -Fc -f backup.dump` | Whole database | Yes, with `pg_restore --clean -d "$DATABASE_URL" backup.dump` |
| `npm run db:backup` (PGlite) | Copies `.data/pglite` to `backups/pglite-<time>` + JSON snapshot | Yes for the directory copy (`npm run db:restore backups/pglite-…`, server stopped) |
| `npm run db:backup` / Backup page JSON export | Readable JSON of business data | **No** — for audit, accountants, migration |

Also back up: `APP_ENCRYPTION_KEY`, uploaded files (`UPLOAD_DIR` or bucket).

## Recovery drill (do this once before going live)

1. `pg_dump` production → restore into a scratch database.
2. Point a local copy at it (`DATABASE_URL=… npm run dev`), sign in, check yesterday's orders, stock and cash sessions.
3. Record the date in Backup & Recovery.
