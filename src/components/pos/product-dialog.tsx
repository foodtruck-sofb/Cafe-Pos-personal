"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { MenuProduct } from "@/server/services/menu";
import { Dialog } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";

export type CartLine = {
  key: string;
  productId: string;
  variantId: string;
  name: string;
  variantName: string | null;
  unitPricePaise: number;
  modifierOptionIds: string[];
  modifierNames: string[];
  quantity: number;
  notes?: string;
  rates: { id: string; name: string; rateBps: number }[];
};

/** Size, modifiers, quantity and notes for one product. Enforces each group's min/max. */
export function ProductDialog({
  product,
  currency,
  locale,
  onClose,
  onAdd,
  large,
}: {
  product: MenuProduct | null;
  currency: string;
  locale: string;
  onClose: () => void;
  onAdd: (line: Omit<CartLine, "key">) => void;
  large?: boolean;
}) {
  const [variantId, setVariantId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");
  if (!product) return null;
  const variants = product.variants.filter((v) => v.available);
  const variant = variants.find((v) => v.id === variantId) ?? variants.find((v) => v.isDefault) ?? variants[0];
  const options = product.modifierGroups.flatMap((g) => g.options);
  const modTotal = options.filter((o) => picked.includes(o.id)).reduce((a, o) => a + o.pricePaise, 0);
  const unit = (variant?.pricePaise ?? 0) + modTotal;
  const problems = product.modifierGroups
    .map((g) => {
      const n = g.options.filter((o) => picked.includes(o.id)).length;
      return n < g.minSelect ? `Choose ${g.minSelect} for ${g.name}` : null;
    })
    .filter(Boolean);

  const toggle = (groupId: string, optionId: string) => {
    const g = product.modifierGroups.find((x) => x.id === groupId)!;
    const inGroup = picked.filter((id) => g.options.some((o) => o.id === id));
    if (picked.includes(optionId)) setPicked(picked.filter((x) => x !== optionId));
    else if (g.maxSelect === 1) setPicked([...picked.filter((x) => !inGroup.includes(x)), optionId]);
    else if (inGroup.length < g.maxSelect) setPicked([...picked, optionId]);
  };

  const close = () => {
    setVariantId(null);
    setPicked([]);
    setQty(1);
    setNotes("");
    onClose();
  };

  const btn = large ? "min-h-14 text-base" : "min-h-11 text-sm";

  return (
    <Dialog
      open
      onClose={close}
      title={product.displayName}
      description={[product.servingText, product.allergens.length ? `Contains: ${product.allergens.join(", ")}` : null].filter(Boolean).join(" · ") || undefined}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2" role="group" aria-label="Quantity">
            <Button variant="secondary" size={large ? "lg" : "md"} aria-label="Decrease quantity" onClick={() => setQty(Math.max(1, qty - 1))}>
              <Minus className="size-4" />
            </Button>
            <span className="tabular w-10 text-center text-lg font-semibold" aria-live="polite">
              {qty}
            </span>
            <Button variant="secondary" size={large ? "lg" : "md"} aria-label="Increase quantity" onClick={() => setQty(Math.min(99, qty + 1))}>
              <Plus className="size-4" />
            </Button>
          </div>
          <Button
            size={large ? "xl" : "lg"}
            className="flex-1 sm:flex-initial text-center justify-center font-bold"
            disabled={!variant || problems.length > 0}
            title={problems[0] ?? undefined}
            onClick={() => {
              if (!variant) return;
              const names = options.filter((o) => picked.includes(o.id)).map((o) => o.name);
              onAdd({
                productId: product.id,
                variantId: variant.id,
                name: product.displayName,
                variantName: variant.name === "Regular" ? null : variant.name,
                unitPricePaise: unit,
                modifierOptionIds: picked,
                modifierNames: names,
                quantity: qty,
                notes: notes.trim() || undefined,
                rates: product.taxRates,
              });
              close();
            }}
          >
            Add {qty > 1 ? `${qty} · ` : ""}
            {formatMoney(unit * qty, currency, locale)}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {product.description ? <p className="text-sm text-muted leading-relaxed">{product.description}</p> : null}
        
        {variants.length > 1 ? (
          <fieldset>
            <div className="flex items-center justify-between mb-2.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-muted">Select Size / Variant</legend>
              <span className="text-[11px] font-medium text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full">Required</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {variants.map((v) => {
                const isSelected = variant?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setVariantId(v.id)}
                    className={cn(
                      "group relative flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-150 ft-press",
                      btn,
                      isSelected
                        ? "border-emerald-600 bg-emerald-50/70 shadow-xs ring-2 ring-emerald-500/30"
                        : "border-line bg-surface hover:border-brand-300 hover:bg-canvas/50",
                    )}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className={cn("font-semibold text-sm", isSelected ? "text-emerald-950 font-bold" : "text-ink")}>
                        {v.name}
                      </span>
                      <span
                        className={cn(
                          "size-4 rounded-full border-2 flex items-center justify-center transition-colors",
                          isSelected ? "border-emerald-600 bg-emerald-600" : "border-muted/40",
                        )}
                      >
                        {isSelected && <span className="size-1.5 rounded-full bg-white" />}
                      </span>
                    </div>
                    <span className={cn("tabular text-xs font-medium", isSelected ? "text-emerald-800 font-bold" : "text-muted")}>
                      {formatMoney(v.pricePaise, currency, locale)}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        {product.modifierGroups.map((g) => {
          const count = g.options.filter((o) => picked.includes(o.id)).length;
          const isComplete = count >= g.minSelect;
          return (
            <fieldset key={g.id}>
              <div className="flex items-center justify-between mb-2.5">
                <legend className="text-xs font-bold uppercase tracking-wider text-muted">
                  {g.name}
                </legend>
                <span
                  className={cn(
                    "text-[11px] font-semibold px-2 py-0.5 rounded-full",
                    g.minSelect > 0 && !isComplete
                      ? "bg-amber-100 text-amber-800"
                      : "bg-canvas text-muted",
                  )}
                >
                  {g.minSelect > 0
                    ? `Pick ${g.minSelect === g.maxSelect ? g.minSelect : `${g.minSelect}–${g.maxSelect}`} (${count}/${g.maxSelect})`
                    : `Optional (up to ${g.maxSelect})`}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {g.options.map((o) => {
                  const isChecked = picked.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      disabled={!o.available}
                      aria-pressed={isChecked}
                      onClick={() => toggle(g.id, o.id)}
                      className={cn(
                        "group relative flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-150 disabled:opacity-40 ft-press",
                        btn,
                        isChecked
                          ? "border-emerald-600 bg-emerald-50/70 shadow-xs ring-2 ring-emerald-500/30"
                          : "border-line bg-surface hover:border-brand-300 hover:bg-canvas/50",
                      )}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className={cn("font-medium text-sm", isChecked ? "text-emerald-950 font-bold" : "text-ink")}>
                          {o.name}
                        </span>
                        <span
                          className={cn(
                            "size-4 rounded-md border flex items-center justify-center transition-colors text-[10px]",
                            isChecked ? "border-emerald-600 bg-emerald-600 text-white font-bold" : "border-muted/40",
                          )}
                        >
                          {isChecked ? "✓" : "+"}
                        </span>
                      </div>
                      <span className={cn("tabular text-xs font-medium", isChecked ? "text-emerald-800 font-semibold" : "text-muted")}>
                        {o.pricePaise ? `+${formatMoney(o.pricePaise, currency, locale)}` : "Free"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">Special Instructions for Kitchen</span>
          <input
            value={notes}
            maxLength={200}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. less spicy, extra crispy, no onion"
            className="h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm focus:border-brand-500 focus:bg-white focus:outline-none transition-colors"
          />
        </label>
      </div>
    </Dialog>
  );
}
