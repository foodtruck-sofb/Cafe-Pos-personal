"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { Price } from "./price";
import { cn } from "@/lib/cn";

export interface CartRowItem {
  key: string;
  name: string;
  variantName: string | null;
  modifierNames: string[];
  notes?: string;
  unitPricePaise: number;
  quantity: number;
}

export interface CartRowProps {
  item: CartRowItem;
  currency: string;
  locale: string;
  /** When true, the row plays the exit animation before unmounting. */
  removing?: boolean;
  onQuantityChange: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  className?: string;
}

export function CartRow({
  item,
  currency,
  locale,
  removing = false,
  onQuantityChange,
  onRemove,
  className,
}: CartRowProps) {
  const lineTotal = item.unitPricePaise * item.quantity;

  return (
    <li
      className={cn(
        "flex gap-3 items-center px-4 py-3.5 rounded-xl transition-colors duration-150 hover:bg-brand-50/40 border-b border-line/60 last:border-b-0",
        removing ? "ft-row-remove" : "ft-row-insert",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink leading-snug">
          {item.name}
          {item.variantName ? <span className="text-muted font-normal text-xs ml-1.5">({item.variantName})</span> : null}
        </p>
        {item.modifierNames.length ? (
          <p className="mt-0.5 text-xs text-muted/85 font-medium leading-tight">+ {item.modifierNames.join(", ")}</p>
        ) : null}
        {item.notes ? (
          <p className="mt-1 inline-block text-[11px] font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/60">
            Note: “{item.notes}”
          </p>
        ) : null}
        <p className="mt-1 text-xs text-muted tabular">
          <Price paise={item.unitPricePaise} currency={currency} locale={locale} variant="muted" /> each
        </p>
      </div>

      <div className="flex flex-col items-end gap-1.5 shrink-0">
        <span className="tabular text-sm sm:text-base font-bold text-brand-900 font-[family-name:var(--font-display)]">
          <Price paise={lineTotal} currency={currency} locale={locale} variant="bold" />
        </span>
        <div className="flex items-center gap-1.5 bg-canvas/60 p-1 rounded-xl border border-line-subtle">
          <button
            type="button"
            disabled={item.quantity <= 1 || removing}
            onClick={() => onQuantityChange(item.key, -1)}
            aria-label={`Decrease ${item.name}`}
            className="size-7 rounded-lg border border-line bg-surface flex items-center justify-center text-ink hover:bg-brand-50 hover:border-brand-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors ft-press"
          >
            <Minus className="size-3" />
          </button>
          <span className="tabular w-6 text-center text-xs font-bold text-ink">{item.quantity}</span>
          <button
            type="button"
            disabled={item.quantity >= 99 || removing}
            onClick={() => onQuantityChange(item.key, 1)}
            aria-label={`Increase ${item.name}`}
            className="size-7 rounded-lg border border-line bg-surface flex items-center justify-center text-ink hover:bg-brand-50 hover:border-brand-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors ft-press"
          >
            <Plus className="size-3" />
          </button>
          <button
            type="button"
            disabled={removing}
            onClick={() => onRemove(item.key)}
            aria-label={`Remove ${item.name}`}
            className="size-7 rounded-lg flex items-center justify-center text-muted hover:text-rose-600 hover:bg-rose-50 transition-colors ml-0.5"
            title="Remove item"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>
    </li>
  );
}

