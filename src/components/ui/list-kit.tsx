"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Download, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Shared list controls for client-side lists: search, filters, sort, paging and multi-select.
 * Server-paged tables use DataTable + Pagination instead.
 */
export type ListViewConfig<T> = {
  getId: (row: T) => string;
  /** Text the search box matches against (lower-cased). */
  searchText: (row: T) => string;
  /** Filter key → predicate for the selected option value. */
  filters?: Record<string, (row: T, value: string) => boolean>;
  /** Sort key → comparator (ascending). */
  sorts?: Record<string, (a: T, b: T) => number>;
  defaultSort?: string;
  defaultDir?: "asc" | "desc";
  pageSize?: number;
};

export const PAGE_SIZES = [10, 25, 50, 100];

export function useListView<T>(rows: T[], cfg: ListViewConfig<T>) {
  const [q, setQRaw] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sort, setSortRaw] = useState(cfg.defaultSort ?? "");
  const [dir, setDir] = useState<"asc" | "desc">(cfg.defaultDir ?? "desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeRaw] = useState(cfg.pageSize ?? 25);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) => {
      if (needle && !cfg.searchText(r).toLowerCase().includes(needle)) return false;
      for (const [key, value] of Object.entries(filterValues)) {
        const pred = cfg.filters?.[key];
        if (value && pred && !pred(r, value)) return false;
      }
      return true;
    });
    const cmp = cfg.sorts?.[sort];
    if (cmp) out = [...out].sort((a, b) => (dir === "asc" ? cmp(a, b) : cmp(b, a)));
    return out;
    // cfg holds inline functions; the data and control values are what change the result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, filterValues, sort, dir]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize);
  const ids = new Set(rows.map(cfg.getId));
  // Drop selections whose rows disappeared (deleted, or the page data refreshed).
  const liveSelected = new Set([...selected].filter((id) => ids.has(id)));
  const visibleIds = visible.map(cfg.getId);
  const allOnPage = visibleIds.length > 0 && visibleIds.every((id) => liveSelected.has(id));

  return {
    q,
    setQ: (v: string) => {
      setQRaw(v);
      setPage(1);
    },
    filterValues,
    setFilter: (key: string, value: string) => {
      setFilterValues((f) => ({ ...f, [key]: value }));
      setPage(1);
    },
    clearFilters: () => {
      setFilterValues({});
      setQRaw("");
      setPage(1);
    },
    sort,
    dir,
    setSort: (key: string) => {
      if (key === sort) setDir((d) => (d === "asc" ? "desc" : "asc"));
      else {
        setSortRaw(key);
        setDir("desc");
      }
    },
    setSortDir: (key: string, d: "asc" | "desc") => {
      setSortRaw(key);
      setDir(d);
    },
    page: current,
    pages,
    setPage,
    pageSize,
    setPageSize: (n: number) => {
      setPageSizeRaw(n);
      setPage(1);
    },
    filtered,
    visible,
    total: rows.length,
    selected: liveSelected,
    selectedRows: rows.filter((r) => liveSelected.has(cfg.getId(r))),
    isSelected: (id: string) => liveSelected.has(id),
    toggle: (id: string) =>
      setSelected((s) => {
        const n = new Set(s);
        if (n.has(id)) n.delete(id);
        else n.add(id);
        return n;
      }),
    allOnPage,
    togglePage: () =>
      setSelected((s) => {
        const n = new Set(s);
        for (const id of visibleIds) {
          if (allOnPage) n.delete(id);
          else n.add(id);
        }
        return n;
      }),
    selectAllFiltered: () => setSelected(new Set(filtered.map(cfg.getId))),
    clearSelection: () => setSelected(new Set()),
    activeFilterCount: Object.values(filterValues).filter(Boolean).length + (q.trim() ? 1 : 0),
  };
}

export type ListView<T> = ReturnType<typeof useListView<T>>;

const control = "h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink focus:border-brand-500 focus:outline-none";

export function ListToolbar<T>({
  view,
  placeholder = "Search…",
  filters = [],
  sorts = [],
  children,
}: {
  view: ListView<T>;
  placeholder?: string;
  filters?: { key: string; label: string; options: { value: string; label: string }[] }[];
  sorts?: { key: string; label: string }[];
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
      <label className="relative min-w-48 flex-1 sm:max-w-72">
        <span className="sr-only">{placeholder}</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input value={view.q} onChange={(e) => view.setQ(e.target.value)} placeholder={placeholder} className={cn(control, "w-full pl-9")} />
      </label>
      {filters.map((f) => (
        <select key={f.key} aria-label={f.label} value={view.filterValues[f.key] ?? ""} onChange={(e) => view.setFilter(f.key, e.target.value)} className={cn(control, view.filterValues[f.key] && "border-brand-500 bg-lime-50 font-semibold")}>
          <option value="">{f.label}: All</option>
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ))}
      {sorts.length ? (
        <select
          aria-label="Sort"
          value={`${view.sort}:${view.dir}`}
          onChange={(e) => {
            const [k, d] = e.target.value.split(":");
            view.setSortDir(k, d as "asc" | "desc");
          }}
          className={control}
        >
          {sorts.flatMap((s) => [
            <option key={`${s.key}:desc`} value={`${s.key}:desc`}>
              Sort: {s.label} ↓
            </option>,
            <option key={`${s.key}:asc`} value={`${s.key}:asc`}>
              Sort: {s.label} ↑
            </option>,
          ])}
        </select>
      ) : null}
      {view.activeFilterCount ? (
        <button type="button" onClick={view.clearFilters} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-700 hover:bg-lime-50">
          <X className="size-3.5" /> Clear filters
        </button>
      ) : null}
      <span className="ml-auto text-xs text-muted tabular">
        {view.filtered.length === view.total ? `${view.total} total` : `${view.filtered.length} of ${view.total}`}
      </span>
      {children}
    </div>
  );
}

/** Header checkbox: selects/deselects every row on the current page. */
export function SelectPageCheckbox<T>({ view }: { view: ListView<T> }) {
  return <input type="checkbox" aria-label="Select all on this page" checked={view.allOnPage} onChange={view.togglePage} className="size-4 rounded border-line accent-lime-600" />;
}

export function SelectRowCheckbox<T>({ view, id, label }: { view: ListView<T>; id: string; label: string }) {
  return <input type="checkbox" aria-label={`Select ${label}`} checked={view.isSelected(id)} onChange={() => view.toggle(id)} className="size-4 shrink-0 rounded border-line accent-lime-600" />;
}

/** Sticky bar shown while rows are selected; children are the bulk action buttons. */
export function BulkBar<T>({ view, children }: { view: ListView<T>; children: ReactNode }) {
  const n = view.selected.size;
  return (
    <BulkBarShell count={n} onClear={view.clearSelection} selectAll={n < view.filtered.length ? { count: view.filtered.length, onClick: view.selectAllFiltered } : undefined}>
      {children}
    </BulkBarShell>
  );
}

export function BulkBarShell({ count, onClear, selectAll, children }: { count: number; onClear: () => void; selectAll?: { count: number; onClick: () => void }; children: ReactNode }) {
  if (!count) return null;
  return (
    <div role="region" aria-label="Bulk actions" className="sticky top-16 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-[#151515] px-4 py-2.5 text-xs text-white ft-slide-up">
      <span className="font-bold tabular">{count} selected</span>
      {selectAll ? (
        <button type="button" onClick={selectAll.onClick} className="rounded-md px-2 py-1 font-semibold text-lime-300 underline-offset-2 hover:underline">
          Select all {selectAll.count}
        </button>
      ) : null}
      <button type="button" onClick={onClear} className="rounded-md px-2 py-1 text-white/70 hover:text-white">
        Clear
      </button>
      <span className="ml-auto flex flex-wrap items-center gap-2">{children}</span>
    </div>
  );
}

/*
 * Server-rendered tables (DataTable): rows render plain checkboxes tagged with a group name and the
 * bulk bar reads the checked ones back from the page, so the server keeps doing the paging.
 */
// DataTable renders a table (md+) and phone cards; only the copy on screen counts.
const boxes = (group: string) => [...document.querySelectorAll<HTMLInputElement>(`input[data-bulk="${group}"]`)].filter((b) => b.offsetParent !== null);
const SELECTION_EVENT = "ft-bulk-change";

export function TableCheck({ group, id, label }: { group: string; id: string; label: string }) {
  return <input type="checkbox" data-bulk={group} value={id} aria-label={`Select ${label}`} onChange={() => document.dispatchEvent(new Event(SELECTION_EVENT))} className="size-4 rounded border-line accent-lime-600" />;
}

export function TableCheckAll({ group }: { group: string }) {
  return (
    <input
      type="checkbox"
      data-bulk-all={group}
      aria-label="Select all on this page"
      onChange={(e) => {
        for (const b of boxes(group)) b.checked = e.target.checked;
        document.dispatchEvent(new Event(SELECTION_EVENT));
      }}
      className="size-4 rounded border-line accent-lime-600"
    />
  );
}

export function useTableSelection(group: string) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const read = () => {
      const next = boxes(group).filter((b) => b.checked).map((b) => b.value);
      setIds((prev) => (prev.join() === next.join() ? prev : next));
    };
    // Rows swap when the page, filters or data change; re-read so stale ids never get acted on.
    const mo = new MutationObserver(read);
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener(SELECTION_EVENT, read);
    read();
    return () => {
      mo.disconnect();
      document.removeEventListener(SELECTION_EVENT, read);
    };
  }, [group]);
  const clear = () => {
    for (const b of document.querySelectorAll<HTMLInputElement>(`input[data-bulk="${group}"], input[data-bulk-all="${group}"]`)) b.checked = false;
    setIds([]);
  };
  return { ids, clear };
}

/** Button styled for the dark bulk bar. */
export function BulkButton({ onClick, children, tone = "default", disabled }: { onClick: () => void; children: ReactNode; tone?: "default" | "danger"; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-semibold transition disabled:opacity-50", tone === "danger" ? "bg-red-500/90 text-white hover:bg-red-500" : "bg-white/10 text-white hover:bg-white/20")}
    >
      {children}
    </button>
  );
}

export function ListPager<T>({ view }: { view: ListView<T> }) {
  if (!view.filtered.length) return null;
  const from = (view.page - 1) * view.pageSize + 1;
  const to = Math.min(view.filtered.length, view.page * view.pageSize);
  const btn = "grid size-8 place-items-center rounded-full ring-1 ring-line transition-colors disabled:cursor-not-allowed disabled:text-muted/40 enabled:hover:bg-[#151515] enabled:hover:text-white";
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-xs text-muted">
      <span className="tabular font-medium">
        Showing <span className="font-semibold text-ink">{from}–{to}</span> of <span className="font-semibold text-ink">{view.filtered.length}</span>
      </span>
      <span className="flex items-center gap-1.5">
        <select aria-label="Rows per page" value={view.pageSize} onChange={(e) => view.setPageSize(Number(e.target.value))} className="h-8 rounded-full border border-line bg-surface px-2 text-xs">
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n} / page
            </option>
          ))}
        </select>
        <button type="button" aria-label="Previous page" disabled={view.page <= 1} onClick={() => view.setPage(view.page - 1)} className={btn}>
          <ChevronLeft className="size-4" />
        </button>
        <span className="tabular inline-flex h-8 min-w-16 items-center justify-center rounded-full bg-lime-200 px-3 font-semibold text-ink">
          {view.page} / {view.pages}
        </span>
        <button type="button" aria-label="Next page" disabled={view.page >= view.pages} onClick={() => view.setPage(view.page + 1)} className={btn}>
          <ChevronRight className="size-4" />
        </button>
      </span>
    </nav>
  );
}

/** Spreadsheet-safe CSV cell: quotes, and a leading ' on text that Excel/Sheets would run as a formula. */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csv = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExportButton({ onClick, label = "Export CSV" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-canvas">
      <Download className="size-3.5" /> {label}
    </button>
  );
}
