"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus, SlidersHorizontal, UtensilsCrossed, X } from "lucide-react";
import type { MenuProduct } from "@/server/services/menu";
import { cn } from "@/lib/cn";
import { styles } from "./kiosk-motion";

/**
 * Bottom sheet for one product: big image, price, quantity. Products with sizes or add-ons hand over to the
 * existing ProductDialog via `onCustomize`, so modifier rules stay in one place.
 */
export function KioskProductSheet({
  product,
  fmt,
  onClose,
  onAdd,
  onCustomize,
}: {
  product: MenuProduct;
  fmt: (paise: number) => string;
  onClose: () => void;
  /** Quantity plus the hero image element (for the fly-to-order animation). */
  onAdd: (quantity: number, from: HTMLElement | null) => void;
  onCustomize: () => void;
}) {
  const [qty, setQty] = useState(1);
  const hero = useRef<HTMLDivElement>(null);
  const variant = product.variants.find((v) => v.available) ?? product.variants[0];
  const needsOptions = product.variants.length > 1 || product.modifierGroups.length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" role="dialog" aria-modal="true" aria-label={product.displayName}>
      <button type="button" aria-label="Close" onClick={onClose} className={cn("absolute inset-0 bg-brand-950/45 backdrop-blur-[2px]", styles.backdrop)} />
      <div className={cn("relative w-full max-w-2xl rounded-t-[2.5rem] bg-white px-6 pt-4 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] shadow-2xl", styles.sheet)}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full bg-canvas text-ink transition hover:bg-line active:scale-90"
        >
          <X className="size-5" />
        </button>

        <div ref={hero} className={cn("mx-auto mt-6 grid aspect-square w-56 sm:w-64 place-items-center overflow-hidden rounded-[2rem] bg-gradient-to-br from-accent-50 via-white to-brand-50", styles.heroDrop)}>
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <UtensilsCrossed className="size-20 text-brand-300" aria-hidden />
          )}
        </div>

        <div className={cn("mt-5 text-center", styles.rise)} style={{ animationDelay: "160ms" }}>
          <h2 className="text-3xl font-black tracking-tight text-ink font-[family-name:var(--font-display)]">{product.displayName}</h2>
          {product.description ? <p className="mx-auto mt-1.5 max-w-md text-base text-muted line-clamp-2">{product.description}</p> : null}
          <p className="mt-2 text-2xl font-extrabold text-accent-500 tabular">
            {variant ? fmt(variant.pricePaise) : ""}
            {needsOptions ? <span className="ml-1 text-sm font-semibold text-muted">onwards</span> : null}
          </p>
        </div>

        {needsOptions ? (
          <div className={cn("mt-6 grid gap-3", styles.rise)} style={{ animationDelay: "240ms" }}>
            <button
              type="button"
              onClick={onCustomize}
              className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-accent-400 text-xl font-extrabold text-brand-950 shadow-lg shadow-accent-400/30 transition hover:bg-accent-300 active:scale-[0.97]"
            >
              <SlidersHorizontal className="size-5" /> Choose size & extras
            </button>
          </div>
        ) : (
          <>
            <div className={cn("mt-5 flex items-center justify-center gap-5", styles.rise)} style={{ animationDelay: "240ms" }}>
              <button
                type="button"
                aria-label="Fewer"
                disabled={qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="flex size-14 items-center justify-center rounded-2xl bg-canvas text-ink transition hover:bg-line active:scale-90 disabled:opacity-40"
              >
                <Minus className="size-6" />
              </button>
              <span key={qty} className={cn("w-12 text-center text-4xl font-black tabular text-ink", styles.railPulse)} aria-live="polite">
                {qty}
              </span>
              <button
                type="button"
                aria-label="More"
                disabled={qty >= 20}
                onClick={() => setQty((q) => Math.min(20, q + 1))}
                className="flex size-14 items-center justify-center rounded-2xl bg-accent-400 text-brand-950 transition hover:bg-accent-300 active:scale-90 disabled:opacity-40"
              >
                <Plus className="size-6" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => onAdd(qty, hero.current)}
              className={cn(
                "mt-6 flex h-16 w-full items-center justify-between rounded-2xl bg-brand-800 px-6 text-xl font-extrabold text-white shadow-xl shadow-brand-900/25 transition hover:bg-brand-700 active:scale-[0.98]",
                styles.rise,
              )}
              style={{ animationDelay: "300ms" }}
            >
              <span>Add to order</span>
              <span className="tabular text-accent-300">{variant ? fmt(variant.pricePaise * qty) : ""}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
