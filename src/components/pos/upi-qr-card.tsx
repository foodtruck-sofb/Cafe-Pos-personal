"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, QrCode as QrIcon, ShieldCheck, Smartphone } from "lucide-react";
import { buildUpiUri } from "@/lib/upi";
import { formatMoney } from "@/lib/money";

export type DirectUpiDetails = {
  upiId: string;
  payeeName: string;
  merchantCode?: string;
};

export function UpiQrCard({
  directUpi,
  amountPaise,
  currency,
  locale,
  orderNumber,
}: {
  directUpi: DirectUpiDetails;
  amountPaise: number;
  currency: string;
  locale: string;
  orderNumber?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const transactionNote = orderNumber ? `Order #${orderNumber}` : "Food Truck Payment";

  const upiUri = buildUpiUri({
    upiId: directUpi.upiId,
    payeeName: directUpi.payeeName,
    amountPaise,
    transactionNote,
    merchantCode: directUpi.merchantCode,
  });

  useEffect(() => {
    let isCurrent = true;

    void import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(upiUri, {
          width: 280,
          margin: 1,
          errorCorrectionLevel: "M",
          color: {
            dark: "#151515",
            light: "#ffffff",
          },
        }),
      )
      .then((url) => {
        if (isCurrent) {
          setDataUrl(url);
          setError(null);
        }
      })
      .catch((err) => {
        if (isCurrent) {
          console.error("QR Code generation error:", err);
          setError("Failed to render QR Code.");
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [upiUri]);

  const copyUpiId = () => {
    navigator.clipboard.writeText(directUpi.upiId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-2xl border-2 border-lime-500/20 bg-gradient-to-b from-lime-50/50 via-white to-white p-4 shadow-sm space-y-4">
      {/* Header Info */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-lg bg-[#151515] text-white shadow-sm">
            <Smartphone className="size-4" />
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-lime-900 block leading-tight">
              Direct UPI QR Payment
            </span>
            <span className="text-[11px] text-muted block leading-tight">
              0% MDR · Direct to Bank / Personal UPI
            </span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-lime-100 px-2 py-0.5 text-[11px] font-bold text-lime-800">
          <ShieldCheck className="size-3 text-lime-700" />
          Instant
        </span>
      </div>

      {/* QR Code Canvas / Image Display */}
      <div className="flex flex-col items-center justify-center py-1">
        <div className="relative flex items-center justify-center rounded-2xl border-2 border-lime-500/30 bg-white p-3 shadow-md">
          {dataUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={dataUrl}
              alt={`Scan to pay ${formatMoney(amountPaise, currency, locale)} via UPI`}
              className="size-48 sm:size-52 rounded-lg object-contain transition-transform"
            />
          ) : error ? (
            <div className="flex size-48 sm:size-52 flex-col items-center justify-center gap-2 text-center text-xs text-red-600 p-4">
              <QrIcon className="size-8 text-red-400" />
              <span>{error}</span>
            </div>
          ) : (
            <div className="flex size-48 sm:size-52 flex-col items-center justify-center gap-2 text-center text-xs text-muted">
              <div className="size-6 animate-spin rounded-full border-2 border-lime-600 border-t-transparent" />
              <span>Generating dynamic QR…</span>
            </div>
          )}
        </div>

        {/* Dynamic Amount Pill */}
        <div className="mt-3 flex items-center gap-1.5 rounded-full bg-brand-900 px-4 py-1 text-sm font-bold text-white shadow-sm">
          <span className="text-lime-300 font-normal text-xs">Scan & Pay</span>
          <span className="tabular">{formatMoney(amountPaise, currency, locale)}</span>
        </div>
      </div>

      {/* Payee Details & Copy Action */}
      <div className="rounded-xl border border-line bg-surface-subtle p-3 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-muted">Payee:</span>
          <span className="font-bold text-ink">{directUpi.payeeName}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted">UPI ID:</span>
          <div className="flex items-center gap-1.5 font-mono font-medium text-ink">
            <span className="truncate max-w-[170px] sm:max-w-none">{directUpi.upiId}</span>
            <button
              type="button"
              onClick={copyUpiId}
              title="Copy UPI ID"
              className="inline-flex items-center gap-1 rounded bg-surface px-1.5 py-0.5 text-[11px] font-sans font-semibold text-brand-700 hover:bg-brand-50 border border-line transition-colors"
            >
              {copied ? (
                <>
                  <Check className="size-3 text-lime-600" />
                  <span className="text-lime-600">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Supported UPI Apps Row */}
      <div className="flex items-center justify-between pt-1 text-[11px] text-muted">
        <span className="font-medium">Supported Apps:</span>
        <div className="flex items-center gap-1.5 font-semibold text-ink">
          <span className="rounded bg-surface px-1.5 py-0.5 border border-line">GPay</span>
          <span className="rounded bg-surface px-1.5 py-0.5 border border-line">PhonePe</span>
          <span className="rounded bg-surface px-1.5 py-0.5 border border-line">Paytm</span>
          <span className="rounded bg-surface px-1.5 py-0.5 border border-line">BHIM</span>
          <span className="rounded bg-surface px-1.5 py-0.5 border border-line">CRED</span>
        </div>
      </div>

      {/* Mobile deep link launcher */}
      <div className="pt-1 text-center">
        <a
          href={upiUri}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-700 hover:text-lime-800 hover:underline"
        >
          <ExternalLink className="size-3.5" />
          Tap to open in installed UPI App
        </a>
      </div>
    </div>
  );
}
