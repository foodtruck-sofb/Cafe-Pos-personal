"use client";

import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ExternalLink, MapPin, RotateCcw, Store } from "lucide-react";

export type ReceiptOrderData = {
  id: string;
  orderNumber: string;
  publicToken: string | null;
  fulfillment: string;
  paymentStatus: string;
  subtotalPaise: number;
  discountPaise: number;
  chargesPaise: number;
  taxPaise: number;
  totalPaise: number;
  couponCode: string | null;
  deliveryAddress: string | null;
  status: string;
  placedAt: string;
  completedAt: string | null;
  charges: { name: string; amountPaise: number }[];
  items: {
    productId: string;
    variantId: string;
    name: string;
    variantName: string;
    unitPricePaise: number;
    quantity: number;
    modifierOptionIds: string[];
  }[];
};

export function OrderReceiptModal({
  order,
  businessName,
  fmt,
  onClose,
  onReorder,
  onHelp,
  primaryColor = "#F36A18",
  isLight = true,
}: {
  order: ReceiptOrderData | null;
  businessName: string;
  fmt: (p: number) => string;
  onClose: () => void;
  onReorder: (order: ReceiptOrderData) => void;
  onHelp: (orderNumber: string) => void;
  primaryColor?: string;
  isLight?: boolean;
}) {
  if (!order || typeof document === "undefined") return null;

  const panelCls = isLight
    ? "border-stone-200 bg-white text-stone-900"
    : "border-white/10 bg-[#1B1917] text-[#F2E8D8]";
  const subTextCls = isLight ? "text-stone-500" : "text-[#F2E8D8]/65";
  const dividerCls = isLight ? "border-stone-200" : "border-white/10";
  const cardCls = isLight ? "bg-stone-50 border-stone-200" : "bg-[#121110] border-white/10";

  const itemCount = order.items.reduce((sum, i) => sum + i.quantity, 0);

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className={`flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border shadow-2xl ${panelCls}`}>
        {/* Top Header */}
        <div className={`flex items-center justify-between gap-2 border-b px-4 py-3.5 ${dividerCls}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to orders"
              className={`rounded-xl p-1.5 ${subTextCls} hover:opacity-80`}
            >
              <ArrowLeft className="size-4" />
            </button>
            <div className="min-w-0">
              <p className="font-display text-sm font-extrabold truncate">Order #{order.orderNumber}</p>
              <p className={`text-[11px] capitalize truncate ${subTextCls}`}>
                {order.status.replace(/_/g, " ")}, {itemCount} {itemCount === 1 ? "Item" : "Items"}, {fmt(order.totalPaise)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onHelp(order.orderNumber);
            }}
            className="text-xs font-extrabold uppercase tracking-wide"
            style={{ color: primaryColor }}
          >
            HELP
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Route / Delivery Summary */}
          <div className="space-y-3">
            <div className="flex items-start gap-2.5">
              <Store className="mt-0.5 size-4 shrink-0" style={{ color: primaryColor }} />
              <div>
                <p className="text-xs font-extrabold" style={{ color: primaryColor }}>
                  {businessName}
                </p>
                <p className={`text-[11px] capitalize ${subTextCls}`}>
                  {order.fulfillment.replace("_", " ")} Order
                </p>
              </div>
            </div>

            {order.fulfillment === "delivery" && order.deliveryAddress ? (
              <div className="flex items-start gap-2.5">
                <MapPin className={`mt-0.5 size-4 shrink-0 ${subTextCls}`} />
                <div>
                  <p className="text-xs font-bold">Delivery Address</p>
                  <p className={`text-[11px] ${subTextCls}`}>{order.deliveryAddress}</p>
                </div>
              </div>
            ) : null}

            <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${cardCls}`}>
              <CheckCircle2 className="size-4 shrink-0 text-emerald-500" />
              <span className={subTextCls}>
                Order {order.status === "completed" ? "completed" : "placed"} on{" "}
                <strong className={isLight ? "text-stone-800" : "text-[#F2E8D8]"}>
                  {new Date(order.completedAt || order.placedAt).toLocaleString()}
                </strong>
              </span>
            </div>
          </div>

          {/* Bill Details */}
          <div className={`border-t pt-4 space-y-3 ${dividerCls}`}>
            <p className={`text-[11px] font-extrabold uppercase tracking-wider ${subTextCls}`}>Bill Details</p>

            <div className="space-y-2 text-xs">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="mt-1 size-2 shrink-0 rounded-full bg-emerald-500" />
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {item.name}
                        {item.variantName && item.variantName !== "Regular" ? ` (${item.variantName})` : ""}
                      </p>
                      <p className={`text-[11px] ${subTextCls}`}>× {item.quantity}</p>
                    </div>
                  </div>
                  <span className="font-semibold tabular shrink-0">{fmt(item.unitPricePaise * item.quantity)}</span>
                </div>
              ))}
            </div>

            <div className={`border-t border-dashed pt-3 space-y-1.5 text-xs ${dividerCls}`}>
              <div className={`flex justify-between ${subTextCls}`}>
                <span>Item Total</span>
                <span className="tabular">{fmt(order.subtotalPaise)}</span>
              </div>

              {order.charges.map((ch, i) => (
                <div key={i} className={`flex justify-between ${subTextCls}`}>
                  <span>{ch.name}</span>
                  <span className="tabular">{ch.amountPaise === 0 ? "FREE" : fmt(ch.amountPaise)}</span>
                </div>
              ))}

              {order.discountPaise > 0 ? (
                <div className="flex justify-between font-semibold text-emerald-600">
                  <span>Discount Applied{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                  <span className="tabular">-{fmt(order.discountPaise)}</span>
                </div>
              ) : null}

              {order.taxPaise > 0 ? (
                <div className={`flex justify-between ${subTextCls}`}>
                  <span>Taxes</span>
                  <span className="tabular">{fmt(order.taxPaise)}</span>
                </div>
              ) : null}
            </div>

            <div className={`flex items-center justify-between border-t pt-3 text-sm font-extrabold ${dividerCls}`}>
              <span className={`text-xs font-semibold capitalize ${subTextCls}`}>
                Payment: {order.paymentStatus}
              </span>
              <span className="tabular">Bill Total {fmt(order.totalPaise)}</span>
            </div>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className={`border-t p-4 flex items-center gap-2 ${dividerCls}`}>
          {order.items.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReorder(order);
              }}
              className="flex-1 inline-flex h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold uppercase tracking-wide text-white shadow-sm"
              style={{ backgroundColor: primaryColor }}
            >
              <RotateCcw className="size-3.5" /> Reorder
            </button>
          ) : null}
          {order.publicToken ? (
            <Link
              href={`/o/${order.publicToken}`}
              className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${cardCls}`}
            >
              <ExternalLink className="size-3.5" /> Tracker
            </Link>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
