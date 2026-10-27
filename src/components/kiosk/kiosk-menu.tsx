"use client";

import { useRef, useState, type ReactNode, type Ref } from "react";
import { ArrowLeft, ChevronRight, Minus, Plus, ShoppingBag, UtensilsCrossed } from "lucide-react";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import type { CartLine } from "@/components/pos/product-dialog";
import { cn } from "@/lib/cn";
import { FoodMascot, type MascotKind } from "./mascots";
import { KioskChef, type ChefHandle } from "./chef";
import { KioskProductSheet } from "./product-sheet";
import { styles } from "./kiosk-motion";

const FALLBACK_ART: MascotKind[] = ["bun", "fries", "drink", "cheese", "patty", "tomato", "lettuce"];

type Props = {
  menu: ChannelMenu;
  cart: CartLine[];
  removingKeys: Set<string>;
  totalPaise: number | null;
  /** Rail label for totalPaise, e.g. "Subtotal" when taxes are added at checkout. */
  totalLabel?: string;
  fmt: (paise: number) => string;
  startCategoryId: string | null;
  chefRef: Ref<ChefHandle>;
  addLine: (line: Omit<CartLine, "key">) => void;
  /** Open the full size/modifier dialog for a product. */
  customize: (product: MenuProduct) => void;
  changeQty: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  onReview: () => void;
  /** Kiosk Studio copy. */
  copy?: { headline: string; subheadline: string; soldOut: string; showDescriptions: boolean };
  /** Kiosk Studio category extras: image, badge, short description. */
  categoryMeta?: Record<string, { imageUrl?: string | null; badge?: string; description?: string }>;
  /** Menu banner (live "menu" campaigns). */
  banner?: ReactNode;
  showChef?: boolean;
};

/** Kiosk ordering: category tiles that collapse into a strip, product grid, and a live "My order" rail. Presentation only. */
export function KioskMenu(props: Props) {
  const { menu, cart, totalPaise, fmt, chefRef, onReview, showChef = true } = props;
  const copy = props.copy ?? { headline: "Hey,", subheadline: "what are you craving?", soldOut: "Sold out", showDescriptions: true };
  const [categoryId, setCategoryId] = useState<string | null>(props.startCategoryId);
  const [sheet, setSheet] = useState<MenuProduct | null>(null);
  const [pulse, setPulse] = useState(0);
  const rail = useRef<HTMLElement>(null);
  const bar = useRef<HTMLButtonElement>(null);
  const category = menu.categories.find((c) => c.id === categoryId) ?? null;
  const count = cart.reduce((a, l) => a + l.quantity, 0);
  const images = new Map(menu.categories.flatMap((c) => c.products.map((p) => [p.id, p.imageUrl] as const)));

  const flyToOrder = (from: HTMLElement | null) => {
    const target = [rail.current, bar.current].find((el) => el && el.getBoundingClientRect().width > 0);
    if (!from || !target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = from.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const ghost = from.cloneNode(true) as HTMLElement;
    Object.assign(ghost.style, { position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, margin: "0", zIndex: "80", pointerEvents: "none" });
    document.body.appendChild(ghost);
    const dx = b.left + Math.min(b.width, 120) / 2 - (a.left + a.width / 2);
    const dy = b.top + 60 - (a.top + a.height / 2);
    ghost
      .animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1, borderRadius: "2rem" },
          { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) scale(0.55) rotate(-12deg)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.12) rotate(-20deg)`, opacity: 0.2, borderRadius: "9999px" },
        ],
        { duration: 720, easing: "cubic-bezier(0.5, 0, 0.2, 1)" },
      )
      .finished.finally(() => ghost.remove());
  };

  const addFromSheet = (p: MenuProduct, quantity: number, from: HTMLElement | null) => {
    const v = p.variants.find((x) => x.available) ?? p.variants[0];
    flyToOrder(from);
    setSheet(null);
    // Let the image reach the rail before the line lands.
    window.setTimeout(() => {
      props.addLine({ productId: p.id, variantId: v.id, name: p.displayName, variantName: null, unitPricePaise: v.pricePaise, modifierOptionIds: [], modifierNames: [], quantity, rates: p.taxRates });
      setPulse((n) => n + 1);
    }, 520);
  };

  return (
    <div className="flex flex-1">
      <main className="min-w-0 flex-1 px-5 pt-6 pb-40 sm:px-8 md:pb-10">
        {category ? (
          <button
            type="button"
            onClick={() => setCategoryId(null)}
            className={cn("mb-4 inline-flex items-center gap-2 rounded-full py-2 pr-4 pl-2 text-lg font-bold text-ink transition hover:bg-white active:scale-95", styles.rise)}
          >
            <ArrowLeft className="size-6" /> Back
          </button>
        ) : (
          <div className="mb-6 flex items-end justify-between gap-4">
            <h1 className={cn("text-5xl leading-[1.05] font-black tracking-tight text-ink sm:text-6xl font-[family-name:var(--font-display)]", styles.titleIn)}>
              {copy.headline}
              {copy.subheadline ? <span className="block text-3xl font-semibold text-ink-secondary sm:text-4xl">{copy.subheadline}</span> : null}
            </h1>
            {showChef ? <KioskChef size={128} greeting="Tap a category!" className="hidden shrink-0 sm:inline-flex md:hidden" /> : null}
          </div>
        )}

        {!category && props.banner ? <div className="mb-6">{props.banner}</div> : null}

        {/* Category tiles: big on the home view, a compact strip once a category is open */}
        <ul className={cn("gap-3 sm:gap-4", category ? "-mx-5 flex overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 lg:grid-cols-6" : "grid grid-cols-2 sm:grid-cols-3")}>
          {menu.categories.map((c, i) => {
            const active = c.id === categoryId;
            const meta = props.categoryMeta?.[c.id];
            const img = meta?.imageUrl ?? c.products.find((p) => p.imageUrl)?.imageUrl;
            return (
              <li key={c.id} className={cn(styles.rise, category && "w-24 shrink-0 sm:w-auto")} style={{ animationDelay: `${i * 50}ms` }}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryId(c.id)}
                  className={cn(
                    "relative flex w-full flex-col items-center justify-center rounded-3xl text-center shadow-sm",
                    styles.tile,
                    active && styles.tileActive,
                    category ? "h-24 gap-1 px-2" : "h-44 gap-3 px-3 sm:h-52",
                    active ? "bg-brand-800 text-white shadow-lg shadow-brand-900/25" : "bg-white text-ink hover:-translate-y-1 hover:shadow-md",
                  )}
                >
                  <span className={cn("grid place-items-center overflow-hidden", styles.tileImg, category ? "size-10" : "size-24 sm:size-28")}>
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt="" className="size-full rounded-2xl object-cover" />
                    ) : (
                      <FoodMascot kind={FALLBACK_ART[i % FALLBACK_ART.length]} size={category ? 40 : 96} />
                    )}
                  </span>
                  <span className={cn("font-extrabold leading-tight line-clamp-2", category ? "text-xs" : "text-lg sm:text-xl")}>{c.name}</span>
                  {!category ? <span className={cn("line-clamp-1 text-xs font-semibold", active ? "text-white/70" : "text-muted")}>{meta?.description || `${c.products.length} items`}</span> : null}
                  {meta?.badge && !category ? <span className="absolute top-3 right-3 rounded-full bg-accent-400 px-2.5 py-1 text-[11px] font-black text-brand-950">{meta.badge}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>

        {category ? (
          <section aria-label={category.name} className="mt-8">
            <h2 key={category.id} className={cn("mb-5 text-4xl font-black tracking-tight text-ink sm:text-5xl font-[family-name:var(--font-display)]", styles.titleIn)}>
              {category.name}
            </h2>
            <ul key={`g-${category.id}`} className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {category.products.map((p, i) => {
                const price = Math.min(...p.variants.map((v) => v.pricePaise));
                const options = p.variants.length > 1 || p.modifierGroups.length > 0;
                return (
                  <li key={p.id} className={styles.rise} style={{ animationDelay: `${120 + i * 55}ms` }}>
                    <button
                      type="button"
                      disabled={!p.available}
                      onClick={() => setSheet(p)}
                      className={cn("group relative flex w-full flex-col items-center rounded-3xl bg-white p-4 pb-5 text-center shadow-sm disabled:opacity-50", styles.tile, "hover:-translate-y-1 hover:shadow-lg")}
                    >
                      <span className={cn("grid aspect-square w-full place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-accent-50 to-brand-50", styles.tileImg)}>
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
                        ) : (
                          <UtensilsCrossed className="size-12 text-brand-300" aria-hidden />
                        )}
                      </span>
                      <span className="mt-3 text-lg font-bold leading-snug text-ink line-clamp-2">{p.displayName}</span>
                      {copy.showDescriptions && p.description ? <span className="mt-0.5 text-xs leading-snug text-muted line-clamp-2">{p.description}</span> : null}
                      <span className="mt-1 text-lg font-extrabold text-accent-500 tabular">
                        {fmt(price)}
                        {options ? <span className="ml-1 text-xs font-semibold text-muted">+</span> : null}
                      </span>
                      {p.available ? (
                        <span className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-accent-400 text-brand-950 shadow-md transition-transform duration-300 group-hover:rotate-90 group-active:scale-90">
                          <Plus className="size-5" />
                        </span>
                      ) : (
                        <span className="absolute top-3 right-3 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">{p.unavailableReason || copy.soldOut}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </main>

      {/* My order rail (tablet / kiosk widths) */}
      <aside ref={rail} aria-label="My order" className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-[300px] shrink-0 flex-col self-start border-l border-line bg-white md:flex lg:w-[340px]">
        <div className="flex items-start justify-between px-5 pt-6">
          <div>
            <p className="text-3xl leading-none font-black text-ink font-[family-name:var(--font-display)]">
              My
              <br />
              Order
            </p>
            <p className="mt-2 text-sm font-semibold text-muted">Take out · {count} item{count === 1 ? "" : "s"}</p>
          </div>
          {showChef ? <KioskChef ref={chefRef} size={76} /> : null}
        </div>
        <ul className="mt-4 min-h-0 flex-1 space-y-1 overflow-y-auto px-3">
          {cart.length === 0 ? (
            <li className="px-3 py-10 text-center text-sm text-muted">
              <ShoppingBag className="mx-auto mb-2 size-9 text-brand-200" aria-hidden />
              Nothing here yet. Tap something tasty!
            </li>
          ) : (
            cart.map((l) => (
              <li key={l.key} className={cn("flex items-center gap-3 rounded-2xl p-2.5 hover:bg-canvas", props.removingKeys.has(l.key) ? "ft-row-remove" : styles.lineIn)}>
                <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-canvas">
                  {images.get(l.productId) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={images.get(l.productId)!} alt="" className="size-full object-cover" />
                  ) : (
                    <UtensilsCrossed className="size-5 text-brand-300" aria-hidden />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{l.name}</p>
                  {l.variantName || l.modifierNames.length ? (
                    <p className="truncate text-xs text-muted">{[l.variantName, ...l.modifierNames].filter(Boolean).join(", ")}</p>
                  ) : null}
                  <p className="text-sm font-extrabold text-accent-500 tabular">{fmt(l.unitPricePaise * l.quantity)}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Fewer ${l.name}`}
                    onClick={() => (l.quantity <= 1 ? props.removeItem(l.key) : props.changeQty(l.key, -1))}
                    className="grid size-8 place-items-center rounded-lg bg-canvas text-ink transition hover:bg-line active:scale-90"
                  >
                    <Minus className="size-4" />
                  </button>
                  <span key={l.quantity} className={cn("w-6 text-center text-sm font-black tabular", styles.railPulse)}>
                    {l.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={`More ${l.name}`}
                    disabled={l.quantity >= 20}
                    onClick={() => props.changeQty(l.key, 1)}
                    className="grid size-8 place-items-center rounded-lg bg-accent-400 text-brand-950 transition hover:bg-accent-300 active:scale-90 disabled:opacity-40"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
        <div className="border-t border-line p-5">
          <div className="flex items-end justify-between">
            <span className="text-sm font-semibold text-muted">{props.totalLabel ?? "Total"}</span>
            <span key={pulse} className={cn("text-3xl font-black text-ink tabular", pulse ? styles.railPulse : undefined)}>
              {totalPaise != null ? fmt(totalPaise) : fmt(0)}
            </span>
          </div>
          <button
            type="button"
            disabled={!cart.length}
            onClick={onReview}
            className="mt-4 flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-accent-400 text-xl font-extrabold text-brand-950 shadow-lg shadow-accent-400/30 transition hover:bg-accent-300 active:scale-[0.97] disabled:opacity-40 disabled:shadow-none"
          >
            Done <ChevronRight className="size-6" />
          </button>
        </div>
      </aside>

      {/* Phone-width fallback: floating order bar */}
      {count > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-50 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:hidden ft-drawer-slide">
          <button
            ref={bar}
            type="button"
            onClick={onReview}
            className="flex h-16 w-full items-center justify-between rounded-2xl bg-brand-800 px-5 text-lg font-bold text-white shadow-2xl active:scale-[0.98]"
          >
            <span className="flex items-center gap-2.5">
              <span key={pulse} className={cn("grid size-9 place-items-center rounded-xl bg-accent-400 text-sm font-black text-brand-950", pulse ? styles.railPulse : undefined)}>{count}</span>
              My order
            </span>
            <span className="flex items-center gap-1 tabular text-accent-300">
              {totalPaise != null ? fmt(totalPaise) : ""} <ChevronRight className="size-5" />
            </span>
          </button>
        </div>
      ) : null}

      {sheet ? (
        <KioskProductSheet
          product={sheet}
          fmt={fmt}
          onClose={() => setSheet(null)}
          onAdd={(q, from) => addFromSheet(sheet, q, from)}
          onCustomize={() => {
            setSheet(null);
            props.customize(sheet);
          }}
        />
      ) : null}
    </div>
  );
}
