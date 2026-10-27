# UI Polish Report — Green Fork Food Truck Manager

Date: 2026-10-26 · Branch: `feat/ui-ux-redesign` (uncommitted) · Scope: UI consistency only. No pricing, tax, order, inventory, payment, API or schema changes, and no new dependencies.

Visual identity is unchanged. The admin "vault" charcoal + lime theme, the dark sidebar, rounded cards, lucide icons and the navigation structure are all as before. Admin stays compact, POS/KDS stay dense, and the kiosk keeps its large touch targets.

## 1. Audit findings (prioritised)

| # | Severity | Finding | Root cause | Fix |
|---|----------|---------|-----------|-----|
| 1 | High | 16 admin routes scrolled horizontally at 320 px (+10 to +266 px): `/audit`, `/backup`, `/dashboard`, `/data`, `/finance/cash`, `/help`, `/integrations`, `/inventory/counts`, `/inventory/locations`, `/kiosk-studio/campaigns`, `/kiosk-studio/publish`, `/locations`, `/pricing/simulator`, `/settings`, `/staff`, `/users`. The browser widened the layout viewport to fit, so the whole page zoomed out on phones. | (a) `CardHeader` actions were `shrink-0`, so wrapped action groups could never narrow. (b) Underline tab bars in 9 managers had no overflow handling. (c) List rows in 8 managers were `flex justify-between` with no wrapping or `min-w-0`. (d) Grid items/tracks used `min-width:auto` (dashboard sections, settings grid, `FormGrid`). (e) `flex-1` inputs and selects had no `min-w-0`. | Fixed centrally in `CardHeader`/`PageHeader`/`FormGrid`/`dash-ui`, plus small class tweaks in the managers (see §2). Every route is now clean at 320/768/1024. |
| 2 | High | Global `:focus-visible` outline was unlayered CSS, so it beat every Tailwind utility. Components that used `focus-visible:outline-none` + a ring showed both. The command-palette input could not drop its outline, which caused the "double border" look. | Unlayered rule wins over `@layer utilities`. | Moved the rule into `@layer base` in `globals.css`. The default outline is kept for everything else. |
| 3 | High | Topbar at 1024 px: the global search trigger shrank to about 110 px (only the "Ctrl K" hint showed), and the header had no horizontal padding, so content touched the edges. | POS/KDS/Orders shortcut labels and the user name competed with the search trigger for space. | Header gets the same gutter as `main` (`px-3.5 sm:px-6 lg:px-8`). Shortcut pills are icon-only below `xl` (with `aria-label`/`title`), and the user name shows from `xl`. Search is now 448 px at 1024. |
| 4 | High | Command palette: input had a browser outline plus a border, rows had uneven heights, badges could be squeezed by long names, the list was capped at `55vh` but the panel itself could clip on short viewports, the active row was not scrolled into view, and there were no ARIA combobox semantics or focus return. | — | Rebuilt (see §3). |
| 5 | Medium | Control heights and radii differed between components: `Input`/`Select` h-11 rounded-2xl, `SearchBox` h-10 rounded-xl, `FilterSelect` h-10 pill, date inputs h-9 pill, buttons h-10 pill. Focus rings differed too: ring-4 lime, ring-3 brand-500/15, ring-2 brand-500/20. | Each component had its own copy of the classes. | `form.tsx` now exports `controlFocus` and `CONTROL_HEIGHT` (h-10, matching Button `md`). `Input`/`Select`/`SearchBox`/`FilterSelect`/date inputs/`ConfirmButton` textarea all use them. Toolbar controls are pills; form fields are `rounded-xl`. |
| 6 | Medium | `Button` loading state replaced the label with an invisible "Loading" text, so the width jumped. A blanket `disabled:opacity-60` stacked on each variant's disabled colours, which washed out disabled primary buttons. The press-scale animation also ran on disabled buttons. | — | The label stays in layout (hidden) with a centred spinner and an sr-only "Loading". Opacity applies to the ghost variant only. `.ft-press:active:not(:disabled)`. |
| 7 | Medium | 57 icons inside buttons carried `mr-1`/`mr-2` on top of the button's `gap`, so icon-to-label spacing was inconsistent. | — | `[&>svg]:m-0` in `buttonClass`: the size `gap` is now the only spacing. Fixed once, in the shared component. |
| 8 | Medium | `Dialog` had no accessible name (no `aria-labelledby`/`describedby`), long titles could push the close button, and the footer/body didn't pin correctly in tall content. | — | `useId` wiring, `min-w-0` title, `min-h-0` scroll body with `overscroll-contain`, `shrink-0` header/footer, and a subtle footer surface. Focus moves into the dialog and returns to the trigger on close (verified). |
| 9 | Low | `Badge` had `ft-press` (scale on click) although it isn't interactive. | — | Removed; added `shrink-0`. |
| 10 | Low | Pagination prev/next disappeared at the ends, so the page indicator jumped sideways. | — | Disabled placeholders render in place. Indicator has a fixed height. |
| 11 | Low | DataTable numeric columns were not tabular. Header height varied with sort icons. | — | Right-aligned columns get `tabular`. Headers are a fixed `h-10`, cells `py-3`. The sort icon sits before the label on right-aligned columns. |
| 12 | Low | Mobile drawer and user menu ignored Escape. User-menu trigger had no accessible name on phones. Topbar icon buttons were 36 px. | — | Escape closes both. Added `aria-label`. Topbar icon buttons are 40 px. |
| 13 | Low | Sidebar focus outline used brand-600 (dark green) on the #141414 sidebar. | — | The sidebar scopes the focus outline to lime-300. |

## 2. Changed files

Shared and system files (fixes apply everywhere):
- `src/app/globals.css`: focus rule moved into `@layer base`; the duplicate `.ft-press:active` rule merged and made `:not(:disabled)`.
- `src/components/ui/button.tsx`: loading, disabled, icon spacing, `relative` for the spinner overlay.
- `src/components/ui/form.tsx`: exported `controlFocus` and `CONTROL_HEIGHT`; Input/Select h-10 rounded-xl; Checkbox uses the global focus outline; `FormGrid` uses `grid-cols-1`; label line-height.
- `src/components/ui/badge.tsx`: non-interactive, `shrink-0`.
- `src/components/ui/client.tsx`: Dialog a11y and layout; SearchBox pill h-10, shared focus, 24 px clear button; FilterSelect shared focus, `min-w-0`/truncate; Toast dismiss 28 px; filter-chip remove buttons; ConfirmButton reason field matches `Field`. *(Other sessions also have uncommitted edits in this file; only class/ARIA lines were touched here.)*
- `src/components/ui/data-table.tsx`: header/cell rhythm, tabular numerics, stable pagination.
- `src/components/ui/layout.tsx`: `CardHeader`/`PageHeader` actions can shrink and wrap; title `break-words`; StatCard value `min-w-0`.
- `src/components/date-range.tsx`: h-10 controls, shared focus, `aria-pressed` on "All", wrapped preset group gets a rounded container.
- `src/components/shell/app-shell.tsx`: command palette rebuild, header gutter and responsive shortcuts, 40 px icon buttons, Escape handling, sidebar focus colour, `type="button"` on non-submit buttons.
- `src/components/dashboard/dash-ui.tsx`: dashboard `section` gets `min-w-0` (grid item overflow).

Module class tweaks (layout only, no logic touched):
- Underline tab bars scroll horizontally, and tabs no longer wrap: `customers/customer-manager.tsx`, `integrations/integrations-hub.tsx`, `locations/location-manager.tsx`, `promotions/promotion-manager.tsx`, `safety/safety-manager.tsx`, `staff/staff-manager.tsx`, `users/users-manager.tsx`, `data/data-manager.tsx`, `help/help-center.tsx`.
- List rows wrap with `min-w-0` text columns, and KPI tiles drop the conflicting `p-4` override (same 8 managers plus `audit/audit-viewer.tsx`).
- `backup/backup-manager.tsx` (action group wraps), `inventory/locations/page.tsx` (badges wrap), `pricing/simulator/margin-simulator.tsx` (select can shrink), `settings/settings-manager.tsx` (`grid-cols-1` tracks, `min-w-0` colour input), `data/data-manager.tsx` (`CardBody` uses the standard padding instead of `p-6`).
- `.claude/launch.json`: added `start-ui-polish` (`next start -p 3011` on `.data/pglite-ui-polish`).

Not touched: `src/components/kiosk/**`, `src/app/kitchen/**`, `src/server/**`, `src/lib/kiosk-config.ts`, `.data/pglite`. Kiosk Studio pages were only swept for overflow; none needed edits after the shared `CardHeader` fix.

## 3. Command palette (spec checklist)

- **Input:** one 48 px field box with a neutral `border-line`. Focus shows a lime-500 border plus a `ring-3 lime-300/45` box-shadow, so the layout doesn't shift. No browser outline. Icon, text, lime caret and the `Esc` key-cap are all centred on the same line. A spinner replaces the icon while searching.
- **Rows:** fixed `h-12`, `px-3`, `gap-3`. 32 px icon tiles. Result records get type icons (Order, Product, Ingredient, Customer, Staff, Supplier) instead of the generic sparkle. Labels and subtitles truncate in a `min-w-0` column. Badges are `shrink-0`, so they all end on the same right edge (measured: identical `right`). Hover and keyboard selection share one state: charcoal icon tile with lime glyph, lime-50 row with a lime-200 inset ring.
- **Grid:** header field, list rows and footer all start content 20 px from the panel edge. The footer has three evenly spaced hints (↑↓ Navigate · ↵ Open · Esc Close); it is hidden on phones, where the Esc key-cap stays tappable.
- **Behaviour:** ↑/↓ wrap around, Enter opens, Escape closes, Tab stays in the field, and a click on the backdrop closes. The active row is scrolled into view (`block: "nearest"`). The cursor is clamped when results shrink. ARIA: `role="combobox"` with `aria-controls`, `aria-activedescendant`, and a `listbox` of `option`s. Focus returns to the trigger on close (verified).
- **Short viewports:** the panel is `max-h-[calc(100dvh-1.5rem)]` on phones and `min(36rem, 88dvh-1rem)` from `sm`. The list is the only scroller. Verified at 375×480: panel spans 12 → 468 px.

## 4. Routes checked

Overflow sweep (document `scrollWidth` vs `clientWidth`, offending leaf elements listed) on every static admin route: `/account /audit /backup /customers /dashboard /data /devices /finance /finance/cash /help /integrations /inventory (+counts, expiry, locations, movements, reorder) /kiosk-studio (+campaigns, display, media, playlist, publish, screens, theme) /locations /menu (+categories, modifiers) /notifications /orders /pricing (+changes, channels, history, rules, simulator) /promotions /purchasing /recipes /reports (+library) /safety /sales /settings /staff /suppliers /system /users`.

| Width | Result |
|-------|--------|
| 320 | 16 routes overflowed before the fixes; 0 after (the last two, `/settings` and `/users`, were re-checked on the final build) |
| 375 / 430 | Covered by the 320 pass: all fixes are wrap/shrink, so nothing gets wider at larger sizes. Palette checked at 375×480. |
| 768 | 0 overflow |
| 1024 | 0 overflow; header search width 448 px |
| 1280 / 1440 | Spot-checked (dashboard, categories); no overflow |
| Kiosk 1280×800 / 800×1280 | 0 overflow; only one target under 44 px ("Larger text", 43 px) |
| POS 1280×800 / 800×1280 | 0 overflow; only one target under 36 px ("Customer" pill, 32 px high) |
| KDS 1280×800 / 800×1280 | 0 overflow; no targets under 36 px |

Dynamic routes (`/orders/[id]`, `/menu/products/[id]`, `/recipes/[variantId]`, `/pricing/changes/[id]`, `/reports/library/[id]`) were not swept individually. Their wide tables already sit in `overflow-x-auto` wrappers (checked in code).

## 5. Accessibility

- Visible keyboard focus everywhere (base-layer outline; lime in the dark sidebar). Inputs show a ring on focus.
- Dialog: named, described, focus moved in and returned to the trigger. Palette: combobox pattern, focus returned to the trigger.
- Reduced motion: existing `prefers-reduced-motion` block retained; the new palette uses `ft-scale-in`, which that block already covers.
- Contrast: muted text #6b6b66 on canvas #f4f4f1 ≈ 4.9:1. Search icon and placeholder were raised from `muted/70`.

## 6. Test results (final tree)

- `npx tsc --noEmit`: 0 errors.
- `npx eslint src tests`: 0 problems.
- `npx vitest run`: 21 files, 103/103 passed.
- `npx next build`: exit 0.

## 7. Remaining inconsistencies (not fixed: out of scope or risky)

1. **Labels not tied to inputs** in about 17 hand-rolled admin forms (e.g. `settings-manager.tsx` has 24 `<label className=…>` with no `htmlFor`). Fixing them needs per-field ids. Some of these forms render inside lists, so generated ids could collide. Recommend migrating them to `Field`/`Input`.
2. **`cn()` is a plain join, not `tailwind-merge`.** `className` overrides on shared components win only by CSS order, not by position. One example is the `p-4` vs `px-4 py-3.5` conflicts removed in §2. Adding `tailwind-merge` would be a new dependency, so it is left for a decision.
3. **Ad-hoc controls** still hand-roll their styling (`rounded-md border-slate-300` in `data-manager.tsx`, the simulator selects, `rule-builder.tsx` checkbox, POS search). They work, but don't use `controlFocus`/`CONTROL_HEIGHT`.
4. **Underline tab bars** are copy-pasted across 9 managers. A shared `UnderlineTabs` component (with `role="tablist"`) would remove the duplication and add proper tab semantics.
5. **Bounce/elastic easings** (`--ft-spring*`, kiosk mascot keyframes) were flagged by the design linter. They are part of the kiosk's existing motion identity and owned by the kiosk session, so they were left unchanged.
6. **The `.data/pglite` dev server on :3000** (another session's) fails every query (corrupted DB). Browser QA used a production build on :3011 with `.data/pglite-ui-polish`.
