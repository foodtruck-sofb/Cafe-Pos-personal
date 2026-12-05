"use client";

import { Plus, UtensilsCrossed } from "lucide-react";
import type { MenuProduct } from "@/server/services/menu";
import { Button } from "./button";
import { Badge } from "./badge";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";

export type ProductCardSize = "compact" | "comfortable" | "large";

export interface ProductCardProps {
  product: MenuProduct;
  /** POS / kiosk / QR density. Affects image size and text scale. */
  size?: ProductCardSize;
  /** Shown when the product has variants / modifiers. */
  hasOptions?: boolean;
  onAdd?: (product: MenuProduct) => void;
  /** Cheapest available variant price. */
  pricePaise?: number;
  currency?: string;
  locale?: string;
  className?: string;
  /** Entrance animation delay in milliseconds (for staggered reveals). */
  staggerDelayMs?: number;
}

const sizeProps: Record<ProductCardSize, { title: string; desc: string; button: "sm" | "md" | "lg" }> = {
  compact: { title: "text-sm", desc: "text-[11px]", button: "sm" },
  comfortable: { title: "text-sm sm:text-base", desc: "text-xs", button: "md" },
  large: { title: "text-base sm:text-lg", desc: "text-xs sm:text-sm", button: "lg" },
};

export function ProductCard({
  product,
  size = "comfortable",
  hasOptions = false,
  onAdd,
  pricePaise,
  currency,
  locale,
  className,
  staggerDelayMs,
}: ProductCardProps) {
  const { title, desc, button } = sizeProps[size];
  const variants = product.variants.filter((v) => v.available);
  const displayPrice = pricePaise ?? Math.min(...variants.map((v) => v.pricePaise));
  const unavailable = !product.available;
  const disabled = unavailable || !onAdd;

  return (
    <article
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface shadow-2xs ft-kiosk-card-appear",
        "hover:border-brand-300 hover:shadow-md hover:-translate-y-1",
        "transition-all duration-200 ease-out",
        disabled && "opacity-50 pointer-events-none",
        staggerDelayMs ? `style="animation-delay:${staggerDelayMs}ms"` : "",
        className,
      )}
      style={{ animationDelay: staggerDelayMs ? `${staggerDelayMs}ms` : undefined }}
    >
      <div>
        {/* Product Media Container */}
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-gradient-to-br from-brand-50 via-canvas to-amber-50/30 border border-line-subtle ft-transition">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.displayName}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-brand-700/60">
              <div className="grid size-10 place-items-center rounded-xl bg-white/80 shadow-2xs">
                <UtensilsCrossed className="size-5 text-brand-600" />
              </div>
              <span className="text-[10px] font-semibold tracking-wider uppercase text-brand-800/60">Kitchen Fresh</span>
            </div>
          )}

          {unavailable && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-sm">
              <Badge tone="red" size="sm" className="font-bold tracking-wider shadow-sm">
                {product.unavailableReason || "Sold out"}
              </Badge>
            </div>
          )}

          {hasOptions && !unavailable && (
            <span className="absolute top-3 right-3 rounded-full border border-brand-900/40 bg-brand-950/90 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur-md">
              Customise
            </span>
          )}
        </div>

        {/* Product Details */}
        <div className="mt-2.5 sm:mt-3">
          <h3 className={cn("font-semibold text-ink leading-snug group-hover:text-brand-800 transition-colors line-clamp-2 min-h-[2.6rem]", title)}>
            {product.displayName}
          </h3>
          {product.description && (
            <p className={cn("mt-1 text-muted leading-relaxed line-clamp-2", desc)}>{product.description}</p>
          )}
          {(product.proteinGrams || product.calories || product.dietaryLabels.length > 0) && (
            <div className="mt-2 flex flex-wrap gap-1">
              {product.proteinGrams ? (
                <span className="inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200/70">
                  {product.proteinGrams}g protein
                </span>
              ) : null}
              {product.calories ? (
                <span className="inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 border border-amber-200/70">
                  {product.calories} kcal
                </span>
              ) : null}
              {product.dietaryLabels.slice(0, 2).map((lbl) => (
                <span key={lbl} className="inline-flex items-center rounded-md bg-canvas px-1.5 py-0.5 text-[10px] font-medium text-muted border border-line">
                  {lbl}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Price & Action Footer */}
      <div className="mt-3 sm:mt-3.5 flex items-center justify-between gap-1.5 pt-3 border-t border-line/60">
        <div className="min-w-0 flex-1 flex items-baseline gap-1">
          <span className="tabular text-sm sm:text-base lg:text-lg font-bold text-brand-900 font-[family-name:var(--font-display)] truncate">
            {formatMoney(displayPrice, currency ?? "INR", locale ?? "en-IN")}
          </span>
          {variants.length > 1 && <span className="hidden min-[400px]:inline text-[11px] text-muted font-medium shrink-0">onwards</span>}
        </div>

        {disabled ? (
          <Badge tone="neutral" size="sm" className="shrink-0 shadow-xs">
            Unavailable
          </Badge>
        ) : (
          <Button
            variant={hasOptions ? "secondary" : "primary"}
            size={button}
            onClick={() => onAdd?.(product)}
            className="shrink-0 shadow-xs text-xs font-semibold px-3 sm:px-3.5"
            disabled={disabled}
            aria-label={`Add ${product.displayName}`}
          >
            <Plus className="size-3.5 mr-0.5 sm:mr-1" />
            <span>{hasOptions ? "Options" : "Add"}</span>
          </Button>
        )}
      </div>
    </article>
  );
}
