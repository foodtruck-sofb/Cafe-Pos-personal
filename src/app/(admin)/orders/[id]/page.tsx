import { notFound } from "next/navigation";
import { AlertTriangle, ExternalLink, MapPin, Printer } from "lucide-react";
import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { getOrderDetail } from "@/server/services/orders/queries";
import { formatters, humanize } from "@/lib/format";
import { formatBps } from "@/lib/money";
import { isWebsiteOrder, parseOrderNotes } from "@/lib/order-notes";
import { buildGoogleMapsDirectionsUrl, buildGoogleMapsEmbedUrl } from "@/lib/website-config";
import { STATUS_LABEL } from "@/lib/order-status";
import { Badge, Card, CardBody, CardHeader, DescriptionList, Notice, PageHeader } from "@/components/ui/layout";
import { LinkButton } from "@/components/ui/button";
import { OrderStatusBadge, PaymentStatusBadge, DemoBadge } from "@/components/status-badges";
import { RiderShareButton } from "@/components/orders/rider-share-button";
import { OrderActions, RefundDecision } from "./order-actions";

export const metadata = { title: "Order" };

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePermission("orders.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [d, settings] = await Promise.all([getOrderDetail(db, actor.businessId, id), getSettings(db, actor.businessId)]);
  if (!d) notFound();
  const f = formatters(settings);
  const o = d.order;
  const parsedNotes = parseOrderNotes(o.notes);
  const displayChannel = isWebsiteOrder(o.idempotencyKey) ? "Own Website" : d.channelName;
  const mapDirectionsUrl = buildGoogleMapsDirectionsUrl(parsedNotes.mapUrl, o.deliveryAddress);
  const mapEmbedUrl = buildGoogleMapsEmbedUrl(parsedNotes.mapUrl, o.deliveryAddress);
  const pendingRefunds = d.refunds.filter((r) => r.refund.status === "pending_approval").reduce((a, r) => a + r.refund.amountPaise, 0);

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        crumbs={[{ label: "Orders", href: "/orders" }, { label: o.orderNumber }]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            Order {o.orderNumber} <OrderStatusBadge status={o.status} /> <PaymentStatusBadge status={o.paymentStatus} />{" "}
            <Badge tone={o.fulfillment === "delivery" ? "amber" : "green"}>
              {o.fulfillment === "delivery" ? "Home Delivery" : o.fulfillment === "dine_in" ? "Dine-In" : "Pickup"}
            </Badge>{" "}
            {o.isDemo ? <DemoBadge /> : null}
          </span>
        }
        description={`${displayChannel} · placed ${f.dateTime(o.placedAt)}${d.createdByName ? ` by ${d.createdByName}` : ""}`}
        actions={
          <>
            {o.status === "ready" || o.fulfillment === "delivery" ? (
              <RiderShareButton orderId={o.id} orderNumber={o.orderNumber} />
            ) : null}
            <LinkButton href={`/receipt/${o.id}?print=1`} variant="secondary" target="_blank" className="shadow-sm">
              <Printer className="size-4" /> Receipt
            </LinkButton>
            <LinkButton href={`/receipt/${o.id}?print=1&type=kitchen`} variant="secondary" target="_blank" className="shadow-sm">
              Kitchen ticket
            </LinkButton>
          </>
        }
      />
      {o.needsReview ? (
        <div className="mb-4 ft-fade-in">
          <Notice tone="amber" title="Needs review">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="size-4" /> {o.reviewReason}
            </span>
          </Notice>
        </div>
      ) : null}
      <div className="mb-6 ft-reveal">
        <OrderActions
          orderId={o.id}
          status={o.status}
          outstandingPaise={Math.max(0, o.totalPaise - o.paidPaise)}
          refundablePaise={Math.max(0, o.paidPaise - o.refundedPaise - pendingRefunds)}
          needsReview={o.needsReview}
          can={{
            manage: can(actor, "orders.manage"),
            cancel: can(actor, "orders.cancel"),
            refund: can(actor, "orders.refund"),
            pay: can(actor, "pos.operate") || can(actor, "orders.manage"),
          }}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3 ft-reveal">
        <div className="space-y-6 lg:col-span-2">
          <Card className="ft-card-hover shadow-sm">
            <CardHeader title="Items" description="Prices, tax and cost are snapshots taken when the order was placed." />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted uppercase">
                    <th className="px-5 py-2">Item</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Unit</th>
                    <th className="px-3 py-2 text-right">Discount</th>
                    <th className="px-3 py-2 text-right">Tax</th>
                    <th className="px-5 py-2 text-right">Line total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {d.items.map((i) => (
                    <tr key={i.id} className="border-b border-line last:border-0 hover:bg-brand-50/30 transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-medium">
                          {i.name}
                          {i.variantName ? <span className="text-muted"> · {i.variantName}</span> : null}
                        </p>
                        {i.modifiers.length ? <p className="text-xs text-muted">+ {i.modifiers.map((m) => `${m.name}${m.pricePaise ? ` (${f.money(m.pricePaise)})` : ""}`).join(", ")}</p> : null}
                        {i.notes ? <p className="text-xs text-amber-700">“{i.notes}”</p> : null}
                        <p className="text-xs text-muted">
                          {humanize(i.prepStatus)} · price source: {i.priceSource ?? "—"} · est. cost {f.money(i.unitCostPaise)}/unit{!i.recipeVersionId ? " (no recipe)" : ""}
                        </p>
                      </td>
                      <td className="tabular px-3 py-3 text-right">{i.quantity}</td>
                      <td className="tabular px-3 py-3 text-right">{f.money(i.unitPricePaise)}</td>
                      <td className="tabular px-3 py-3 text-right">{i.lineDiscountPaise ? `−${f.money(i.lineDiscountPaise)}` : "—"}</td>
                      <td className="tabular px-3 py-3 text-right">{f.money(i.lineTaxPaise)}</td>
                      <td className="tabular px-5 py-3 text-right font-medium">{f.money(i.lineTotalPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <CardBody className="border-t border-line">
              <dl className="tabular ml-auto max-w-xs space-y-1 text-sm">
                <Line label="Subtotal" value={f.money(o.subtotalPaise)} />
                {o.discountPaise ? <Line label={`Discount${o.couponCode ? ` (${o.couponCode}, ${o.discountFundedBy}-funded)` : ""}`} value={`−${f.money(o.discountPaise)}`} /> : null}
                {d.charges.map((c) => (
                  <Line key={c.id} label={c.name} value={f.money(c.amountPaise)} />
                ))}
                {d.taxes.map((t) => (
                  <Line key={t.id} label={`${t.name} ${formatBps(t.rateBps, 2)} on ${f.money(t.taxablePaise)}${o.pricesIncludeTax ? " (incl.)" : ""}`} value={f.money(t.taxPaise)} />
                ))}
                {o.roundingPaise ? <Line label="Rounding" value={f.money(o.roundingPaise)} /> : null}
                <Line label="Total" value={f.money(o.totalPaise)} strong />
                <Line label="Paid" value={f.money(o.paidPaise)} />
                {o.refundedPaise ? <Line label="Refunded" value={`−${f.money(o.refundedPaise)}`} /> : null}
              </dl>
            </CardBody>
          </Card>

          <Card className="ft-card-hover shadow-sm">
            <CardHeader title="Payments & refunds" />
            <CardBody>
              {d.payments.length === 0 && d.refunds.length === 0 && !parsedNotes.paymentProofUrl ? <p className="text-sm text-muted">No payments recorded.</p> : null}
              {parsedNotes.paymentProofUrl ? (
                <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-900">Customer UPI Payment Screenshot</span>
                    <a
                      href={parsedNotes.paymentProofUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
                    >
                      Open full image <ExternalLink className="size-3" />
                    </a>
                  </div>
                  <a href={parsedNotes.paymentProofUrl} target="_blank" rel="noreferrer" className="block w-fit">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={parsedNotes.paymentProofUrl}
                      alt="UPI payment proof"
                      className="max-h-56 rounded-lg border border-line object-contain bg-white shadow-xs"
                    />
                  </a>
                </div>
              ) : null}
              <ul className="divide-y divide-line text-sm">
                {d.payments.map(({ payment: p, recordedByName }) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:bg-brand-50/30 transition-colors">
                    <span>
                      <span className="font-medium">{p.method.toUpperCase()}</span> · {humanize(p.status)} · <Badge tone={p.verification === "provider_webhook" || p.verification === "provider_api" ? "green" : p.verification === "offline_unverified" ? "amber" : "neutral"}>{humanize(p.verification)}</Badge>
                      <span className="block text-xs text-muted">
                        {f.dateTime(p.createdAt)} {recordedByName ? `· ${recordedByName}` : ""} {p.reference ? `· ref ${p.reference}` : ""} {p.changePaise ? `· change ${f.money(p.changePaise)}` : ""}
                      </span>
                    </span>
                    <span className="tabular font-medium">{f.money(p.amountPaise)}</span>
                  </li>
                ))}
                {d.refunds.map(({ refund: r, requestedByName }) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 hover:bg-brand-50/30 transition-colors">
                    <span>
                      <span className="font-medium text-red-700">Refund · {r.method.toUpperCase()}</span> · {humanize(r.status)}
                      <span className="block text-xs text-muted">
                        {f.dateTime(r.createdAt)} · {requestedByName ?? "—"} · {r.reason}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      {r.status === "pending_approval" && can(actor, "orders.refund_approve") ? <RefundDecision refundId={r.id} /> : null}
                      <span className="tabular font-medium text-red-700">−{f.money(r.amountPaise)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="ft-card-hover shadow-sm">
            <CardHeader title="Details" />
            <CardBody>
              <DescriptionList
                items={[
                  { label: "Channel", value: displayChannel },
                  { label: "Platform order ID", value: o.externalOrderId },
                  { label: "Fulfilment", value: humanize(o.fulfillment) },
                  { label: "Location", value: d.locationName },
                  { label: "Customer", value: [o.customerName, o.customerPhone].filter(Boolean).join(" · ") || "Guest" },
                  { label: "Delivery Address", value: o.deliveryAddress },
                  { label: "Notes", value: parsedNotes.kitchenNote || "—" },
                  { label: "Business day", value: f.date(o.businessDay) },
                  { label: "Stock deducted", value: o.inventoryDeductedAt ? f.dateTime(o.inventoryDeductedAt) : "Not yet" },
                  { label: "Est. cost of goods", value: <span>{f.money(o.estimatedCogsPaise)} <Badge>estimate</Badge></span> },
                  ...(d.fees
                    ? [{ label: "Est. platform fees", value: <span>{f.money(d.fees.commissionPaise + d.fees.taxOnCommissionPaise + d.fees.fixedFeePaise)} {d.fees.verifiedRates ? null : <Badge tone="amber">rates unverified</Badge>}</span> }]
                    : []),
                  { label: "Loyalty", value: `${o.loyaltyPointsEarned} earned · ${o.loyaltyPointsRedeemed} redeemed` },
                  { label: "Offline sync", value: o.isOfflineSync ? "Yes" : "No" },
                ]}
              />
              {mapDirectionsUrl || mapEmbedUrl ? (
                <div className="mt-4 space-y-2 border-t border-line pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                      <MapPin className="size-3.5 text-brand-700" /> Delivery Map
                    </span>
                    {mapDirectionsUrl ? (
                      <a
                        href={mapDirectionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
                      >
                        Open in Google Maps <ExternalLink className="size-3" />
                      </a>
                    ) : null}
                  </div>
                  {mapEmbedUrl ? (
                    <div className="overflow-hidden rounded-xl border border-line">
                      <iframe
                        title={`Map for order ${o.orderNumber}`}
                        src={mapEmbedUrl}
                        className="h-44 w-full"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </CardBody>
          </Card>
          <Card className="ft-card-hover shadow-sm">
            <CardHeader title="History" />
            <CardBody>
              <ol className="space-y-3 text-sm">
                {d.history.map(({ h, actorName }) => (
                  <li key={h.id} className="hover:bg-brand-50/30 rounded-lg p-2 transition-colors">
                    <p className="font-medium">
                      {h.fromStatus ? `${STATUS_LABEL[h.fromStatus as keyof typeof STATUS_LABEL] ?? h.fromStatus} → ` : ""}
                      {STATUS_LABEL[h.toStatus as keyof typeof STATUS_LABEL] ?? h.toStatus}
                    </p>
                    <p className="text-xs text-muted">
                      {f.dateTime(h.createdAt)} · {actorName ?? humanize(h.source)}
                      {h.note ? ` · ${h.note}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between border-t border-line pt-1 text-base font-semibold" : "flex justify-between gap-4"}>
      <dt className={strong ? "" : "text-muted"}>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
