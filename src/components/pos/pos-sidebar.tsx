"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LifeBuoy, Truck } from "lucide-react";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/cn";

/** Modules a till operator reaches from the POS, in display order. */
const POS_LINKS = ["/dashboard", "/pos", "/orders", "/kitchen", "/finance/cash", "/customers", "/reports", "/settings"];
const SHORT_LABEL: Record<string, string> = {
  "/pos": "Sales",
  "/orders": "Orders",
  "/kitchen": "Kitchen",
  "/finance/cash": "Cash drawer",
  "/customers": "Customers",
  "/reports": "Reports",
  "/settings": "Settings",
};

/** Teal POS navigation rail (desktop only). `permissions` null = owner (sees everything). */
export function PosSidebar({ permissions, userName }: { permissions: string[] | null; userName: string }) {
  const pathname = usePathname();
  const all = NAV.flatMap((g) => g.items);
  const items = POS_LINKS.map((href) => all.find((i) => i.href === href)).filter(
    (i): i is (typeof all)[number] => !!i && (!permissions || !i.permission || permissions.includes(i.permission)),
  );
  const initials = userName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <aside className="pos-sidebar hidden lg:flex w-[220px] xl:w-[236px] shrink-0 flex-col px-3 py-5 text-white ft-fade-in" aria-label="POS navigation">
      <Link href="/dashboard" className="mb-7 flex items-center gap-2.5 px-2.5">
        <span className="grid size-9 place-items-center rounded-xl bg-lime-300 text-[#151515] shadow-[0_0_24px_-6px_rgba(190,242,100,0.8)]">
          <Truck className="size-5" aria-hidden />
        </span>
        <span className="text-lg font-semibold tracking-tight">Truck POS</span>
      </Link>

      <nav className="pos-nav-in flex flex-col gap-1">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
                active ? "bg-lime-300 text-[#151515] font-semibold shadow-[0_0_24px_-8px_rgba(190,242,100,0.8)]" : "text-white/60 hover:bg-white/[0.06] hover:text-white hover:translate-x-0.5",
              )}
            >
              <Icon className={cn("size-[18px] transition-transform duration-300 group-hover:scale-110", active ? "text-[#151515]" : "text-white/45")} aria-hidden />
              {SHORT_LABEL[item.href] ?? item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2.5">
        <Link href="/help" className="flex items-center gap-3 rounded-xl bg-white/12 px-3 py-3 ring-1 ring-white/20 transition hover:bg-white/18">
          <LifeBuoy className="size-5 text-white/90" aria-hidden />
          <span className="leading-tight">
            <span className="block text-sm font-semibold">Need help?</span>
            <span className="block text-xs text-white/75">Help centre</span>
          </span>
        </Link>
        <Link href="/account" className="flex items-center gap-3 rounded-xl bg-white/12 px-3 py-2.5 ring-1 ring-white/20 transition hover:bg-white/18">
          <span className="grid size-9 place-items-center rounded-full bg-white text-sm font-bold text-brand-700">{initials || "?"}</span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold">{userName}</span>
            <span className="block text-xs text-white/75">My account</span>
          </span>
        </Link>
      </div>
    </aside>
  );
}
