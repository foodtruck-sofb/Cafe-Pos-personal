"use client";

import { useState } from "react";
import { Check, Copy, Download, FileText, Loader2, MessageCircle, Share2, X } from "lucide-react";
import { getRiderDispatchAction } from "@/app/(admin)/orders/actions";

type RiderDispatchData = Extract<Awaited<ReturnType<typeof getRiderDispatchAction>>, { ok: true }>["data"];

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildReceiptCanvasDataUrl(d: RiderDispatchData): string {
  const width = 560;
  const pad = 28;
  const maxW = width - pad * 2;
  const probe = document.createElement("canvas");
  const pCtx = probe.getContext("2d")!;
  pCtx.font = "14px ui-monospace, SFMono-Regular, Menlo, monospace";

  const wrappedAddr = d.deliveryAddress ? wrapLines(pCtx, `Address: ${d.deliveryAddress}`, maxW) : [];
  const wrappedNote = d.kitchenNote ? wrapLines(pCtx, `Note: ${d.kitchenNote}`, maxW) : [];

  const itemLinesCount = d.items.reduce((acc, item) => acc + 1 + (item.modifiers.length ? 1 : 0), 0);
  const height = 340 + wrappedAddr.length * 20 + wrappedNote.length * 20 + itemLinesCount * 24;

  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  let y = 36;
  ctx.fillStyle = "#111827";
  ctx.textAlign = "center";
  ctx.font = "bold 20px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(d.businessName.toUpperCase(), width / 2, y);
  y += 22;

  ctx.fillStyle = "#EA580C";
  ctx.font = "bold 12px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(
    `RIDER DISPATCH RECEIPT · ${d.fulfillment === "delivery" ? "HOME DELIVERY" : d.fulfillment.toUpperCase()}`,
    width / 2,
    y,
  );
  y += 26;

  ctx.fillStyle = "#111827";
  ctx.font = "bold 26px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(`#${d.orderNumber}`, width / 2, y);
  y += 20;

  ctx.fillStyle = "#6B7280";
  ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(d.placedAt, width / 2, y);
  y += 18;

  const divider = () => {
    ctx.strokeStyle = "#D1D5DB";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(width - pad, y);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 18;
  };

  divider();

  ctx.textAlign = "left";
  ctx.fillStyle = "#111827";
  ctx.font = "bold 14px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(`Customer: ${d.customerName}`, pad, y);
  y += 20;

  if (d.customerPhone) {
    ctx.font = "14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`Phone: ${d.customerPhone}`, pad, y);
    y += 20;
  }

  ctx.font = "13px ui-sans-serif, system-ui, sans-serif";
  for (const line of wrappedAddr) {
    ctx.fillText(line, pad, y);
    y += 20;
  }
  for (const line of wrappedNote) {
    ctx.fillStyle = "#B45309";
    ctx.fillText(line, pad, y);
    y += 20;
  }

  y += 4;
  divider();

  for (const item of d.items) {
    ctx.fillStyle = "#111827";
    ctx.font = "bold 14px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "left";
    const label = `${item.quantity}x ${item.name}${item.variantName ? ` (${item.variantName})` : ""}`;
    ctx.fillText(label.slice(0, 42), pad, y);
    ctx.textAlign = "right";
    ctx.fillText(item.lineTotalFormatted, width - pad, y);
    y += 22;
    if (item.modifiers.length) {
      ctx.textAlign = "left";
      ctx.fillStyle = "#6B7280";
      ctx.font = "12px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText(`  + ${item.modifiers.join(", ")}`.slice(0, 56), pad, y);
      y += 20;
    }
  }

  y += 4;
  divider();

  ctx.fillStyle = "#111827";
  ctx.font = "bold 16px ui-sans-serif, system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("ORDER TOTAL", pad, y);
  ctx.textAlign = "right";
  ctx.fillText(d.totalFormatted, width - pad, y);
  y += 24;

  ctx.textAlign = "center";
  if (d.duePaise > 0) {
    ctx.fillStyle = "#DC2626";
    ctx.font = "bold 15px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(`COLLECT PAYMENT ON DELIVERY: ${d.dueFormatted}`, width / 2, y);
  } else {
    ctx.fillStyle = "#059669";
    ctx.font = "bold 15px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText("PAYMENT STATUS: PAID IN FULL", width / 2, y);
  }

  return canvas.toDataURL("image/png");
}

function buildDispatchText(d: RiderDispatchData, origin: string): string {
  const lines = [
    `*${d.businessName} — Rider Dispatch*`,
    `Order: *#${d.orderNumber}* (${d.fulfillment === "delivery" ? "Home Delivery" : d.fulfillment})`,
    `Customer: ${d.customerName}${d.customerPhone ? ` (${d.customerPhone})` : ""}`,
  ];
  if (d.deliveryAddress) lines.push(`Address: ${d.deliveryAddress}`);
  if (d.mapUrl) lines.push(`Google Maps: ${d.mapUrl}`);
  lines.push("");
  lines.push("*Items:*");
  for (const item of d.items) {
    lines.push(`• ${item.quantity}× ${item.name}${item.modifiers.length ? ` (+${item.modifiers.join(", ")})` : ""} — ${item.lineTotalFormatted}`);
  }
  lines.push("");
  lines.push(`Total: *${d.totalFormatted}*`);
  lines.push(d.duePaise > 0 ? `*Collect Cash/UPI: ${d.dueFormatted}*` : `*Payment: PAID*`);
  if (d.kitchenNote) lines.push(`Note: ${d.kitchenNote}`);
  lines.push(`Receipt / PDF: ${origin}/receipt/${d.orderId}?print=1`);
  return lines.join("\n");
}

export function RiderShareButton({
  orderId,
  orderNumber,
  compact = false,
}: {
  orderId: string;
  orderNumber: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<RiderDispatchData | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const handleOpen = async () => {
    setOpen(true);
    setLoading(true);
    setError(null);
    try {
      const res = await getRiderDispatchAction({ orderId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setData(res.data);
      setReceiptUrl(buildReceiptCanvasDataUrl(res.data));
    } finally {
      setLoading(false);
    }
  };

  const handleNativeShare = async () => {
    if (!data || !receiptUrl) return;
    const text = buildDispatchText(data, window.location.origin);
    try {
      const blob = await (await fetch(receiptUrl)).blob();
      const file = new File([blob], `receipt-${orderNumber}.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Order #${orderNumber} — Rider Dispatch`,
          text,
          files: [file],
        });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: `Order #${orderNumber}`, text });
        return;
      }
    } catch {
      // Fallback to download + WhatsApp
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const handleDownloadPng = () => {
    if (!receiptUrl) return;
    const a = document.createElement("a");
    a.href = receiptUrl;
    a.download = `receipt-${orderNumber}.png`;
    a.click();
  };

  const handleCopy = () => {
    if (!data) return;
    const text = buildDispatchText(data, window.location.origin);
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={
          compact
            ? "inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-800 hover:bg-orange-100"
            : "inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-bold text-orange-800 shadow-sm hover:bg-orange-100"
        }
      >
        <Share2 className="size-3.5" />
        Share to Rider
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-extrabold text-ink">Share Order #{orderNumber} to Rider</h3>
                <p className="text-xs text-muted">Complete customer details, Google Maps link, and receipt image/PDF</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close modal"
                className="rounded-xl p-1.5 text-muted hover:bg-canvas hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
                <Loader2 className="size-4 animate-spin" /> Preparing dispatch receipt…
              </div>
            ) : error ? (
              <p className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">{error}</p>
            ) : data ? (
              <>
                {receiptUrl ? (
                  <div className="overflow-hidden rounded-2xl border border-line bg-stone-50 p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={receiptUrl}
                      alt={`Receipt ${orderNumber}`}
                      className="mx-auto max-h-72 w-auto rounded-xl border border-stone-200 bg-white shadow-xs"
                    />
                  </div>
                ) : null}

                <div className="grid gap-2 sm:grid-cols-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(buildDispatchText(data, typeof window !== "undefined" ? window.location.origin : ""))}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="size-4" /> Share on WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-800 px-3 text-xs font-bold text-white hover:bg-brand-900"
                  >
                    <Share2 className="size-4" /> Share Image + Details
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-ink hover:bg-brand-50"
                  >
                    <Download className="size-4" /> Download Receipt PNG
                  </button>
                  <a
                    href={`/receipt/${orderId}?print=1`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-bold text-ink hover:bg-brand-50"
                  >
                    <FileText className="size-4" /> Print / Save PDF
                  </a>
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-bold text-ink hover:bg-canvas"
                >
                  {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  {copied ? "Copied Full Dispatch Details!" : "Copy Full Dispatch Details"}
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
