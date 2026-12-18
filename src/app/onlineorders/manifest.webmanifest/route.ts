import { NextResponse } from "next/server";
import { db } from "@/server/db/client";
import { getPublicWebsiteBundle } from "@/server/services/website";

export const dynamic = "force-dynamic";

export async function GET() {
  let name = "ASH & FLAMES";
  let shortName = "Ash & Flames";
  let description = "CHARCOAL GRILL • FRIES • WRAPS — Order online fresh off the grill.";
  let themeColor = "#F36A18";
  let backgroundColor = "#101010";

  try {
    const bundle = await getPublicWebsiteBundle(db);
    if (bundle) {
      name = bundle.config.brand.siteTitle || name;
      shortName = name.length > 14 ? name.slice(0, 14).trim() : name;
      description = bundle.config.brand.footerTagline || bundle.config.brand.tagline || description;
      themeColor = bundle.config.brand.primaryColor || themeColor;
      backgroundColor = bundle.config.brand.backgroundColor || backgroundColor;
    }
  } catch {
    // Fall back cleanly if DB is unavailable
  }

  const manifest = {
    id: "/onlineorders",
    name,
    short_name: shortName,
    description,
    start_url: "/onlineorders?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: backgroundColor,
    theme_color: themeColor,
    categories: ["food", "shopping"],
    icons: [
      { src: "/pwa-icons/icon-72.png", sizes: "72x72", type: "image/png" },
      { src: "/pwa-icons/icon-96.png", sizes: "96x96", type: "image/png" },
      { src: "/pwa-icons/icon-128.png", sizes: "128x128", type: "image/png" },
      { src: "/pwa-icons/icon-144.png", sizes: "144x144", type: "image/png" },
      { src: "/pwa-icons/icon-152.png", sizes: "152x152", type: "image/png" },
      { src: "/pwa-icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/pwa-icons/icon-384.png", sizes: "384x384", type: "image/png" },
      { src: "/pwa-icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/pwa-icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Order Menu",
        short_name: "Menu",
        url: "/onlineorders/order",
        icons: [{ src: "/pwa-icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Offers & Combos",
        short_name: "Offers",
        url: "/onlineorders/offers",
        icons: [{ src: "/pwa-icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "My Rewards & Orders",
        short_name: "Rewards",
        url: "/onlineorders/rewards",
        icons: [{ src: "/pwa-icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };

  return new NextResponse(JSON.stringify(manifest), {
    status: 200,
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
    },
  });
}
