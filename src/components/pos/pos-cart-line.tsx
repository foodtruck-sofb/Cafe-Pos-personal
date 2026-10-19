"use client";

import { Minus, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import type { CartLine } from "./product-dialog";
import { cn } from "@/lib/cn";

/** One "Current Sale" row: thumbnail, name, unit price, stepper, line total, remove. */
export function PosCartLine({
  line,
  imageUrl,
  fmt,
  removing,
  onQty,
  onRemove,
}: {
  line: CartLine;
  imageUrl: string | null;
  fmt: (paise: number) => string;
  removing: boolean;
  onQty: (key: string, qty: number) => void;
  onRemove: (key: string) => void;
}) {
  const stepBtn =
    "grid size-7 place-items-center rounded-md text-ink transition-colors hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 ft-press";
  return (
    <li className={cn("flex items-center gap-3 px-4 py-3", removing ? "ft-row-remove" : "ft-row-insert")}>
      <span className="size-11 shrink-0 overflow-hidden rounded-xl border border-line-subtle bg-brand-50">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center">
            <UtensilsCrossed className="size-4 text-brand-400" aria-hidden />
          </span>
        )}
      </span>

      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm leading-snug font-semibold text-ink">
          {line.name}
          {line.variantName ? <span className="ml-1 text-xs font-normal text-muted">({line.variantName})</span> : null}
        </p>
        {line.modifierNames.length ? <p className="truncate text-xs text-muted">+ {line.modifierNames.join(", ")}</p> : null}
        {line.notes ? <p className="truncate text-[11px] font-medium text-amber-700">“{line.notes}”</p> : null}
        <p className="tabular text-xs text-muted">{fmt(line.unitPricePaise)} each</p>
      </div>

      <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
        <button type="button" className={stepBtn} disabled={line.quantity <= 1 || removing} onClick={() => onQty(line.key, line.quantity - 1)} aria-label={`Decrease ${line.name}`}>
          <Minus className="size-3.5" />
        </button>
        <span key={line.quantity} className="tabular w-6 text-center text-sm font-semibold ft-cart-pop">{line.quantity}</span>
        <button type="button" className={stepBtn} disabled={line.quantity >= 99 || removing} onClick={() => onQty(line.key, line.quantity + 1)} aria-label={`Increase ${line.name}`}>
          <Plus className="size-3.5" />
        </button>
      </div>

      <span className="tabular w-[4.5rem] text-right text-sm font-semibold text-ink">{fmt(line.unitPricePaise * line.quantity)}</span>

      <button
        type="button"
        disabled={removing}
        onClick={() => onRemove(line.key)}
        aria-label={`Remove ${line.name}`}
        className="grid size-7 place-items-center rounded-md text-muted transition-colors hover:bg-rose-50 hover:text-rose-600"
      >
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}
