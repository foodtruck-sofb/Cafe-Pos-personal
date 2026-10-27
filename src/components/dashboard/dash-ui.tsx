import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/cn";

/** % change vs the comparison period; null when there is nothing to compare against. */
export function pctChange(curr: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((curr - prev) / Math.abs(prev)) * 100);
}

export function TrendChip({ pct, label = "vs prior period", dark }: { pct: number | null; label?: string; dark?: boolean }) {
  if (pct === null) return <span className={cn("text-[11px]", dark ? "text-white/45" : "text-muted")}>No prior data</span>;
  const up = pct >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className="flex items-center gap-2 text-[11px]">
      <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold", up ? (dark ? "bg-lime-300/15 text-lime-300" : "bg-lime-100 text-lime-800") : "bg-rose-100 text-rose-700")}>
        {up ? "+" : ""}
        {pct}% <Icon className="size-3" aria-hidden />
      </span>
      <span className={dark ? "text-white/55" : "text-muted"}>{label}</span>
    </span>
  );
}

/** Reference-style KPI tile: icon disc, corner link, label, big value, footer. */
export function KpiTile({
  label,
  value,
  icon,
  href,
  footer,
  dark,
  danger,
  children,
  delay = 0,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  href: string;
  footer?: ReactNode;
  dark?: boolean;
  danger?: boolean;
  children?: ReactNode;
  delay?: number;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex flex-col rounded-3xl p-5 ft-slide-up transition-all duration-300 hover:-translate-y-1",
        dark
          ? "bg-[#151515] text-white shadow-[0_18px_40px_-20px_rgba(0,0,0,0.6)] hover:shadow-[0_24px_48px_-20px_rgba(0,0,0,0.7)]"
          : "bg-surface text-ink ring-1 ring-line hover:shadow-[0_18px_40px_-24px_rgba(17,26,21,0.35)]",
      )}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between">
        <span
          className={cn(
            "grid size-11 place-items-center rounded-full transition-transform duration-500 group-hover:rotate-[-10deg] group-hover:scale-110",
            danger ? "bg-rose-100 text-rose-600" : dark ? "bg-white/10 text-lime-300" : "bg-lime-200 text-[#151515] shadow-[0_0_0_6px_rgba(217,249,157,0.35)]",
          )}
        >
          {icon}
        </span>
        <span
          className={cn(
            "grid size-8 place-items-center rounded-full ring-1 transition-all duration-300 group-hover:rotate-45",
            dark ? "ring-white/20 text-white/70 group-hover:bg-lime-300 group-hover:text-[#151515]" : "ring-line text-muted group-hover:bg-[#151515] group-hover:text-white",
          )}
          aria-hidden
        >
          <ArrowUpRight className="size-4" />
        </span>
      </div>
      <p className={cn("mt-5 text-sm font-medium", dark ? "text-white/70" : "text-ink-secondary")}>{label}</p>
      <p className="mt-1 text-[1.65rem] leading-tight font-bold tracking-tight tabular font-[family-name:var(--font-display)]">{value}</p>
      {children}
      {footer ? <div className="mt-3">{footer}</div> : null}
    </Link>
  );
}

export function Panel({
  title,
  action,
  children,
  className,
  delay = 0,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-3xl bg-surface p-5 ring-1 ring-line ft-slide-up", className)} style={{ animationDelay: `${delay}ms` }}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold tracking-tight text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-ink ring-1 ring-line transition hover:bg-[#151515] hover:text-white hover:ring-[#151515]">
      {children} <ArrowUpRight className="size-3.5" aria-hidden />
    </Link>
  );
}

/** Lime progress bar that fills on load. */
export function Meter({ value, max = 100, tone = "lime", className }: { value: number; max?: number; tone?: "lime" | "rose" | "amber"; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / (max || 1)) * 100));
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-canvas-alt", className)} role="presentation">
      <div
        className={cn("h-full origin-left rounded-full ft-meter", tone === "lime" ? "bg-gradient-to-r from-lime-300 to-lime-400" : tone === "rose" ? "bg-rose-500" : "bg-amber-400")}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** SVG ring: share of `value` out of `max`, coloured by tone. */
export function Donut({ value, max = 100, tone, size = 132, children }: { value: number; max?: number; tone: "lime" | "amber" | "rose"; size?: number; children?: ReactNode }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / (max || 1)));
  const color = tone === "lime" ? "#a3e635" : tone === "amber" ? "#fbbf24" : "#f43f5e";
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" stroke="#eef0ea" strokeWidth="14" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="ft-donut"
          style={{ ["--ft-donut-from" as string]: `${c}` }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
