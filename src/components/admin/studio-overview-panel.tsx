"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, QrCode } from "lucide-react";
import QRCode from "qrcode";
import type { WebsiteConfig } from "@/lib/website-config";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import type { StudioMenuCategory } from "@/app/(admin)/website-studio/website-studio-client";

export function StudioOverviewPanel({
  config,
  menuCategories,
  storeStats,
}: {
  config: WebsiteConfig;
  menuCategories: StudioMenuCategory[];
  storeStats: {
    ordersToday: number;
    waitingToAccept: number;
    toDeliver: number;
    cancelledToday: number;
  };
}) {
  const [storeUrl, setStoreUrl] = useState("/onlineorders");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const fullUrl = origin ? `${origin}/onlineorders` : "/onlineorders";
    Promise.resolve().then(() => setStoreUrl(fullUrl));
    QRCode.toDataURL(fullUrl, { width: 180, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(""));
  }, []);

  const totalProducts = menuCategories.reduce((acc, c) => acc + c.products.length, 0);
  const availableProducts = menuCategories.reduce(
    (acc, c) => acc + c.products.filter((p) => p.available).length,
    0,
  );
  const activeSlides = config.heroSlides.filter((s) => s.enabled).length;
  const activeSections = config.homeSections.filter((s) => s.enabled).length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs font-semibold text-muted">Orders today</p>
            <p className="text-2xl font-extrabold text-ink">{storeStats.ordersToday}</p>
            <p className="text-[11px] text-muted">Online storefront orders</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs font-semibold text-muted">Waiting to accept</p>
            <p className="text-2xl font-extrabold text-amber-600">{storeStats.waitingToAccept}</p>
            <p className="text-[11px] text-muted">Open / pending payment</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs font-semibold text-muted">To deliver / pickup</p>
            <p className="text-2xl font-extrabold text-brand-700">{storeStats.toDeliver}</p>
            <p className="text-[11px] text-muted">Confirmed, preparing &amp; ready</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs font-semibold text-muted">Cancelled today</p>
            <p className="text-2xl font-extrabold text-ink">{storeStats.cancelledToday}</p>
            <p className="text-[11px] text-muted">Cancelled online orders</p>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardBody className="space-y-2">
            <p className="text-xs font-semibold text-muted">Storefront Status</p>
            <div className="flex items-center gap-2">
              <Badge tone={config.offlineMode.isLive ? "green" : "amber"}>
                {config.offlineMode.isLive ? "Live" : "Unlive"}
              </Badge>
              <span className="font-mono text-xs text-muted">/onlineorders</span>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs font-semibold text-muted">Banners &amp; Sections</p>
            <p className="text-xl font-extrabold text-ink">
              {activeSlides} / {activeSections}
            </p>
            <p className="text-[11px] text-muted">Active hero banners / home sections</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-1">
            <p className="text-xs font-semibold text-muted">Online Products</p>
            <p className="text-xl font-extrabold text-ink">
              {availableProducts} / {totalProducts}
            </p>
            <p className="text-[11px] text-muted">{totalProducts - availableProducts} currently unavailable</p>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Store Link &amp; QR Code"
          description="Share this link or print the QR code at your counter so customers can order online directly."
        />
        <CardBody>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="grid size-36 shrink-0 place-items-center rounded-2xl border border-line bg-white p-2">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrDataUrl} alt="Storefront QR Code" className="size-full object-contain" />
              ) : (
                <QrCode className="size-10 text-muted" />
              )}
            </div>
            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  readOnly
                  value={storeUrl}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-canvas/50 px-3 font-mono text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(storeUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 text-xs font-bold text-ink hover:bg-canvas"
                >
                  {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  {copied ? "Copied" : "Copy link"}
                </button>
                <a
                  href="/onlineorders"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-800 px-4 text-xs font-bold text-white hover:bg-brand-900"
                >
                  <ExternalLink className="size-3.5" /> Open my store
                </a>
              </div>
              <p className="text-xs text-muted">
                All edits in Website Studio sync directly to PostgreSQL and go live on <span className="font-mono">/onlineorders</span> when you click <strong>Save &amp; Publish</strong>.
              </p>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
