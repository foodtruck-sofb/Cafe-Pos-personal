"use client";

import { cn } from "@/lib/cn";

export interface CategoryChip {
  id: string;
  name: string;
  count?: number;
}

export interface CategoryNavProps {
  items: CategoryChip[];
  activeId: string;
  onSelect: (id: string) => void;
  className?: string;
}

export function CategoryNav({ items, activeId, onSelect, className }: CategoryNavProps) {
  return (
    <nav
      aria-label="Categories"
      className={cn(
        "flex gap-2 overflow-x-auto scrollbar-hide border-b border-line bg-surface/95 px-3 py-2.5 backdrop-blur-xs min-w-0 max-w-full w-full",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(item.id)}
            className={cn(
              "inline-flex shrink-0 items-center justify-center rounded-full px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 select-none cursor-pointer ft-press ft-card-hover",
              active
                ? "bg-brand-800 text-white border border-brand-900 shadow-sm shadow-brand-950/15 ring-2 ring-brand-600/30"
                : "border border-line bg-canvas/60 text-ink-secondary hover:bg-brand-50 hover:text-brand-950 hover:border-brand-200",
            )}
          >
            <span>{item.name}</span>
            {item.count != null && (
              <span
                className={cn(
                  "ml-2 min-w-5 h-5 rounded-full px-1.5 inline-flex items-center justify-center text-[10px] font-bold tabular",
                  active ? "bg-white/20 text-white" : "bg-line text-muted",
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
