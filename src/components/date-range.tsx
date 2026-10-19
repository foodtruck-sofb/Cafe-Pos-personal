"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";

const PRESETS = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "30d", label: "30 days" },
  { key: "year", label: "This year" },
] as const;

/** URL-driven range selector: ?range=<preset> or ?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD. */
export function DateRangeFilter({ defaultPreset = "today", allowAll = false }: { defaultPreset?: string; allowAll?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const current = sp.get("range") ?? defaultPreset;
  const [from, setFrom] = useState(sp.get("from") ?? "");
  const [to, setTo] = useState(sp.get("to") ?? "");
  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Date range">
      <div className="flex flex-wrap rounded-full bg-canvas-alt/70 p-1">
        {allowAll ? (
          <button
            onClick={() => go({ range: "all", from: null, to: null })}
            className={cn("rounded-full px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-all", current === "all" ? "bg-[#151515] text-white font-semibold shadow-sm" : "text-muted hover:bg-surface hover:text-ink")}
          >
            All
          </button>
        ) : null}
        {PRESETS.map((p) => (
          <button
            key={p.key}
            onClick={() => go({ range: p.key, from: null, to: null })}
            aria-pressed={current === p.key}
            className={cn("rounded-full px-2 sm:px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-all", current === p.key ? "bg-[#151515] text-white font-semibold shadow-sm" : "text-muted hover:bg-surface hover:text-ink")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <form
        className="flex flex-wrap sm:flex-nowrap items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (from && to) go({ range: "custom", from, to });
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
          <input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 min-w-0 w-32 sm:w-36 rounded-full border border-line bg-white px-3 text-xs sm:text-sm focus:border-lime-500 focus:outline-none focus:ring-4 focus:ring-lime-300/40" />
          <span className="text-muted text-xs">–</span>
          <input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 min-w-0 w-32 sm:w-36 rounded-full border border-line bg-white px-3 text-xs sm:text-sm focus:border-lime-500 focus:outline-none focus:ring-4 focus:ring-lime-300/40" />
        </div>
        <button type="submit" disabled={!from || !to} className={cn("h-9 rounded-full px-4 text-xs sm:text-sm font-semibold transition-colors", current === "custom" ? "bg-lime-300 text-[#151515]" : "border border-line bg-white text-ink hover:bg-lime-50 disabled:text-muted/60")}>
          Apply
        </button>
      </form>
    </div>
  );
}
