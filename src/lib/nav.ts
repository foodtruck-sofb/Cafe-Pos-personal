import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  ChefHat,
  ClipboardCheck,
  ClipboardList,
  CookingPot,
  DatabaseBackup,
  FileDown,
  HandCoins,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  Monitor,
  MonitorPlay,
  Plug,
  QrCode,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Tablet,
  Tag,
  Ticket,
  Truck,
  Users,
  UserRound,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/server/auth/permissions";

export type NavItem = { label: string; href: string; icon: LucideIcon; permission?: Permission; keywords?: string };
export type NavGroup = { label: string; items: NavItem[] };

/** The 30 owner/admin modules, grouped logically for operational clarity. */
export const NAV: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, permission: "dashboard.view", keywords: "overview metrics sales kpis analytics" },
    ],
  },
  {
    label: "Daily Operations",
    items: [
      { label: "Live POS", href: "/pos", icon: ShoppingCart, permission: "pos.operate", keywords: "billing checkout cash register counter" },
      { label: "Live Orders", href: "/orders", icon: Receipt, permission: "orders.view", keywords: "tickets status fulfillment customer" },
      { label: "Kitchen KDS", href: "/kitchen", icon: ChefHat, permission: "kitchen.operate", keywords: "cook line preparation display orders" },
      { label: "Cash & Daily Close", href: "/finance/cash", icon: Wallet, permission: "cash.manage", keywords: "drawer float shift closing reconciliation count" },
      { label: "Checklists & Safety", href: "/safety", icon: ClipboardCheck, permission: "checklists.operate", keywords: "opening closing temperature food hygiene log" },
    ],
  },
  {
    label: "Menu & Inventory",
    items: [
      { label: "Menu & Products", href: "/menu", icon: UtensilsCrossed, permission: "menu.view", keywords: "catalog dishes items categories modifiers variants" },
      { label: "Multi-Channel Pricing", href: "/pricing", icon: Tag, permission: "pricing.manage", keywords: "channel markup swiggy zomato uber price matrix" },
      { label: "Inventory & Stock", href: "/inventory", icon: Boxes, permission: "inventory.view", keywords: "stock ingredients packaging levels waste on hand" },
      { label: "Recipes & Costing", href: "/recipes", icon: CookingPot, permission: "recipes.manage", keywords: "recipe food cost portion margins cogs" },
      { label: "Purchasing & GRN", href: "/purchasing", icon: ClipboardList, permission: "purchasing.manage", keywords: "purchase order receiving invoice stock in" },
      { label: "Suppliers", href: "/suppliers", icon: Truck, permission: "suppliers.manage", keywords: "vendors contacts terms lead time ingredients" },
    ],
  },
  {
    label: "Money & Reports",
    items: [
      { label: "Finance & Expenses", href: "/finance", icon: HandCoins, permission: "finance.view", keywords: "accounting expenses bills fuel maintenance wages pnl" },
      { label: "Sales & Settlements", href: "/sales", icon: Wallet, permission: "settlements.manage", keywords: "reconciliation payout platform deductions upi cash" },
      { label: "Reports & Analytics", href: "/reports", icon: BarChart3, permission: "reports.view", keywords: "sales profit trends hourly item analysis tax" },
    ],
  },
  {
    label: "People & Locations",
    items: [
      { label: "Locations & Pitches", href: "/locations", icon: MapPin, permission: "locations.manage", keywords: "food truck pitch spot events catering calendar" },
      { label: "Staff & Attendance", href: "/staff", icon: Users, permission: "staff.view", keywords: "crew clock in shifts hours wages staff" },
      { label: "Customers & Loyalty", href: "/customers", icon: UserRound, permission: "customers.view", keywords: "guest points phone order history loyalty" },
      { label: "Customer Reviews", href: "/reviews", icon: Star, permission: "customers.view", keywords: "reviews ratings feedback testimonials google trust" },
      { label: "Support Tickets", href: "/support", icon: LifeBuoy, permission: "customers.view", keywords: "help tickets issues complaints customer support" },
      { label: "Promotions & Coupons", href: "/promotions", icon: Ticket, permission: "promotions.manage", keywords: "discounts vouchers offers campaign promo" },
    ],
  },
  {
    label: "Channels & Integrations",
    items: [
      { label: "Delivery Integrations", href: "/integrations", icon: Plug, permission: "integrations.manage", keywords: "swiggy zomato aggregator sync online order api" },
      { label: "Self-Service Kiosks", href: "/devices?tab=kiosks", icon: Tablet, permission: "devices.manage", keywords: "customer kiosk terminal self order tablet" },
      { label: "Kiosk Studio", href: "/kiosk-studio", icon: MonitorPlay, permission: "kiosk.content", keywords: "kiosk content campaigns banners media playlist attract theme publish" },
      { label: "Website Studio", href: "/website-studio", icon: Monitor, permission: "website.manage", keywords: "customer website cms pages sections meal passes loyalty branding" },
      { label: "Festive & Visual Effects", href: "/festive", icon: Sparkles, permission: "website.manage", keywords: "festive diwali eid christmas holi animations gif video banners effects" },
      { label: "Push Marketing & PWA", href: "/push-campaigns", icon: Bell, permission: "promotions.manage", keywords: "pwa push notifications marketing campaigns vapid subscribers" },
      { label: "QR Table/Counter Ordering", href: "/devices?tab=qr", icon: QrCode, permission: "devices.manage", keywords: "qr code contactless table mobile menu" },
      { label: "Devices & Printers", href: "/devices", icon: Monitor, permission: "devices.manage", keywords: "thermal printer kitchen receipt pos hardware" },
      { label: "Notifications", href: "/notifications", icon: Bell, keywords: "alerts stock stockout system unread" },
    ],
  },
  {
    label: "Administration",
    items: [
      { label: "Business Settings", href: "/settings", icon: Settings, permission: "settings.manage", keywords: "tax gst receipt branding truck details preferences" },
      { label: "Users & Permissions", href: "/users", icon: ShieldCheck, permission: "users.manage", keywords: "roles access security staff accounts pin" },
      { label: "Audit Trails", href: "/audit", icon: ScrollText, permission: "audit.view", keywords: "activity log security compliance changes" },
      { label: "Data Import & Export", href: "/data", icon: FileDown, permission: "data.export", keywords: "csv backup demo records data transfer" },
      { label: "Backup & Recovery", href: "/backup", icon: DatabaseBackup, permission: "backup.manage", keywords: "database snapshot restore storage safe" },
      { label: "System Health", href: "/system", icon: Activity, permission: "system.view", keywords: "diagnostics database status pglite storage latency" },
      { label: "Help & SOP Docs", href: "/help", icon: BookOpen, keywords: "user manual operating guide documentation support" },
    ],
  },
];

/** Staff without dashboard access land on their primary tool. */
export function homeFor(perms: ReadonlySet<string>, isOwner: boolean): string {
  if (isOwner || perms.has("dashboard.view")) return "/dashboard";
  if (perms.has("pos.operate")) return "/pos";
  if (perms.has("kitchen.operate")) return "/kitchen";
  if (perms.has("inventory.view")) return "/inventory";
  return "/account";
}

