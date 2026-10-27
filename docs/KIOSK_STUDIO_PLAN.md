# Kiosk redesign + Kiosk Studio — implementation plan (2026-10-19)

## Audit findings

| Area | What exists | Reuse / gap |
|---|---|---|
| Kiosk route | `/kiosk` (paired device or owner preview) → `KioskClient` → `CustomerOrderApp` (shared with QR) + `KioskMenu`, `KioskChef`, `KioskProductSheet`, `KioskWelcomeScene` | Keep the order path; rebuild kiosk-mode UI only. QR ordering untouched. |
| Order creation | `placeKioskOrder` → shared `createOrder` (server re-prices from the kiosk channel menu, idempotency key, stock, kitchen) | Reuse. Add an optional `fulfillment` (takeaway / dine-in) validated against the published config; add maintenance-mode refusal. |
| Totals | Kiosk previews totals in the browser; server re-prices | Add a device-authenticated kiosk quote action that calls the existing `quoteOrder` (same coupon engine, taxes, rounding) for the cart screen. |
| Pricing | Multi-channel engine; `loadChannelMenu(channelId)` already returns kiosk prices and availability | Reuse as is. Kiosk Studio never stores prices. |
| Modifiers | `ProductDialog` enforces group min/max | Reuse inside the customization screen. |
| Promotions | `coupons` + `evaluateCoupon` / `recordCouponRedemption` | Campaigns link to a coupon id; offer text is shown only while the coupon is active, in its window, and allowed on the kiosk channel. |
| Payments | Kiosk devices: `pay_at_counter`. Direct UPI QR (customer pays, staff confirms). Razorpay webhook verification exists, but **no Razorpay checkout UI and no keys** | Payment screen offers only methods configured on the device. "Paid" comes only from the server's order `paymentStatus` (staff-recorded or webhook-verified). No client-side success. |
| Storage | `src/server/uploads.ts`: local disk or S3 (unsigned PUT — works only with permissive buckets; flagged) | Add a `kiosk` upload kind (images + mp4/webm). Media are private until referenced by live content. |
| Image processing | `sharp` present (Next dependency) | Read dimensions, make a 480 px WebP thumbnail. |
| Auth | Session users with permission atoms; device actors for kiosks | New atoms `kiosk.content` (draft/media/campaign edit) and `kiosk.publish` (publish, rollback, maintenance). |
| Audit | `auditLogs` | Every publish, rollback, campaign state change, media delete and maintenance toggle is audited. |
| Scope | Single business per deployment; devices carry location | Config is business-wide; device fields (idle timeout, payment methods, pickup text) stay per-kiosk overrides. |

## Data model (one additive migration, no changes to existing tables)

- `kiosk_media` — metadata + storage path, type, size, dimensions, thumbnail path, name, description, tags, folder, `live_since` (null = private), archived.
- `kiosk_campaigns` — headline/subheadline/CTA, media, start/end, priority, position (welcome / attract / menu), linked product / category / coupon, status `draft | published | paused | archived` (scheduled/expired are derived from dates).
- `kiosk_drafts` — one row per business: draft config JSON (screens, theme, behavior, display, playlist), updated by/at.
- `kiosk_versions` — immutable published snapshots (`version`, config JSON, note, published by/at).
- `kiosk_state` — live version pointer, maintenance flag/message/reopen time, set by/at.

Config JSON is validated with Zod on save and publish (bounded theme tokens, no CSS/JS).

## Customer screens (kiosk mode)

1. Welcome / attract  2. Categories  3. Products  4. Customize (only when options exist)  5. Cart (server quote, coupon)  6. Order details (service mode, name, note)  7. Payment (configured methods only)  8. Confirmation (polls real status)  9. Idle attract playlist  10. Payment failed / retry (re-uses the same idempotency key → no duplicate order)  11. Maintenance.

Idle timers pause during details/payment/submission. The cart and personal details are cleared on every reset.

## Kiosk Studio (`/kiosk-studio`)

Overview · Screens · Media · Campaigns · Playlist · Theme · Menu display · Behavior · Publish & history (preview canvas, publish, discard, rollback).

## Live updates

Kiosks poll `/api/kiosk/config` (device or preview session) every 60 s, apply new versions only on welcome/attract, cache the last valid config in `localStorage`, and update `devices.last_seen_at`. Studio shows each kiosk's last sync and flags stale ones.

## Known limitations (documented, not faked)

- Online card / Razorpay checkout on the kiosk needs Razorpay keys and a checkout UI — not available. UPI QR payments are confirmed by staff.
- SVG uploads are refused (script risk). No video transcoding; size limit instead.
- Multi-language: content model supports per-language strings; only languages the admin enables are shown.
