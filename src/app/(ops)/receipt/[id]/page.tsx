import { notFound } from "next/navigation";
import { db } from "@/server/db/client";
import { requireActor } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { getOrderDetail } from "@/server/services/orders/queries";
import { can } from "@/server/actor";
import { formatMoney, formatBps } from "@/lib/money";
import { isWebsiteOrder, parseOrderNotes } from "@/lib/order-notes";
import { PrintOnLoad } from "./print-on-load";

export const metadata = { title: "Receipt" };

/** Printable receipt / kitchen ticket. Browser print works with any 58/80 mm thermal printer driver. */
export default async function ReceiptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string; type?: string }> }) {
  const actor = await requireActor();
  if (!can(actor, "orders.view") && !can(actor, "pos.operate") && !can(actor, "kitchen.operate")) notFound();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [detail, settings] = await Promise.all([getOrderDetail(db, actor.businessId, id), getSettings(db, actor.businessId)]);
  if (!detail) notFound();
  const o = detail.order;
  const fmt = (p: number) => formatMoney(p, settings.currency, settings.locale);
  const placed = new Intl.DateTimeFormat(settings.locale, { dateStyle: "medium", timeStyle: "short", timeZone: settings.timezone }).format(o.placedAt);
  const kitchen = sp.type === "kitchen";
  const parsedNotes = parseOrderNotes(o.notes);
  const displayChannel = isWebsiteOrder(o.idempotencyKey) ? "Own Website" : detail.channelName;

  return (
    <div className="mx-auto max-w-[80mm] bg-white p-3 font-mono text-[12px] leading-snug text-black">
      <PrintOnLoad auto={!!sp.print} />
      <div className="no-print mb-3 flex gap-2 font-sans">
        <button className="rounded bg-brand-700 px-3 py-1.5 text-sm text-white" id="print-btn">
          Print
        </button>
      </div>
      {kitchen ? (
        <>
          <p className="text-center text-lg font-bold">KITCHEN · {o.orderNumber}</p>
          <p className="text-center">
            {displayChannel} · {o.fulfillment.replace("_", " ")} · {placed}
          </p>
          <hr className="my-2 border-dashed border-black" />
          {detail.items.map((i) => (
            <div key={i.id} className="mb-1.5">
              <p className="text-[15px] font-bold">
                {i.quantity} × {i.name}
                {i.variantName ? ` (${i.variantName})` : ""}
              </p>
              {i.modifiers.map((m) => (
                <p key={m.id} className="pl-4">
                  + {m.name}
                </p>
              ))}
              {i.notes ? <p className="pl-4 font-bold">!! {i.notes}</p> : null}
            </div>
          ))}
          {parsedNotes.kitchenNote ? <p className="mt-2 font-bold">NOTE: {parsedNotes.kitchenNote}</p> : null}
        </>
      ) : (
        <>
          <p className="text-center text-base font-bold">{settings.displayName}</p>
          {settings.legalName ? <p className="text-center">{settings.legalName}</p> : null}
          {settings.addressLine ? <p className="text-center">{[settings.addressLine, settings.city].filter(Boolean).join(", ")}</p> : null}
          {settings.phone ? <p className="text-center">Ph: {settings.phone}</p> : null}
          {settings.taxRegistrationNumber ? <p className="text-center">GSTIN: {settings.taxRegistrationNumber}</p> : null}
          {settings.receiptHeader ? <p className="mt-1 text-center whitespace-pre-line">{settings.receiptHeader}</p> : null}
          <hr className="my-2 border-dashed border-black" />
          <p>
            Order: <b>{o.orderNumber}</b> · {detail.channelName}
          </p>
          <p>{placed}</p>
          {o.customerName ? <p>Customer: {o.customerName}</p> : null}
          {o.externalOrderId ? <p>Platform ID: {o.externalOrderId}</p> : null}
          <hr className="my-2 border-dashed border-black" />
          {detail.items.map((i) => (
            <div key={i.id} className="mb-1">
              <div className="flex justify-between gap-2">
                <span>
                  {i.quantity} × {i.name}
                  {i.variantName ? ` (${i.variantName})` : ""}
                </span>
                <span>{fmt(i.lineSubtotalPaise)}</span>
              </div>
              {i.modifiers.map((m) => (
                <p key={m.id} className="pl-3">
                  + {m.name}
                </p>
              ))}
            </div>
          ))}
          <hr className="my-2 border-dashed border-black" />
          <Row label="Subtotal" value={fmt(o.subtotalPaise)} />
          {o.discountPaise ? <Row label={`Discount${o.couponCode ? ` (${o.couponCode})` : ""}`} value={`-${fmt(o.discountPaise)}`} /> : null}
          {detail.charges.map((c) => (
            <Row key={c.id} label={c.name} value={fmt(c.amountPaise)} />
          ))}
          {settings.receiptShowTaxBreakdown
            ? detail.taxes.map((t) => <Row key={t.id} label={`${t.name} ${formatBps(t.rateBps, 2)}${o.pricesIncludeTax ? " (incl.)" : ""}`} value={fmt(t.taxPaise)} />)
            : o.taxPaise
              ? <Row label={`Tax${o.pricesIncludeTax ? " (incl.)" : ""}`} value={fmt(o.taxPaise)} />
              : null}
          {o.roundingPaise ? <Row label="Rounding" value={fmt(o.roundingPaise)} /> : null}
          <div className="mt-1 flex justify-between text-[14px] font-bold">
            <span>TOTAL</span>
            <span>{fmt(o.totalPaise)}</span>
          </div>
          <hr className="my-2 border-dashed border-black" />
          {detail.payments
            .filter((p) => p.payment.status === "succeeded")
            .map(({ payment: p }) => (
              <Row key={p.id} label={`Paid ${p.method.toUpperCase()}${p.tenderedPaise && p.changePaise ? ` (tendered ${fmt(p.tenderedPaise)})` : ""}`} value={fmt(p.amountPaise)} />
            ))}
          {detail.payments.some((p) => p.payment.changePaise) ? <Row label="Change" value={fmt(detail.payments.reduce((a, p) => a + (p.payment.changePaise ?? 0), 0))} /> : null}
          {o.refundedPaise ? <Row label="Refunded" value={`-${fmt(o.refundedPaise)}`} /> : null}
          {o.paidPaise < o.totalPaise && o.status !== "cancelled" ? <p className="mt-1 text-center font-bold">BALANCE DUE {fmt(o.totalPaise - o.paidPaise)}</p> : null}
          {o.status === "cancelled" ? <p className="mt-1 text-center font-bold">*** CANCELLED ***</p> : null}
          {settings.receiptFooter ? <p className="mt-3 text-center whitespace-pre-line">{settings.receiptFooter}</p> : null}
        </>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
