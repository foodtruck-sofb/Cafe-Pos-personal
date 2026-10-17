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
      <div className="flex flex-wrap rounded-xl border border-line bg-white p-0.5 shadow-2xs">
        {allowAll ? (
          <button
            onClick={() => go({ range: "all", from: null, to: null })}
            className={cn("rounded-lg px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors", current === "all" ? "bg-brand-700 text-white font-semibold" : "text-muted hover:text-ink")}
          >
            All
          </button>
        ) : null}
        {PRESETS.map((p) => (
          <button
            key={p.key}
            onClick={() => go({ range: p.key, from: null, to: null })}
            aria-pressed={current === p.key}
            className={cn("rounded-lg px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors", current === p.key ? "bg-brand-700 text-white font-semibold shadow-2xs" : "text-muted hover:text-ink")}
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
          <input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 min-w-0 w-32 sm:w-36 rounded-lg border border-line bg-white px-2 text-xs sm:text-sm focus:border-brand-600 focus:outline-none" />
          <span className="text-muted text-xs">–</span>
          <input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 min-w-0 w-32 sm:w-36 rounded-lg border border-line bg-white px-2 text-xs sm:text-sm focus:border-brand-600 focus:outline-none" />
        </div>
        <button type="submit" disabled={!from || !to} className={cn("h-9 rounded-lg px-3 text-xs sm:text-sm font-semibold transition-colors", current === "custom" ? "bg-brand-700 text-white" : "border border-line bg-white text-ink hover:bg-canvas disabled:text-muted/60")}>
          Apply
        </button>
      </form>
    </div>
  );
}
