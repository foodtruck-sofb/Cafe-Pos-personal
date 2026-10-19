"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ReceiptText, Wallet, ShoppingBasket, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** Today vs yesterday: [today, yesterday]. Money in paise. */
export type PosKpis = {
  netSales: [number, number];
  orders: [number, number];
  customers: [number, number];
  aov: [number, number];
};

/** Eases a number from its previous value to `value` over ~700ms. */
function useCountUp(value: number) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const begin = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(begin + (value - begin) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}

function Change({ now, prev }: { now: number; prev: number }) {
  if (!prev) return <span className="text-muted">—<span className="hidden sm:inline"> no sales yesterday</span></span>;
  const pct = ((now - prev) / prev) * 100;
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="text-muted">
      <span className={cn("inline-flex items-center font-semibold", up ? "text-lime-700" : "text-rose-600")}>
        <Icon className="size-3.5" aria-hidden />
        {Math.abs(pct).toFixed(1)}%
      </span>
      <span className="hidden sm:inline"> from yesterday</span>
    </span>
  );
}

function KpiCard({ label, icon: Icon, now, prev, format }: { label: string; icon: LucideIcon; now: number; prev: number; format: (n: number) => string }) {
  const shown = useCountUp(now);
  return (
    <div className="pos-card pos-kpi flex items-start gap-3 p-3.5 sm:p-4">
      <span className="pos-kpi-icon grid size-9 sm:size-11 shrink-0 place-items-center rounded-full bg-lime-200 text-[#151515] shadow-[0_0_0_6px_rgba(217,249,157,0.35)]">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="tabular mt-0.5 truncate text-lg sm:text-2xl font-bold text-ink">{format(shown)}</p>
        <p className="mt-1 text-[11px] sm:text-xs">
          <Change now={now} prev={prev} />
        </p>
      </div>
    </div>
  );
}

export function PosKpiRow({ kpis, fmt }: { kpis: PosKpis | null; fmt: (paise: number) => string }) {
  if (!kpis) return null;
  const count = (n: number) => n.toLocaleString("en-IN");
  return (
    <section aria-label="Today's sales" className="ft-reveal grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3">
      <KpiCard label="Net sales today" icon={Wallet} now={kpis.netSales[0]} prev={kpis.netSales[1]} format={fmt} />
      <KpiCard label="Orders" icon={ReceiptText} now={kpis.orders[0]} prev={kpis.orders[1]} format={count} />
      <KpiCard label="Customers" icon={Users} now={kpis.customers[0]} prev={kpis.customers[1]} format={count} />
      <KpiCard label="Avg. order value" icon={ShoppingBasket} now={kpis.aov[0]} prev={kpis.aov[1]} format={fmt} />
    </section>
  );
}
