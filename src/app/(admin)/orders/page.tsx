import { CloudOff, AlertTriangle } from "lucide-react";
import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { getSettings, listChannels } from "@/server/services/business";
import { listOrders } from "@/server/services/orders/queries";
import { rangeFromParams } from "@/server/range";
import { formatters } from "@/lib/format";
import { PAYMENT_LABEL, STATUS_LABEL } from "@/lib/order-status";
import { isWebsiteOrder } from "@/lib/order-notes";
import { Card, PageHeader, EmptyState } from "@/components/ui/layout";
import { OrdersLiveControls } from "@/components/orders/orders-live-board";
import { DataTable, Pagination, parseListParams } from "@/components/ui/data-table";
import { FilterSelect, SearchBox, ActiveFilterChips } from "@/components/ui/client";
import { DateRangeFilter } from "@/components/date-range";
import { OrderStatusBadge, PaymentStatusBadge, DemoBadge } from "@/components/status-badges";
import { LinkButton } from "@/components/ui/button";

export const metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePermission("orders.view");
  const sp = await searchParams;
  const settings = await getSettings(db, actor.businessId);
  const lp = parseListParams(sp, { sorts: ["placed", "total", "number"], defaultSort: "placed" });
  const { range } = rangeFromParams(sp, settings.timezone, "all");
  const [{ rows, total }, channels] = await Promise.all([
    listOrders(db, actor.businessId, {
      q: lp.q,
      status: lp.get("status"),
      paymentStatus: lp.get("payment"),
      channelId: lp.get("channel"),
      from: range?.from,
      to: range?.to,
      review: lp.get("review") === "1",
      includeDemo: lp.get("demo") === "1",
      sort: lp.sort,
      dir: lp.dir,
      page: lp.page,
      pageSize: lp.pageSize,
    }),
    listChannels(db, actor.businessId),
  ]);
  const f = formatters(settings);

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Orders"
        description="Every order from every channel — POS, kiosk, QR, marketplaces and catering."
        actions={<LinkButton href="/pos" className="bg-brand-800 hover:bg-brand-700 shadow-sm">Open POS</LinkButton>}
      />
      <div className="mb-4 flex flex-col gap-3 ft-reveal">
        <DateRangeFilter defaultPreset="all" allowAll />
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox placeholder="Order #, customer, phone, platform ID" />
          <FilterSelect param="status" label="Status" options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
          <FilterSelect param="payment" label="Payment" options={Object.entries(PAYMENT_LABEL).map(([value, label]) => ({ value, label }))} />
          <FilterSelect
            param="channel"
            label="Channel"
            options={[
              { value: "__website__", label: "Own Website" },
              ...channels.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
          <FilterSelect param="review" label="Needs review" options={[{ value: "1", label: "Needs review only" }]} />
        </div>
        <ActiveFilterChips
          labels={{
            status: Object.fromEntries(Object.entries(STATUS_LABEL)),
            payment: Object.fromEntries(Object.entries(PAYMENT_LABEL)),
            channel: { __website__: "Own Website", ...Object.fromEntries(channels.map((c) => [c.id, c.name])) },
            review: { "1": "Needs review" },
            demo: { "1": "Demo data" },
          }}
        />
      </div>
      <OrdersLiveControls
        rows={rows.map((r) => ({
          id: r.id,
          orderNumber: r.orderNumber,
          placedAt: r.placedAt.toISOString(),
          status: r.status,
          paymentStatus: r.paymentStatus,
          totalPaise: r.totalPaise,
          customerName: r.customerName,
          channelName: r.channelName,
          idempotencyKey: r.idempotencyKey,
          fulfillment: r.fulfillment,
          externalOrderId: r.externalOrderId,
        }))}
        currency={settings.currency}
        locale={settings.locale}
        listView={
      <Card className="ft-card-hover shadow-sm">
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          rowHref={(r) => `/orders/${r.id}`}
          basePath="/orders"
          params={lp.params}
          state={{ sort: lp.sort, dir: lp.dir }}
          caption="Orders"
          empty={<EmptyState title="No orders found" description="Orders appear here as soon as they're placed from any channel." />}
          columns={[
            {
              key: "number",
              header: "Order",
              sortKey: "number",
              mobile: "title",
              cell: (r) => (
                <span className="inline-flex items-center gap-1.5">
                  {r.orderNumber}
                  {r.needsReview ? <AlertTriangle className="size-3.5 text-amber-500" aria-label="Needs review" /> : null}
                  {r.isOfflineSync ? <CloudOff className="size-3.5 text-muted" aria-label="Synced from offline" /> : null}
                  {r.isDemo ? <DemoBadge /> : null}
                </span>
              ),
            },
            { key: "placed", header: "Placed", sortKey: "placed", cell: (r) => f.dateTime(r.placedAt) },
            {
              key: "channel",
              header: "Channel",
              cell: (r) => (
                <span className="inline-flex items-center gap-1.5">
                  {isWebsiteOrder(r.idempotencyKey) ? (
                    <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800">
                      Own Website
                    </span>
                  ) : (
                    r.channelName
                  )}
                  {r.externalOrderId ? <span className="text-muted"> · {r.externalOrderId}</span> : null}
                </span>
              ),
            },
            {
              key: "fulfillment",
              header: "Type",
              cell: (r) => (
                <span
                  className={
                    r.fulfillment === "delivery"
                      ? "inline-flex items-center rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800"
                      : "inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold text-stone-700"
                  }
                >
                  {r.fulfillment === "delivery" ? "Delivery" : r.fulfillment === "dine_in" ? "Dine-In" : "Pickup"}
                </span>
              ),
            },
            { key: "customer", header: "Customer", cell: (r) => r.customerName ?? <span className="text-muted">Guest</span> },
            { key: "status", header: "Status", cell: (r) => <OrderStatusBadge status={r.status} /> },
            { key: "payment", header: "Payment", cell: (r) => <PaymentStatusBadge status={r.paymentStatus} /> },
            { key: "total", header: "Total", sortKey: "total", align: "right", cell: (r) => <span className="tabular font-medium">{f.money(r.totalPaise)}</span> },
          ]}
        />
        <Pagination basePath="/orders" params={lp.params} page={lp.page} pageSize={lp.pageSize} total={total} />
      </Card>
        }
      />
    </div>
  );
}
