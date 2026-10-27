import Link from "next/link";
import { isValidElement, type ReactNode } from "react";
import { cn } from "@/lib/cn";
export { Badge, type BadgeTone, type BadgeVariant, type BadgeProps } from "./badge";

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-3xl bg-surface ring-1 ring-line ft-slide-up transition-shadow duration-300",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 pb-1 sm:px-5 sm:pt-5">
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-bold tracking-tight text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-xs text-muted leading-relaxed">{description}</p> : null}
      </div>
      {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("px-4 py-3.5 sm:px-5 sm:py-4", className)}>{children}</div>;
}

export type Crumb = { label: string; href?: string };

export function PageHeader({
  title,
  description,
  actions,
  crumbs,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  crumbs?: Crumb[];
}) {
  return (
    <header className="mb-6">
      {crumbs?.length ? (
        <nav aria-label="Breadcrumb" className="mb-2 text-xs text-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            {crumbs.map((c, i) => (
              <li key={i} className="flex items-center gap-1.5">
                {i > 0 ? <span aria-hidden className="text-muted/40">/</span> : null}
                {c.href ? (
                  <Link href={c.href} className="hover:text-brand-800 transition-colors">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="font-medium text-ink">
                    {c.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 max-w-full">
          <h1 className="text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-ink break-words font-[family-name:var(--font-display)]">
            {title}
          </h1>
          {description ? <p className="mt-1 max-w-3xl text-sm text-muted leading-relaxed">{description}</p> : null}
        </div>
        {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon ? <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700 shadow-2xs">{icon}</div> : null}
      <p className="text-base font-semibold text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-md text-xs sm:text-sm text-muted leading-relaxed">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Notice({ tone = "amber", title, children }: { tone?: "amber" | "blue" | "red" | "green"; title?: ReactNode; children?: ReactNode }) {
  const styles = {
    amber: "border-amber-200/90 bg-amber-50/80 text-amber-900 shadow-2xs",
    blue: "border-sky-200/90 bg-sky-50/80 text-sky-900 shadow-2xs",
    red: "border-rose-200/90 bg-rose-50/80 text-rose-900 shadow-2xs",
    green: "border-lime-200/90 bg-lime-50/80 text-lime-900 shadow-2xs",
  }[tone];
  return (
    <div className={cn("rounded-xl border px-4 py-3 text-sm", styles)} role={tone === "red" ? "alert" : "status"}>
      {title ? <p className="font-semibold tracking-tight">{title}</p> : null}
      {children ? <div className={title ? "mt-1 text-xs sm:text-sm leading-relaxed" : "text-xs sm:text-sm leading-relaxed"}>{children}</div> : null}
    </div>
  );
}

export type StatCardTone = "default" | "warn" | "bad" | "good";
export type StatCardIconTone = "brand" | "emerald" | "amber" | "rose" | "blue" | "purple";

export function StatCard({
  label,
  value,
  sub,
  href,
  tone,
  estimate,
  icon: Icon,
  iconTone = "brand",
  progress,
  trend,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  href?: string;
  tone?: StatCardTone;
  estimate?: boolean;
  icon?: React.ComponentType<{ className?: string }> | ReactNode;
  iconTone?: StatCardIconTone;
  progress?: {
    value: number;
    max?: number;
    target?: number;
    label?: string;
    targetLabel?: string;
    tone?: "brand" | "emerald" | "amber" | "rose" | "blue";
  };
  trend?: {
    value: string | number;
    label?: string;
    direction?: "up" | "down" | "neutral";
  };
}) {
  const iconToneStyles: Record<StatCardIconTone, string> = {
    brand: "bg-lime-200 text-brand-800 border-transparent",
    emerald: "bg-lime-50 text-lime-800 border-lime-200/60",
    amber: "bg-amber-50 text-amber-800 border-amber-200/60",
    rose: "bg-rose-50 text-rose-800 border-rose-200/60",
    blue: "bg-sky-50 text-sky-800 border-sky-200/60",
    purple: "bg-purple-50 text-purple-800 border-purple-200/60",
  };

  const progressToneStyles = {
    brand: "bg-brand-700",
    emerald: "bg-lime-600",
    amber: "bg-amber-500",
    rose: "bg-rose-600",
    blue: "bg-sky-600",
  }[progress?.tone ?? "brand"];

  const progressPct = progress
    ? Math.min(100, Math.max(0, Math.round((progress.value / (progress.max ?? 100)) * 100)))
    : 0;

  const targetPct = progress?.target
    ? Math.min(100, Math.max(0, Math.round((progress.target / (progress.max ?? 100)) * 100)))
    : null;

  const body = (
    <div className="flex h-full flex-col justify-between gap-3 p-4 sm:p-5">
      {/* Top Header Row: Label + Icon + Estimate */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-ink-secondary">
            <span>{label}</span>
            {estimate ? (
              <span
                title="Estimated from recipe costs and configured rates"
                className="rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[10px] font-normal normal-case text-muted"
              >
                est.
              </span>
            ) : null}
          </p>
        </div>

        {Icon ? (
          <div
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-full border transition-transform duration-500 group-hover:rotate-[-10deg] group-hover:scale-110",
              iconToneStyles[iconTone],
            )}
          >
            {isValidElement(Icon) ? (
              Icon
            ) : typeof Icon === "function" || (typeof Icon === "object" && Icon !== null) ? (
              (() => {
                const IconComponent = Icon as React.ComponentType<{ className?: string }>;
                return <IconComponent className="size-4" />;
              })()
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Hero Value & Trend */}
      <div className="flex flex-wrap items-baseline justify-between gap-1.5 sm:gap-2">
        <p
          className={cn(
            "tabular min-w-0 max-w-full font-display text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-ink truncate",
            tone === "bad" && "text-rose-600",
            tone === "warn" && "text-amber-600",
            tone === "good" && "text-lime-700",
          )}
        >
          {value}
        </p>

        {trend ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular",
              trend.direction === "up" && "bg-lime-50 text-lime-700 border border-lime-200/60",
              trend.direction === "down" && "bg-rose-50 text-rose-700 border border-rose-200/60",
              (!trend.direction || trend.direction === "neutral") && "bg-canvas text-muted border border-line",
            )}
          >
            {trend.direction === "up" ? "↑ " : trend.direction === "down" ? "↓ " : ""}
            {trend.value}
          </span>
        ) : null}
      </div>

      {/* Visual Progress Meter (if configured) */}
      {progress ? (
        <div className="space-y-1.5 pt-1">
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-canvas-alt border border-line-subtle">
            <div
              className={cn("h-full rounded-full transition-all duration-700 ease-out", progressToneStyles)}
              style={{ width: `${progressPct}%` }}
            />
            {targetPct !== null ? (
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-ink shadow-xs"
                style={{ left: `${targetPct}%` }}
                title={`Target: ${progress.target}%`}
              />
            ) : null}
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>{progress.label ?? `${progressPct}%`}</span>
            {progress.targetLabel ? <span>{progress.targetLabel}</span> : null}
          </div>
        </div>
      ) : null}

      {/* Subtitle / Description Note */}
      {sub ? <p className="text-xs text-muted leading-relaxed">{sub}</p> : null}
    </div>
  );

  return (
    <Card
      className={cn(
        "group relative overflow-hidden transition-all duration-200",
        href && "hover:shadow-[0_18px_40px_-24px_rgba(17,17,17,0.35)] hover:-translate-y-1 cursor-pointer",
      )}
    >
      {href ? (
        <Link href={href} className="block h-full rounded-3xl">
          {body}
        </Link>
      ) : (
        body
      )}
    </Card>
  );
}

export function TabNav({ tabs }: { tabs: { href: string; label: string; active: boolean; count?: number }[] }) {
  return (
    <nav aria-label="Sections" className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-canvas-alt/70 p-1 scrollbar-hide">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "shrink-0 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors",
            t.active
              ? "bg-brand-800 text-white font-semibold"
              : "text-muted hover:bg-surface hover:text-ink",
          )}
        >
          {t.label}
          {t.count !== undefined ? (
            <span className={cn("ml-1.5 rounded-full px-2 py-0.5 text-xs font-semibold", t.active ? "bg-lime-300 text-brand-800" : "bg-canvas text-muted")}>
              {t.count}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

export function DescriptionList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.label} className="rounded-xl border border-line-subtle bg-canvas-alt/30 p-3">
          <dt className="text-xs font-semibold tracking-wider text-muted uppercase">{it.label}</dt>
          <dd className="mt-1 text-sm font-medium text-ink">{it.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

