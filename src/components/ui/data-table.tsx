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
  const align = (a?: Column<T>["align"]) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");

  return (
    <>
      {/* Desktop / tablet */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            <tr className="border-b border-line bg-canvas/50">
              {columns.map((c) => {
                const active = state?.sort === c.sortKey;
                const nextDir = active && state?.dir === "asc" ? "desc" : "asc";
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (state?.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn(
                      "px-4 py-3 text-[11px] font-semibold tracking-wider whitespace-nowrap text-muted uppercase",
                      align(c.align),
                      c.className,
                    )}
                  >
                    {c.sortKey && basePath ? (
                      <Link
                        href={listHref(basePath, params, { sort: c.sortKey, dir: nextDir, page: undefined })}
                        className="inline-flex items-center gap-1.5 hover:text-brand-900 transition-colors"
                      >
                        {c.header}
                        {active ? (
                          state?.dir === "asc" ? (
                            <ArrowUp className="size-3 text-brand-700" />
                          ) : (
                            <ArrowDown className="size-3 text-brand-700" />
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
              <tr key={rowKey(row)} className="group transition-colors duration-150 hover:bg-brand-50/50">
                {columns.map((c, i) => (
                  <td key={c.key} className={cn("px-4 py-3.5 align-middle", align(c.align), c.className)}>
                    {rowHref && i === 0 ? (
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
          const rest = columns.filter((c) => c !== title && c.mobile !== "hide");
          const inner = (
            <div className="space-y-2 px-4 py-3.5">
              <div className="font-semibold text-sm text-ink">{title.cell(row)}</div>
              <dl className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                {rest.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-muted/80 text-[11px] font-medium uppercase tracking-wider">{c.header}</dt>
                    <dd className="truncate text-ink font-medium mt-0.5">{c.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          );
          return (
            <li key={rowKey(row)} className="transition-colors active:bg-brand-50/70">
              {rowHref ? (
                <Link href={rowHref(row)} className="block">
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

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
      <span className="flex items-center gap-1.5">
        {page > 1 ? (
          <Link
            aria-label="Previous page"
            className="rounded-lg p-1.5 text-muted hover:bg-canvas hover:text-ink transition-colors border border-line"
            href={listHref(basePath, params, { page: page - 1 })}
          >
            <ChevronLeft className="size-4" />
          </Link>
        ) : null}
        <span className="tabular px-2.5 py-1 rounded-md bg-canvas font-semibold text-ink text-xs border border-line-subtle">
          {page} / {pages}
        </span>
        {page < pages ? (
          <Link
            aria-label="Next page"
            className="rounded-lg p-1.5 text-muted hover:bg-canvas hover:text-ink transition-colors border border-line"
            href={listHref(basePath, params, { page: page + 1 })}
          >
            <ChevronRight className="size-4" />
          </Link>
        ) : null}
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
  return { sort, dir: dir as "asc" | "desc", page, pageSize: opts.pageSize ?? 25, q, params, get };
}

