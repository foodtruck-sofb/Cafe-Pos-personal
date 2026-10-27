"use client";

import { usePathname } from "next/navigation";
import { TabNav } from "@/components/ui/layout";

const TABS = [
  { href: "/kiosk-studio", label: "Overview" },
  { href: "/kiosk-studio/screens", label: "Screens" },
  { href: "/kiosk-studio/media", label: "Media" },
  { href: "/kiosk-studio/campaigns", label: "Campaigns" },
  { href: "/kiosk-studio/playlist", label: "Attract playlist" },
  { href: "/kiosk-studio/display", label: "Menu display" },
  { href: "/kiosk-studio/theme", label: "Theme & behavior" },
  { href: "/kiosk-studio/publish", label: "Preview & publish" },
];

export function StudioTabs() {
  const pathname = usePathname();
  return <TabNav tabs={TABS.map((t) => ({ ...t, active: pathname === t.href }))} />;
}
