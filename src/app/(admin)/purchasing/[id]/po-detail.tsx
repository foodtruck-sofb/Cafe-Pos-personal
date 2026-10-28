"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, Clock, Package, Send, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { receiveGoodsAction, transitionPOAction } from "../actions";

export type PODetailData = {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  supplierPhone: string | null;
  supplierEmail: string | null;
  status: string;
  deliveryLocationId: string | null;
  deliveryLocationName: string | null;
  expectedOn: string | null;
  notes: string | null;
  orderedTotalPaise: number;
  receivedTotalPaise: number;
  createdByName: string | null;
  createdAt: Date;
};

export type POLineDetail = {
  id: string;
  ingredientId: string;
  ingredientName: string;
  baseUnit: string;
  purchaseUnit: string;
  unitFactor: number;
  quantityOrdered: number;
  quantityReceived: number;
  unitPricePaise: number;
};

export type ReceiptDetail = {
  id: string;
  supplierDocumentRef: string | null;
  totalPaise: number;
  notes: string | null;
  receivedAt: Date;
  receivedByName: string | null;
};

export type LocationOption = {
  id: string;
  name: string;
};

export function PODetail({
  po,
  lines,
  receipts,
  locations,
  canManage,
  canApprove,
}: {
  po: PODetailData;
  lines: POLineDetail[];
  receipts: ReceiptDetail[];
  locations: LocationOption[];
  canManage: boolean;
  canApprove: boolean;
}) {
  const toast = useToast();
  const [grnDialogOpen, setGrnDialogOpen] = useState(false);
  // One key per receive dialog: a double-click or retry records the delivery once.
  const [grnKey, setGrnKey] = useState("");

  // GRN State
  const [locationId, setLocationId] = useState(po.deliveryLocationId || locations[0]?.id || "");
  const [docRef, setDocRef] = useState("");
  const [grnNotes, setGrnNotes] = useState("");
  const [createInvoice, setCreateInvoice] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceTaxRs, setInvoiceTaxRs] = useState("0");

  const [receivedQuantities, setReceivedQuantities] = useState<Record<string, { qty: number; expiry: string }>>(
    lines.reduce(
      (acc, l) => ({
        ...acc,
        [l.id]: {
          qty: Math.max(0, l.quantityOrdered - l.quantityReceived),
          expiry: "",
        },
      }),
      {},
    ),
  );

  const { run: transitionPO, pending: transitioning } = useAction(transitionPOAction, {
    onSuccess: (data) => {
      toast({ tone: "success", message: `Order status changed to ${data?.status}.` });
    },
  });

  const { run: receiveGoods, pending: receivingGoods } = useAction(receiveGoodsAction, {
    onSuccess: () => {
      setGrnDialogOpen(false);
      toast({ tone: "success", message: "Goods received into inventory and stock ledger updated." });
    },
  });

  const handleReceiveGoods = () => {
    const grnLines = lines
      .map((l) => {
        const item = receivedQuantities[l.id];
        if (!item || !(item.qty > 0)) return null;
        return {
          purchaseOrderLineId: l.id,
          ingredientId: l.ingredientId,
          purchaseUnit: l.purchaseUnit,
          unitFactor: l.unitFactor,
          quantity: item.qty,
          unitPricePaise: l.unitPricePaise,
          expiresOn: item.expiry ? item.expiry : null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (grnLines.length === 0) {
      toast({ tone: "error", message: "Specify quantities received for at least one item." });
      return;
    }

    receiveGoods({
      supplierId: po.supplierId,
      purchaseOrderId: po.id,
      locationId,
      supplierDocumentRef: docRef.trim() || null,
      notes: grnNotes.trim() || null,
      lines: grnLines,
      createInvoice,
      invoiceNumber: createInvoice && invoiceNumber ? invoiceNumber.trim() : null,
      taxPaise: createInvoice ? Math.round((parseFloat(invoiceTaxRs) || 0) * 100) : 0,
      requestKey: grnKey,
    });
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case "draft":
        return <Badge tone="neutral">Draft</Badge>;
      case "pending_approval":
        return <Badge tone="amber">Pending Approval</Badge>;
      case "approved":
        return <Badge tone="blue">Approved</Badge>;
      case "sent":
        return <Badge tone="violet">Sent to Supplier</Badge>;
      case "partially_received":
        return <Badge tone="amber">Partially Received</Badge>;
      case "received":
        return <Badge tone="green">Fully Received</Badge>;
      case "closed":
        return <Badge tone="neutral">Closed</Badge>;
      case "cancelled":
        return <Badge tone="red">Cancelled</Badge>;
      default:
        return <Badge tone="neutral">{status}</Badge>;
    }
  };

  const isCompleted = po.status === "received" || po.status === "closed" || po.status === "cancelled";

  return (
    <div className="space-y-6">
      {/* Top Banner / Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/purchasing"
          className="inline-flex items-center text-sm font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="size-4 mr-1.5" />
          Back to Purchase Orders
        </Link>

        {canManage && !isCompleted && (
          <div className="flex flex-wrap items-center gap-2">
            {po.status === "draft" && (
              <Button
                variant="primary"
                onClick={() => transitionPO({ poId: po.id, status: "pending_approval" })}
                disabled={transitioning}
              >
                <Clock className="size-4 mr-1.5" />
                Submit for Approval
              </Button>
            )}

            {po.status === "pending_approval" && canApprove && (
              <Button
                variant="primary"
                onClick={() => transitionPO({ poId: po.id, status: "approved" })}
                disabled={transitioning}
              >
                <Check className="size-4 mr-1.5" />
                Approve Purchase Order
              </Button>
            )}

            {po.status === "approved" && (
              <Button
                variant="primary"
                onClick={() => transitionPO({ poId: po.id, status: "sent" })}
                disabled={transitioning}
              >
                <Send className="size-4 mr-1.5" />
                Mark as Sent to Vendor
              </Button>
            )}

            {(po.status === "sent" || po.status === "partially_received") && (
              <Button variant="primary" onClick={() => { setGrnKey(`grn-${crypto.randomUUID()}`); setGrnDialogOpen(true); }}>
                <Package className="size-4 mr-1.5" />
                Receive Goods (GRN)
              </Button>
            )}

            <Button
              variant="secondary"
              onClick={() => transitionPO({ poId: po.id, status: "cancelled" })}
              disabled={transitioning}
            >
              <XCircle className="size-4 mr-1.5 text-red-600" />
              Cancel Order
            </Button>
          </div>
        )}
      </div>

      {/* PO Overview Card */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-extrabold">{po.poNumber}</span>
              {renderStatusBadge(po.status)}
            </div>
          }
          description={`Created on ${new Date(po.createdAt).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })} by ${po.createdByName || "Staff"}`}
        />
        <CardBody className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Supplier Vendor</p>
            <p className="font-bold text-ink mt-1 text-base">{po.supplierName}</p>
            {po.supplierPhone && <p className="text-xs text-muted mt-0.5">{po.supplierPhone}</p>}
            {po.supplierEmail && <p className="text-xs text-muted">{po.supplierEmail}</p>}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Destination Location</p>
            <p className="font-bold text-ink mt-1 text-base">{po.deliveryLocationName || "Primary Hub"}</p>
            <p className="text-xs text-muted mt-0.5">
              Expected On: {po.expectedOn ? new Date(po.expectedOn).toLocaleDateString("en-IN") : "Not specified"}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Ordered Amount</p>
            <p className="font-extrabold text-ink mt-1 text-xl tabular">
              ₹{(po.orderedTotalPaise / 100).toFixed(2)}
            </p>
            <p className="text-xs text-muted mt-0.5">{lines.length} catalog items</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Received Amount</p>
            <p className="font-extrabold text-lime-700 mt-1 text-xl tabular">
              ₹{(po.receivedTotalPaise / 100).toFixed(2)}
            </p>
            <p className="text-xs text-muted mt-0.5">{receipts.length} GRN receipt(s)</p>
          </div>
        </CardBody>
      </Card>

      {/* Lines Table */}
      <Card>
        <CardHeader
          title="Purchase Order Line Items"
          description="Detailed breakdown of items, units, quantities ordered, and fulfillment status."
        />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase text-muted">
                <tr>
                  <th className="px-5 py-3">Ingredient Item</th>
                  <th className="px-5 py-3">Purchase Pack</th>
                  <th className="px-5 py-3">Pack Factor</th>
                  <th className="px-5 py-3">Ordered Qty</th>
                  <th className="px-5 py-3">Received Qty</th>
                  <th className="px-5 py-3">Remaining</th>
                  <th className="px-5 py-3">Unit Price</th>
                  <th className="px-5 py-3 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {lines.map((l) => {
                  const remaining = Math.max(0, l.quantityOrdered - l.quantityReceived);
                  const isDone = remaining === 0;

                  return (
                    <tr key={l.id} className="hover:bg-canvas/50">
                      <td className="px-5 py-3.5 font-medium text-ink">{l.ingredientName}</td>
                      <td className="px-5 py-3.5 text-muted">{l.purchaseUnit}</td>
                      <td className="px-5 py-3.5 text-xs text-muted">
                        1 {l.purchaseUnit} = {l.unitFactor} {l.baseUnit}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-ink tabular">{l.quantityOrdered}</td>
                      <td className="px-5 py-3.5 font-bold text-lime-700 tabular">{l.quantityReceived}</td>
                      <td className="px-5 py-3.5 tabular">
                        {isDone ? (
                          <span className="inline-flex items-center gap-1 text-xs text-lime-700 font-medium">
                            <CheckCircle2 className="size-3.5" /> Fulfilled
                          </span>
                        ) : (
                          <span className="font-semibold text-amber-800">{remaining}</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 tabular text-muted">₹{(l.unitPricePaise / 100).toFixed(2)}</td>
                      <td className="px-5 py-3.5 text-right font-bold text-ink tabular">
                        ₹{((l.quantityOrdered * l.unitPricePaise) / 100).toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {/* Goods Receipts Log */}
      <Card>
        <CardHeader
          title={`Goods Receipts History (${receipts.length})`}
          description="Auditable log of shipments accepted, recorded in stock movement ledger, and added to on-hand inventory."
        />
        <CardBody className="p-0">
          {receipts.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted">
              No goods received against this purchase order yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase text-muted">
                  <tr>
                    <th className="px-5 py-3">Receipt Date</th>
                    <th className="px-5 py-3">Document Reference</th>
                    <th className="px-5 py-3">Received By</th>
                    <th className="px-5 py-3">Notes</th>
                    <th className="px-5 py-3 text-right">Total Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {receipts.map((r) => (
                    <tr key={r.id} className="hover:bg-canvas/50">
                      <td className="px-5 py-3.5 whitespace-nowrap text-xs text-muted">
                        <div className="font-medium text-ink">
                          {new Date(r.receivedAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                        <div>{new Date(r.receivedAt).toLocaleTimeString("en-IN")}</div>
                      </td>
                      <td className="px-5 py-3.5 font-mono font-medium text-ink">
                        {r.supplierDocumentRef || "—"}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted">{r.receivedByName || "Staff"}</td>
                      <td className="px-5 py-3.5 text-xs text-muted max-w-xs truncate">{r.notes || "—"}</td>
                      <td className="px-5 py-3.5 text-right font-bold text-lime-800 tabular">
                        ₹{(r.totalPaise / 100).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Receive Goods Dialog */}
      <Dialog
        open={grnDialogOpen}
        onClose={() => setGrnDialogOpen(false)}
        title="Receive Goods (GRN)"
        description="Verify physical delivered quantities. Inventory balances and weighted average costs are updated immediately."
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setGrnDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleReceiveGoods} disabled={receivingGoods}>
              {receivingGoods ? "Accepting GRN..." : "Confirm Goods Receipt"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Receiving Storage Location *
              </label>
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Supplier Delivery Note / Chalan / Invoice #
              </label>
              <input
                type="text"
                placeholder="e.g. DN-2026-9812"
                value={docRef}
                onChange={(e) => setDocRef(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          {/* Quantities Table */}
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-2">
              Delivered Quantities & Expiry Dates
            </label>
            <div className="overflow-x-auto rounded-lg border border-line bg-surface">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-canvas text-muted font-semibold">
                  <tr>
                    <th className="px-3 py-2">Ingredient</th>
                    <th className="px-3 py-2">Ordered</th>
                    <th className="px-3 py-2">Already Received</th>
                    <th className="px-3 py-2">Receiving Now</th>
                    <th className="px-3 py-2">Unit</th>
                    <th className="px-3 py-2">Expiry Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {lines.map((l) => {
                    const current = receivedQuantities[l.id] || { qty: 0, expiry: "" };
                    return (
                      <tr key={l.id}>
                        <td className="p-2.5 font-medium text-ink">{l.ingredientName}</td>
                        <td className="p-2.5 text-muted tabular">{l.quantityOrdered}</td>
                        <td className="p-2.5 text-muted tabular">{l.quantityReceived}</td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={current.qty}
                            onChange={(e) =>
                              setReceivedQuantities({
                                ...receivedQuantities,
                                [l.id]: { ...current, qty: parseFloat(e.target.value) || 0 },
                              })
                            }
                            className="w-24 rounded border border-line px-2 py-1 text-xs font-bold text-ink"
                          />
                        </td>
                        <td className="p-2.5 text-muted">{l.purchaseUnit}</td>
                        <td className="p-2.5">
                          <input
                            type="date"
                            value={current.expiry}
                            onChange={(e) =>
                              setReceivedQuantities({
                                ...receivedQuantities,
                                [l.id]: { ...current, expiry: e.target.value },
                              })
                            }
                            className="rounded border border-line px-2 py-1 text-xs bg-surface"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Optional Invoice Creation */}
          <div className="rounded-xl border border-line bg-canvas/30 p-3.5 space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={createInvoice}
                onChange={(e) => setCreateInvoice(e.target.checked)}
                className="rounded border-line text-brand-700"
              />
              Generate Purchase Invoice against this receipt immediately
            </label>
            {createInvoice && (
              <div className="grid gap-3 sm:grid-cols-2 pt-2">
                <div>
                  <label className="block text-xs text-muted mb-1">Invoice Number *</label>
                  <input
                    type="text"
                    placeholder="e.g. INV-2026-0045"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full rounded border border-line px-2.5 py-1 text-xs bg-surface"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1">GST Tax Amount (₹)</label>
                  <input
                    type="number"
                    step="any"
                    value={invoiceTaxRs}
                    onChange={(e) => setInvoiceTaxRs(e.target.value)}
                    className="w-full rounded border border-line px-2.5 py-1 text-xs bg-surface"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Receipt Notes</label>
            <textarea
              rows={2}
              value={grnNotes}
              onChange={(e) => setGrnNotes(e.target.value)}
              placeholder="e.g. Temperature checked at 4°C, seal intact on delivery truck..."
              className="w-full rounded-lg border border-line px-3 py-1.5 text-xs focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
