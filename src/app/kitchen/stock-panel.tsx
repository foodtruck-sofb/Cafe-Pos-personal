"use client";

import { useMemo, useState } from "react";
import { PackageX, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { Dialog } from "@/components/ui/client";
import { kitchenAvailabilityAction, kitchenMenuAction, type KitchenMenuItem } from "./actions";

/** Header button + dialog where the kitchen switches menu items off when they run out (and back on). */
export function StockPanel({ initial, station }: { initial: KitchenMenuItem[]; station: string | null }) {
  const [items, setItems] = useState(initial);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [onlyOff, setOnlyOff] = useState(false);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const offCount = items.filter((i) => !i.isAvailable).length;

  async function show() {
    setOpen(true);
    setError(null);
    const res = await kitchenMenuAction();
    if (res.ok) setItems(res.data);
    else setError(res.error);
  }

  async function toggle(item: KitchenMenuItem) {
    const next = !item.isAvailable;
    const flip = (v: boolean) => setItems((list) => list.map((i) => (i.id === item.id ? { ...i, isAvailable: v } : i)));
    flip(next);
    setBusy((b) => new Set(b).add(item.id));
    setError(null);
    const res = await kitchenAvailabilityAction({ productId: item.id, isAvailable: next });
    if (!res.ok) {
      flip(item.isAvailable);
      setError(res.error);
    }
    setBusy((b) => {
      const n = new Set(b);
      n.delete(item.id);
      return n;
    });
  }

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const shown = items.filter((i) => (!q || i.name.toLowerCase().includes(q)) && (!onlyOff || !i.isAvailable) && (!station || i.station === station));
    const map = new Map<string, KitchenMenuItem[]>();
    for (const i of shown) {
      const key = i.category ?? "Other";
      map.set(key, [...(map.get(key) ?? []), i]);
    }
    return [...map];
  }, [items, query, onlyOff, station]);

  return (
    <>
      <button
        type="button"
        onClick={() => void show()}
        className={cn("inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold transition", offCount ? "bg-amber-400 text-[#10231a]" : "bg-white/10 text-white/80 hover:bg-white/15")}
        aria-label={offCount ? `Stock: ${offCount} items switched off` : "Stock: switch items off when they run out"}
      >
        <PackageX className="size-4" aria-hidden />
        <span className="hidden sm:inline">Stock</span>
        {offCount ? <span className="grid h-6 min-w-6 place-items-center rounded-full bg-[#10231a] px-1.5 text-xs font-black text-amber-300 tabular">{offCount}</span> : null}
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Item availability"
        description="Switch an item off when it runs out. The POS, kiosk and QR menus show it as sold out and it can't be ordered until you switch it back on."
        size="lg"
      >
        <div className="space-y-3 text-[#10231a]">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-48 flex-1">
              <span className="sr-only">Find item</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#10231a]/40" aria-hidden />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find item" className="h-11 w-full rounded-full bg-black/[0.04] pr-3 pl-9 text-base font-semibold focus:outline-2 focus:outline-[#0c3223]" />
            </label>
            <button type="button" onClick={() => setOnlyOff((v) => !v)} aria-pressed={onlyOff} className={cn("h-11 rounded-full px-4 text-sm font-bold transition", onlyOff ? "bg-[#0c3223] text-white" : "bg-black/[0.04] hover:bg-black/[0.07]")}>
              Off only{offCount ? ` (${offCount})` : ""}
            </button>
          </div>
          {station ? <p className="text-sm text-[#10231a]/60">Showing {station} station items.</p> : null}
          {error ? <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-800">{error}</p> : null}

          <div className="max-h-[60vh] space-y-4 overflow-y-auto overscroll-contain pr-1">
            {groups.length === 0 ? (
              <p className="py-6 text-center text-[#10231a]/55">{onlyOff ? "Everything is switched on." : "No items match."}</p>
            ) : (
              groups.map(([category, list]) => (
                <section key={category}>
                  <h3 className="mb-1.5 text-xs font-black tracking-wide text-[#10231a]/50 uppercase">{category}</h3>
                  <ul className="divide-y divide-black/5 rounded-2xl ring-1 ring-black/5">
                    {list.map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <span className={cn("text-base font-bold", !i.isAvailable && "text-[#10231a]/45 line-through")}>{i.name}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={i.isAvailable}
                          aria-label={`${i.name}: ${i.isAvailable ? "available" : "sold out"}`}
                          disabled={busy.has(i.id)}
                          onClick={() => void toggle(i)}
                          className={cn("inline-flex h-10 min-w-28 shrink-0 items-center justify-center rounded-full px-4 text-sm font-black transition disabled:opacity-60", i.isAvailable ? "bg-lime-300 text-[#0c3223]" : "bg-rose-600 text-white")}
                        >
                          {i.isAvailable ? "Available" : "Sold out"}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </div>
      </Dialog>
    </>
  );
}
