"use client";

import { Plus, SlidersHorizontal, UtensilsCrossed } from "lucide-react";
import type { MenuProduct } from "@/server/services/menu";
import { cn } from "@/lib/cn";

/** Square image tile for the staff POS grid. The whole tile is the add button. */
export function PosProductTile({
  product,
  price,
  hasOptions,
  justAdded,
  onAdd,
}: {
  product: MenuProduct;
  price: string;
  hasOptions: boolean;
  justAdded: boolean;
  onAdd: (p: MenuProduct) => void;
}) {
  const soldOut = !product.available;
  return (
    <button
      type="button"
      disabled={soldOut}
      onClick={() => onAdd(product)}
      aria-label={`${hasOptions ? "Choose options for" : "Add"} ${product.displayName}, ${price}`}
      className={cn(
        "pos-tile group flex w-full flex-col rounded-2xl border border-line bg-surface p-2 text-left disabled:cursor-not-allowed disabled:opacity-60",
        justAdded && "pos-added",
      )}
    >
      <span className="relative block aspect-square w-full overflow-hidden rounded-xl bg-gradient-to-br from-brand-50 to-canvas">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center">
            <UtensilsCrossed className="size-8 text-brand-400" aria-hidden />
          </span>
        )}
        {soldOut ? (
          <span className="absolute inset-0 grid place-items-center bg-ink/55 text-xs font-bold tracking-wide text-white uppercase">
            {product.unavailableReason || "Sold out"}
          </span>
        ) : hasOptions ? (
          <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-brand-700 shadow-sm">
            <SlidersHorizontal className="size-3" aria-hidden /> Options
          </span>
        ) : null}
      </span>
      <span className="mt-2 line-clamp-2 h-[2.5em] overflow-hidden px-0.5 text-sm font-medium leading-tight text-ink">{product.displayName}</span>
      <span className="mt-1 flex items-center justify-between gap-2 px-0.5">
        <span className="tabular truncate text-sm font-bold text-ink">{price}</span>
        {!soldOut ? (
          <span className="pos-tile-plus grid size-7 shrink-0 place-items-center rounded-lg bg-lime-300 text-[#151515] shadow-sm group-hover:bg-[#151515] group-hover:text-lime-300" aria-hidden>
            <Plus className="size-4" />
          </span>
        ) : null}
      </span>
    </button>
  );
}
