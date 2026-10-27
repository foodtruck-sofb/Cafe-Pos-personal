# Kiosk redesign + Kiosk Studio — completion report (2026-10-21)

Plan and audit: `docs/KIOSK_STUDIO_PLAN.md`. Nothing has been committed or deployed.

## Results

| Check | Result |
|---|---|
| `tsc --noEmit` | Pass |
| `eslint src tests` | Pass (0 problems) |
| Vitest (unit + integration, in-memory Postgres) | **103 / 103 pass**, 21 files (5 new Kiosk Studio tests) |
| `next build` | Pass, exit 0, no warnings |
| Browser, local test DB (signed in as seed owner; paired kiosk device) | See below |

### Verified in the browser

- **Studio overview:** live/draft status, campaign counts, media size, configuration check, kiosk sync list, maintenance switch and a live draft preview.
- **Media upload (1600×900, 1280×720):**
  - Accepted, with thumbnails.
  - Rejected: an image under 320 px, and SVG.
  - Unpublished files return 404 when not signed in.
  - Uploads with no Origin header, or a foreign Origin, get 403.
- **Screens editor:** headline and background change, save the draft, and the preview iframe shows the draft.
- **Campaign:** a welcome campaign was created with an image and a linked category, published, and shown on the kiosk. Tapping it opens the linked category.
- **Publish:** v1 then v2, with history showing the note, publisher and time.
- **Kiosk journey (preview mode):**
  - welcome → menu → product sheet → cart, with the server quote (tax included ₹10.48).
  - An invalid promo code shows its error and the totals are unchanged.
  - Details → payment, where ordering is disabled because it's a preview.
- **Real kiosk device (paired on the local test DB):**
  - Order T007 / T008 went through the existing `createOrder` path.
  - Confirmation showed "Pay at counter". After staff recorded cash on the POS, it changed to **Paid ₹220.00** from the server status.
  - It reset to welcome after 30 s idle.
- **Live update:** v2 published while the kiosk was idle. The kiosk showed the new headline at its next poll, with no reload or deploy.
- **Maintenance:** turned on in Studio, and the kiosk showed the maintenance screen with the custom message within one poll.
- **Framing headers:** `/kiosk` allows same-origin framing (`SAMEORIGIN`, `frame-ancestors 'self'`); every other route is `DENY` / `'none'`.
- **Layout:** fits 1280×800 landscape with no page scroll on welcome or confirmation. Order Details was also checked at 800×1280 portrait.

**Not exercised in the browser:** UI rollback (covered by integration tests), the UPI QR flow (no direct UPI configured in the test DB) and the dine-in order type (default config has takeaway only).

## Database

- `drizzle/0001_kiosk_studio.sql` is additive only. It creates `kiosk_media`, `kiosk_campaigns`, `kiosk_drafts`, `kiosk_versions` and `kiosk_state`, plus foreign keys, indexes and check constraints.
- No existing table is altered.
- It applies automatically on PGlite. On Postgres, run `npm run db:migrate`.

## New routes

`/kiosk-studio` with: `screens`, `media`, `campaigns`, `playlist`, `display`, `theme` and `publish`. Plus:

- `GET /api/kiosk/config`: runtime for a kiosk, or a draft for editors.
- `POST /api/kiosk/media`: multipart upload.

`/kiosk` now renders the new kiosk app, and `?preview=draft&screen=…&lang=…` works for editors.

## New permissions

- `kiosk.content`: edit drafts, media and campaigns.
- `kiosk.publish`: publish, roll back, pause campaigns and maintenance mode.

The Owner role has both automatically. Other roles must be granted them under Users & Permissions.

## Changed files

**New**
- `src/server/db/schema/kiosk.ts`, `drizzle/0001_kiosk_studio.sql`, `drizzle/meta/0001_snapshot.json`
- `src/lib/kiosk-config.ts`: Zod config, defaults, presets, translations, `applyOrder`
- `src/server/services/kiosk/{config,campaigns,media}.ts`, `src/server/kiosk-context.ts`
- `src/app/api/kiosk/{config,media}/route.ts`
- `src/app/(admin)/kiosk-studio/**`: 8 pages plus shared Studio components
- `src/components/kiosk/app/{kiosk-app,attract-screens,checkout-screens,kiosk-shared,use-kiosk-runtime}.tsx/ts`
- `tests/integration/kiosk-studio.test.ts`, `docs/KIOSK_STUDIO_PLAN.md`, this report

**Modified**
- `src/app/kiosk/page.tsx`: renders `KioskApp`. `kiosk-client.tsx` was removed (unused). QR ordering still uses `CustomerOrderApp`, unchanged.
- `src/app/kiosk/actions.ts`: server quote (same `quoteOrder` and coupon engine as orders) and order status actions.
- `src/server/services/public-ordering.ts`:
  - Kiosk orders are refused while maintenance is on.
  - The service mode is validated against the published config. Takeaway is still stored as `pickup`.
  - Promo codes are refused when disabled in the kiosk settings.
- `src/server/uploads.ts`: adds the private `kiosk` kind (png/jpg/webp/mp4/webm) and `storeBytes`. It also fixes a build tracing warning.
- `src/app/uploads/[...path]/route.ts`: kiosk files are served only to editors until published content uses them.
- `src/components/kiosk/kiosk-menu.tsx`: Studio copy, category image/badge/description, menu banner, mascot toggle, rail label.
- `src/components/kiosk/kiosk-motion.css`: screen and slide transitions, Ken Burns, CTA pulse, motion presets, reduced motion.
- `src/components/ui/client.tsx`: **bug fix**. A dialog no longer closes when a nested dialog inside it closes (e.g. choosing an image inside the campaign form).
- `src/server/auth/permissions.ts`, `src/lib/nav.ts` ("Kiosk Studio" entry), `src/server/db/schema/index.ts`.
- `next.config.ts`: frame headers are scoped per route.
- `package.json`: `page-mascot` (from the earlier work) and `sharp` 0.35.5. `sharp` was already installed through Next; it is now pinned.
- `.claude/launch.json`: a `dev-kiosk-test` entry (dev server on a disposable test DB).

## Limitations (not faked)

- **Online card / Razorpay checkout on the kiosk:** not available. No keys and no checkout UI. The kiosk offers only pay at counter and, when configured, direct UPI QR, which staff confirm. "Paid" always comes from the server.
- **Kiosk receipt printing:** not available. It needs a kiosk printer bridge; customers get a tracking QR instead.
- **Media:** SVG is refused (script risk). No video transcoding, only a 25 MB limit. Each image gets one 480 px thumbnail, with no full set of responsive variants.
- **S3 storage driver:** sends unsigned PUTs (this predates this work). Use local `UPLOAD_DIR` or a bucket policy that allows it until signing is added.
- **Multi-language:** applies to Studio screen text only. Menu item names come from the menu.
- **Scope:** configuration is business-wide. Per-kiosk overrides are the existing device fields (pickup text, payment methods, max items).
- **Local dev database fragility:** the embedded PGlite data directory gets corrupted when the dev server is killed abruptly on Windows. `.data/pglite` is in this state now, and so was a disposable test DB during this work. This predates this work and the data was not touched; the user decides recovery. Using real Postgres for development (`DATABASE_URL`) avoids it.
