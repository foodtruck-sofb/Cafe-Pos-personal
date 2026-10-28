import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Enables a sortable header that sets ?sort=<sortKey>. */
  sortKey?: string;
  align?: "left" | "right" | "center";
  className?: string;
  /** On phones rows become cards: "title" is the card heading, "hide" drops the cell. */
  mobile?: "title" | "show" | "hide";
  /** Cell holds its own control (e.g. a select checkbox), so it is never wrapped in the row link. */
  interactive?: boolean;
};

export type TableState = { sort?: string; dir?: "asc" | "desc"; page: number; pageSize: number; q?: string };

/** Builds a URL for the current list with updated params. */
export function listHref(basePath: string, params: Record<string, string | number | undefined | null>, patch: Record<string, string | number | undefined | null>) {
  const merged = { ...params, ...patch };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const s = qs.toString();
  return s ? `${basePath}?${s}` : basePath;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowHref,
  basePath,
  params = {},
  state,
  empty,
  caption,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  rowHref?: (row: T) => string;
  basePath?: string;
  params?: Record<string, string | undefined>;
  state?: Pick<TableState, "sort" | "dir">;
  empty?: ReactNode;
  caption?: string;
}) {
  if (rows.length === 0) return <>{empty ?? <p className="px-5 py-12 text-center text-sm text-muted">Nothing here yet.</p>}</>;
  // Right-aligned columns are numeric: tabular figures keep digits in vertical lockstep.
  const align = (a?: Column<T>["align"]) => (a === "right" ? "text-right tabular" : a === "center" ? "text-center" : "text-left");
  const linkColumn = columns.find((c) => !c.interactive);

  return (
    <>
      {/* Desktop / tablet */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            <tr className="border-b border-line">
              {columns.map((c) => {
                const active = state?.sort === c.sortKey;
                const nextDir = active && state?.dir === "asc" ? "desc" : "asc";
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (state?.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn(
                      "h-10 px-4 py-2 align-middle text-xs font-medium whitespace-nowrap text-muted",
                      align(c.align),
                      c.className,
                    )}
                  >
                    {c.sortKey && basePath ? (
                      <Link
                        href={listHref(basePath, params, { sort: c.sortKey, dir: nextDir, page: undefined })}
                        className={cn("inline-flex items-center gap-1.5 rounded-md hover:text-brand-900 transition-colors", c.align === "right" && "flex-row-reverse", active && "text-ink")}
                      >
                        {c.header}
                        {active ? (
                          state?.dir === "asc" ? (
                            <ArrowUp className="size-3 text-lime-600" />
                          ) : (
                            <ArrowDown className="size-3 text-lime-600" />
                          )
                        ) : null}
                      </Link>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="group transition-colors duration-150 hover:bg-canvas/70">
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 py-3 align-middle", align(c.align), c.className)}>
                    {rowHref && c === linkColumn ? (
                      <Link href={rowHref(row)} className="font-semibold text-ink group-hover:text-brand-800 transition-colors">
                        {c.cell(row)}
                      </Link>
                    ) : (
                      c.cell(row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Phone: stacked cards */}
      <ul className="divide-y divide-line/80 md:hidden">
        {rows.map((row) => {
          const title = columns.find((c) => c.mobile === "title") ?? columns[0];
          // Interactive cells (row checkboxes) sit beside the card, outside its link, so bulk select works on phones.
          const controls = columns.filter((c) => c.interactive && c !== title);
          const rest = columns.filter((c) => c !== title && !c.interactive && c.mobile !== "hide");
          const inner = (
            <div className="space-y-2 px-4 py-3.5">
              <div className="font-semibold text-sm text-ink">{title.cell(row)}</div>
              <dl className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                {rest.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-muted text-[11px] font-medium">{c.header}</dt>
                    <dd className="truncate text-ink font-medium mt-0.5">{c.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          );
          return (
            <li key={rowKey(row)} className="flex items-start transition-colors active:bg-canvas">
              {controls.length ? (
                <div className="flex shrink-0 items-center pt-3.5 pl-4">
                  {controls.map((c) => (
                    <span key={c.key}>{c.cell(row)}</span>
                  ))}
                </div>
              ) : null}
              {rowHref ? (
                <Link href={rowHref(row)} className="block min-w-0 flex-1">
                  {inner}
                </Link>
              ) : (
                <div className="min-w-0 flex-1">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

const PAGE_SIZES = [10, 25, 50, 100] as const;
const pageBtn = "grid size-8 place-items-center rounded-full ring-1 ring-line transition-colors";
const pageBtnLive = `${pageBtn} text-muted hover:bg-[#151515] hover:text-white hover:ring-[#151515]`;
// Disabled ends render in place so the page indicator never jumps sideways.
const pageBtnOff = `${pageBtn} text-muted/40 cursor-not-allowed`;

export function Pagination({
  basePath,
  params,
  page,
  pageSize,
  total,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3.5 sm:px-5 py-3 text-xs text-muted">
      <span className="tabular font-medium">
        Showing <span className="text-ink font-semibold">{from}–{to}</span> of <span className="text-ink font-semibold">{total}</span>
      </span>
      <span className="flex items-center gap-1" aria-label="Rows per page">
        <span className="mr-1">Rows</span>
        {PAGE_SIZES.map((n) => (
          <Link
            key={n}
            href={listHref(basePath, params, { size: n, page: undefined })}
            aria-current={n === pageSize ? "true" : undefined}
            className={cn("tabular rounded-full px-2 py-1 font-semibold", n === pageSize ? "bg-[#151515] text-white" : "hover:bg-surface-subtle hover:text-ink")}
          >
            {n}
          </Link>
        ))}
      </span>
      <span className="flex items-center gap-1.5">
        {page > 1 ? (
          <Link aria-label="Previous page" className={pageBtnLive} href={listHref(basePath, params, { page: page - 1 })}>
            <ChevronLeft className="size-4" />
          </Link>
        ) : (
          <span aria-hidden className={pageBtnOff}>
            <ChevronLeft className="size-4" />
          </span>
        )}
        <span className="tabular inline-flex h-8 min-w-16 items-center justify-center rounded-full bg-lime-200 px-3 text-xs font-semibold text-ink">
          {page} / {pages}
        </span>
        {page < pages ? (
          <Link aria-label="Next page" className={pageBtnLive} href={listHref(basePath, params, { page: page + 1 })}>
            <ChevronRight className="size-4" />
          </Link>
        ) : (
          <span aria-hidden className={pageBtnOff}>
            <ChevronRight className="size-4" />
          </span>
        )}
      </span>
    </nav>
  );
}

/** Parses common list params from Next searchParams. */
export function parseListParams(
  sp: Record<string, string | string[] | undefined>,
  opts: { sorts: string[]; defaultSort: string; defaultDir?: "asc" | "desc"; pageSize?: number },
) {
  const get = (k: string) => (Array.isArray(sp[k]) ? sp[k]?.[0] : sp[k]) as string | undefined;
  const sort = opts.sorts.includes(get("sort") ?? "") ? get("sort")! : opts.defaultSort;
  const dir = get("dir") === "asc" ? "asc" : get("dir") === "desc" ? "desc" : (opts.defaultDir ?? "desc");
  const page = Math.max(1, Math.min(10_000, Number.parseInt(get("page") ?? "1", 10) || 1));
  const q = (get("q") ?? "").trim().slice(0, 100);
  const params: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(sp)) params[k] = Array.isArray(v) ? v[0] : v;
  const size = Number(get("size"));
  const pageSize = (PAGE_SIZES as readonly number[]).includes(size) ? size : (opts.pageSize ?? 25);
  return { sort, dir: dir as "asc" | "desc", page, pageSize, q, params, get };
}

