"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  ShoppingCart,
  Sun,
  ChefHat,
  Sparkles,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { NAV, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/cn";

type ShellProps = {
  children: ReactNode;
  user: { name: string; email: string; isOwner: boolean };
  permissions: string[];
  businessName: string;
  unreadNotifications: number;
  logoutAction: () => Promise<void>;
  demoDataPresent: boolean;
};

function visible(item: NavItem, perms: Set<string>, isOwner: boolean) {
  return isOwner || !item.permission || perms.has(item.permission);
}

export function AppShell({ children, user, permissions, businessName, unreadNotifications, logoutAction, demoDataPresent }: ShellProps) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const perms = useMemo(() => new Set(permissions), [permissions]);

  const groups = useMemo(() => {
    return NAV.map((g) => ({
      ...g,
      items: g.items.filter((i) => visible(i, perms, user.isOwner)),
    })).filter((g) => g.items.length);
  }, [perms, user.isOwner]);

  // Collapsible groups state - default open for active group or first 3 groups
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of NAV) initial[g.label] = true;
    return initial;
  });

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  useEffect(() => {
    const t = setTimeout(() => setDrawer(false), 0);
    return () => clearTimeout(t);
  }, [pathname]);

  // Load saved sidebar collapsed state on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("ft_nav_collapsed");
      if (saved !== null) setCollapsed(saved === "true");
    } catch {}
  }, []);

  const handleToggleCollapse = () => {
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem("ft_nav_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isActive = (href: string) => {
    const path = href.split("?")[0];
    return pathname === path || (path !== "/" && pathname.startsWith(`${path}/`));
  };

  // Breadcrumbs generator
  const breadcrumbs = useMemo(() => {
    const parts = pathname.split("/").filter(Boolean);
    if (!parts.length || (parts.length === 1 && parts[0] === "dashboard")) return null;

    const crumbs: { label: string; href: string }[] = [{ label: "Home", href: "/dashboard" }];
    let current = "";
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      current += `/${part}`;
      // Map known paths to human labels
      let label = part.charAt(0).toUpperCase() + part.slice(1).replace(/-/g, " ");
      if (part === "pos") label = "Live POS";
      else if (part === "kitchen") label = "Kitchen KDS";
      else if (part === "cash") label = "Cash Drawer";
      crumbs.push({ label, href: current });
    }
    return crumbs;
  }, [pathname]);

  const nav = (isCollapsedRail: boolean) => (
    <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 pb-6 pt-2 space-y-4">
      {groups.map((g) => {
        const isOpen = openGroups[g.label] ?? true;
        const hasActiveChild = g.items.some((i) => isActive(i.href));

        return (
          <div key={g.label} className="first:mt-0">
            {!isCollapsedRail ? (
              <button
                type="button"
                onClick={() => toggleGroup(g.label)}
                className="group flex w-full items-center justify-between px-2.5 py-1 text-left text-[10px] font-semibold tracking-wider text-white/35 uppercase transition-colors hover:text-white"
                aria-expanded={isOpen}
              >
                <span className="font-mono tracking-widest">{g.label}</span>
                <ChevronDown className={cn("size-3 text-white/30 transition-transform duration-200 group-hover:text-white", !isOpen && "-rotate-90")} />
              </button>
            ) : (
              <div className="mx-auto my-2.5 h-px w-6 bg-white/10" />
            )}

            {(isCollapsedRail || isOpen || hasActiveChild) && (
              <ul className="mt-1 space-y-0.5">
                {g.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);

                  return (
                    <li key={item.href + item.label} className="relative group">
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        title={isCollapsedRail ? item.label : undefined}
                        className={cn(
                          "relative flex items-center rounded-xl text-xs font-medium transition-all duration-150",
                          isCollapsedRail
                            ? "justify-center p-2.5 text-white/55 hover:bg-white/[0.06] hover:text-white"
                            : "gap-3 px-3 py-2.5 text-white/60 hover:bg-white/[0.06] hover:text-white hover:translate-x-0.5",
                          active && "bg-lime-300/[0.08] text-lime-300 font-semibold",
                          active && !isCollapsedRail && "before:absolute before:-left-3 before:top-1.5 before:bottom-1.5 before:w-1 before:rounded-r-full before:bg-lime-300 before:shadow-[0_0_12px_rgba(190,242,100,0.7)]",
                        )}
                      >
                        <Icon className={cn("shrink-0 transition-transform duration-150 group-hover:scale-110", isCollapsedRail ? "size-5" : "size-4", active ? "text-lime-300" : "text-white/45")} aria-hidden />
                        {!isCollapsedRail && <span className="truncate">{item.label}</span>}
                      </Link>

                      {/* Tooltip in collapsed rail mode */}
                      {isCollapsedRail ? (
                        <div className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 hidden -translate-y-1/2 rounded-lg bg-[#0d0d0d] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shadow-2xl ring-1 ring-white/15 group-hover:block">
                          {item.label}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );

  const brand = (isCollapsedRail: boolean) => (
    <div className={cn("flex h-16 items-center border-b border-white/[0.06]", isCollapsedRail ? "justify-center px-2" : "gap-3 px-4")}>
      <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-lime-300 text-sm font-bold text-[#141414] shadow-[0_0_24px_-6px_rgba(190,242,100,0.8)]">
        <span className="font-display text-base font-extrabold">{businessName.slice(0, 1).toUpperCase()}</span>
        <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-400 ring-2 ring-[#141414]" />
      </div>
      {!isCollapsedRail && (
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-bold tracking-tight text-white">{businessName}</p>
          <div className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <p className="text-[11px] font-medium text-white/45 tracking-wide">Food Truck Active</p>
          </div>
        </div>
      )}
    </div>
  );

  const sidebarUser = (isCollapsedRail: boolean) => (
    <Link
      href="/account"
      title={isCollapsedRail ? user.name : undefined}
      className={cn("mx-3 mb-3 flex items-center gap-3 rounded-2xl bg-white/[0.04] ring-1 ring-white/[0.06] transition-colors hover:bg-white/[0.08]", isCollapsedRail ? "justify-center p-2" : "p-2.5")}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-lime-200 to-lime-400 text-sm font-bold text-[#141414]">
        {user.name.slice(0, 1).toUpperCase()}
      </span>
      {!isCollapsedRail ? (
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-white">{user.name}</span>
          <span className="block truncate text-[11px] text-white/45">{user.isOwner ? "Owner" : "Staff"}</span>
        </span>
      ) : null}
    </Link>
  );
  const firstName = user.name.split(" ")[0];

  return (
    <div className={cn("theme-vault min-h-dvh transition-all duration-300 ease-out", collapsed ? "lg:pl-18" : "lg:pl-64")}>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-white/5 bg-[#141414] transition-all duration-300 ease-out lg:flex",
          collapsed ? "w-18" : "w-64",
        )}
      >
        {brand(collapsed)}
        {nav(collapsed)}
        {sidebarUser(collapsed)}

        {/* Sidebar Collapse / Expand Footer Button */}
        <div className="border-t border-white/[0.06] p-2">
          <button
            type="button"
            onClick={handleToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "flex w-full items-center rounded-lg p-2 text-xs text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white",
              collapsed ? "justify-center" : "gap-2.5",
            )}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && <span>Collapse Sidebar</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawer ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation drawer">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[#141414] shadow-2xl pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
            <div className="flex items-center justify-between pr-3">
              {brand(false)}
              <button
                aria-label="Close menu"
                className="rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white"
                onClick={() => setDrawer(false)}
              >
                <X className="size-5" />
              </button>
            </div>
            {nav(false)}
            {sidebarUser(false)}
          </aside>
        </div>
      ) : null}

      {/* Global Sticky Top Navigation */}
      <header className="sticky top-0 z-20 flex h-16 items-center gap-2 sm:gap-3 border-b border-line bg-surface/90 backdrop-blur-md shadow-sm">
        <button
          aria-label="Open navigation menu"
          className="-ml-1 rounded-lg p-2 text-muted hover:bg-canvas hover:text-ink lg:hidden shrink-0"
          onClick={() => setDrawer(true)}
        >
          <Menu className="size-5" />
        </button>

        {pathname === "/dashboard" ? (
          <p className="hidden items-center gap-2 text-xl font-bold tracking-tight text-ink sm:flex font-[family-name:var(--font-display)]">
            <Sun className="size-6 text-amber-400 [animation:spin_14s_linear_infinite]" aria-hidden />
            Hello {firstName} <span aria-hidden>👋</span>
          </p>
        ) : null}

        {/* Breadcrumb Path on large screens */}
        {breadcrumbs && pathname !== "/dashboard" && (
          <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-xs text-muted xl:flex">
            {breadcrumbs.map((crumb, idx) => (
              <div key={crumb.href} className="flex items-center gap-1.5">
                {idx > 0 && <ChevronRight className="size-3 text-muted/60" />}
                {idx === breadcrumbs.length - 1 ? (
                  <span className="font-semibold text-ink">{crumb.label}</span>
                ) : (
                  <Link href={crumb.href} className="hover:text-brand-700 hover:underline">
                    {crumb.label}
                  </Link>
                )}
              </div>
            ))}
          </nav>
        )}

        {/* Global Search / Command Palette Bar */}
        <button
          onClick={() => setPaletteOpen(true)}
          className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-canvas px-4 text-xs sm:text-sm text-muted transition-colors hover:border-lime-400 hover:bg-white sm:max-w-md md:ml-auto"
        >
          <Search className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="truncate">
            <span className="inline min-[480px]:hidden">Search…</span>
            <span className="hidden min-[480px]:inline">Search orders, items, staff…</span>
          </span>
          <kbd className="ml-auto hidden rounded-md border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted sm:inline shadow-2xs">
            Ctrl K
          </kbd>
        </button>

        {/* Fast Action Shortcuts */}
        <div className="hidden items-center gap-1.5 sm:flex">
          <Link
            href="/pos"
            className="flex items-center gap-1.5 rounded-full bg-[#151515] px-3 py-1.5 text-xs font-semibold text-white transition-all hover:bg-black"
          >
            <ShoppingCart className="size-3.5 text-lime-300" />
            <span>POS</span>
          </Link>
          <Link
            href="/kitchen"
            className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-all hover:bg-lime-50 hover:border-lime-300"
          >
            <ChefHat className="size-3.5 text-muted" />
            <span>KDS</span>
          </Link>
          <Link
            href="/orders"
            className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-all hover:bg-lime-50 hover:border-lime-300"
          >
            <Receipt className="size-3.5 text-muted" />
            <span>Orders</span>
          </Link>
        </div>

        {/* Notifications and User Profile */}
        <div className="ml-auto flex items-center gap-1.5">
          <Link
            href="/notifications"
            aria-label={`Notifications (${unreadNotifications} unread)`}
            className="relative rounded-xl p-2 text-muted transition-colors hover:bg-canvas hover:text-ink"
          >
            <Bell className="size-5" />
            {unreadNotifications > 0 ? (
              <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white shadow-xs">
                {unreadNotifications > 99 ? "99+" : unreadNotifications}
              </span>
            ) : null}
          </Link>

          <UserMenu user={user} logoutAction={logoutAction} />
        </div>
      </header>

      {/* Demo Data Disclaimer Banner */}
      {demoDataPresent ? (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900 sm:px-6">
          Demo records exist in this database for testing. Reports exclude them by default. Remove them under{" "}
          <Link className="font-semibold underline" href="/data">
            Import &amp; Export
          </Link>
          .
        </div>
      ) : null}

      <main className="mx-auto w-full max-w-[1600px] 2xl:max-w-[1800px] px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">{children}</main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={groups.flatMap((g) => g.items)} />
    </div>
  );
}

function UserMenu({ user, logoutAction }: { user: ShellProps["user"]; logoutAction: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-xl p-1.5 transition-colors hover:bg-canvas"
      >
        <span className="grid size-8 place-items-center rounded-full bg-lime-300 text-sm font-semibold text-[#151515]">
          {user.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden text-sm font-medium text-ink sm:inline">{user.name}</span>
        <ChevronDown className="hidden size-4 text-muted sm:inline" />
      </button>

      {open ? (
        <div role="menu" className="absolute right-0 mt-2 w-64 rounded-2xl border border-line bg-surface p-1.5 shadow-xl ring-1 ring-black/5 z-50">
          <div className="border-b border-line px-3.5 py-2.5">
            <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
            <span className="mt-1 inline-block rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-800">
              {user.isOwner ? "Owner / Super Admin" : "Crew Staff"}
            </span>
          </div>

          <div className="py-1">
            <Link
              role="menuitem"
              href="/pos"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink hover:bg-canvas"
              onClick={() => setOpen(false)}
            >
              <ShoppingCart className="size-4 text-brand-600" /> Open Live POS
            </Link>
            <Link
              role="menuitem"
              href="/kitchen"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink hover:bg-canvas"
              onClick={() => setOpen(false)}
            >
              <ChefHat className="size-4 text-accent-500" /> Kitchen KDS Display
            </Link>
            <Link
              role="menuitem"
              href="/finance/cash"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink hover:bg-canvas"
              onClick={() => setOpen(false)}
            >
              <Wallet className="size-4 text-emerald-600" /> Cash Drawer & Shift
            </Link>
            <Link
              role="menuitem"
              href="/account"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink hover:bg-canvas"
              onClick={() => setOpen(false)}
            >
              <UserRound className="size-4 text-muted" /> Account & Security
            </Link>
          </div>

          <div className="border-t border-line pt-1">
            <form action={logoutAction}>
              <button
                role="menuitem"
                type="submit"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <LogOut className="size-4" /> Sign out
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type SearchHit = { type: string; label: string; sub?: string; href: string; icon?: LucideIcon };

const QUICK_ACTIONS: SearchHit[] = [
  { type: "Quick Action", label: "Open Live POS", sub: "Take orders & bill customers", href: "/pos", icon: ShoppingCart },
  { type: "Quick Action", label: "Open Kitchen KDS", sub: "Live preparation display", href: "/kitchen", icon: ChefHat },
  { type: "Quick Action", label: "View Live Orders", sub: "Active customer tickets", href: "/orders", icon: Receipt },
  { type: "Quick Action", label: "Cash Drawer & Close", sub: "Shift float & closing count", href: "/finance/cash", icon: Wallet },
];

function CommandPalette({ open, onClose, items }: { open: boolean; onClose: () => void; items: NavItem[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => {
        setQ("");
        setHits([]);
        setCursor(0);
        inputRef.current?.focus();
      }, 0);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    if (!open || q.trim().length < 2) {
      const t = setTimeout(() => setHits([]), 0);
      return () => clearTimeout(t);
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d: { results: SearchHit[] }) => setHits(d.results))
        .catch(() => {});
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, open]);

  if (!open) return null;
  const needle = q.trim().toLowerCase();

  const navHits: SearchHit[] = items
    .filter((i) => !needle || i.label.toLowerCase().includes(needle) || i.keywords?.includes(needle))
    .slice(0, 8)
    .map((i) => ({ type: "Navigation", label: i.label, href: i.href, icon: i.icon }));

  const all = needle ? [...hits, ...navHits] : [...QUICK_ACTIONS, ...navHits.slice(0, 5)];

  const go = (h: SearchHit) => {
    onClose();
    router.push(h.href);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[10vh] backdrop-blur-xs" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global search command palette"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl ft-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-5 text-muted" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setCursor((c) => Math.min(all.length - 1, c + 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setCursor((c) => Math.max(0, c - 1));
              }
              if (e.key === "Enter" && all[cursor]) {
                e.preventDefault();
                go(all[cursor]);
              }
            }}
            placeholder="Search orders, dishes, ingredients, customers, staff…"
            className="h-14 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted/70"
            aria-label="Search across application"
          />
          <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs text-muted">ESC</span>
        </div>

        <ul className="max-h-[55vh] overflow-y-auto p-2" role="listbox">
          {all.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-muted">No matching records found.</li>
          ) : null}

          {all.map((h, i) => {
            const Icon = h.icon ?? Sparkles;
            const isSelected = i === cursor;

            return (
              <li key={`${h.type}-${h.href}-${i}`} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => go(h)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors",
                    isSelected ? "bg-brand-50 text-brand-900" : "text-ink hover:bg-canvas",
                  )}
                >
                  <div
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg",
                      isSelected ? "bg-brand-600 text-white" : "bg-canvas text-muted",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{h.label}</p>
                    {h.sub ? <p className="truncate text-xs text-muted">{h.sub}</p> : null}
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
                      h.type === "Quick Action"
                        ? "bg-amber-100 text-amber-800"
                        : h.type === "Order"
                          ? "bg-blue-100 text-blue-800"
                          : h.type === "Product"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-canvas text-muted",
                    )}
                  >
                    {h.type}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-between border-t border-line bg-canvas/60 px-4 py-2 text-xs text-muted">
          <span>
            Navigate with <kbd className="font-semibold text-ink">↑</kbd> <kbd className="font-semibold text-ink">↓</kbd>
          </span>
          <span>
            Select with <kbd className="font-semibold text-ink">↵ Enter</kbd>
          </span>
        </div>
      </div>
    </div>
  );
}
