"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, FileText, Plus, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { useRouter } from "next/navigation";
import { createPOAction } from "./actions";

export type PORow = {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  status: string;
  deliveryLocationId: string | null;
  deliveryLocationName: string | null;
  expectedOn: string | null;
  orderedTotalPaise: number;
  receivedTotalPaise: number;
  createdAt: Date;
};

export type SupplierOption = {
  id: string;
  name: string;
};

export type LocationOption = {
  id: string;
  name: string;
};

export type IngredientOption = {
  id: string;
  name: string;
  baseUnit: string;
};

export function POTable({
  purchaseOrders,
  suppliers,
  locations,
  ingredients,
  canManage,
}: {
  purchaseOrders: PORow[];
  suppliers: SupplierOption[];
  locations: LocationOption[];
  ingredients: IngredientOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Create PO dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || "");
  const [locationId, setLocationId] = useState(locations[0]?.id || "");
  const [expectedOn, setExpectedOn] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<
    { ingredientId: string; purchaseUnit: string; unitFactor: number; quantityOrdered: number; unitPriceRs: string }[]
  >([
    {
      ingredientId: ingredients[0]?.id || "",
      purchaseUnit: "kg",
      unitFactor: 1000,
      quantityOrdered: 10,
      unitPriceRs: "150",
    },
  ]);

  const { run: createPO, pending: creatingPO } = useAction(createPOAction, {
    onSuccess: (data) => {
      setCreateDialogOpen(false);
      toast({ tone: "success", message: `Purchase Order ${data?.poNumber} created.` });
      if (data?.id) router.push(`/purchasing/${data.id}`);
    },
  });

  const addLine = () => {
    if (ingredients.length === 0) return;
    setLines([
      ...lines,
      {
        ingredientId: ingredients[0].id,
        purchaseUnit: "kg",
        unitFactor: 1000,
        quantityOrdered: 5,
        unitPriceRs: "100",
      },
    ]);
  };

  const removeLine = (idx: number) => {
    setLines(lines.filter((_, i) => i !== idx));
  };

  const updateLine = (idx: number, patch: Partial<(typeof lines)[0]>) => {
    const next = [...lines];
    next[idx] = { ...next[idx], ...patch };
    setLines(next);
  };

  const handleCreatePO = () => {
    if (!supplierId || lines.length === 0) return;
    createPO({
      supplierId,
      deliveryLocationId: locationId || null,
      expectedOn: expectedOn || null,
      notes: notes.trim() || null,
      lines: lines.map((l) => ({
        ingredientId: l.ingredientId,
        purchaseUnit: l.purchaseUnit,
        unitFactor: l.unitFactor,
        quantityOrdered: l.quantityOrdered,
        unitPricePaise: Math.round(parseFloat(l.unitPriceRs) * 100),
      })),
    });
  };

  const filtered = useMemo(() => {
    return purchaseOrders.filter((po) => {
      const matchSearch =
        !search ||
        po.poNumber.toLowerCase().includes(search.toLowerCase()) ||
        po.supplierName.toLowerCase().includes(search.toLowerCase());
      const matchStatus = statusFilter === "all" || po.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [purchaseOrders, search, statusFilter]);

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

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <ShoppingCart className="size-5 text-brand-700" />
              <span>Purchase Orders & Reordering ({purchaseOrders.length})</span>
            </div>
          }
          description="Create purchase orders, track supplier deliveries, and receive inventory directly into stock ledger."
          actions={
            canManage ? (
              <Button onClick={() => setCreateDialogOpen(true)} variant="primary">
                <Plus className="size-4 mr-1.5" />
                New Purchase Order
              </Button>
            ) : null
          }
        />
        <CardBody className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-line bg-canvas/30">
            <input
              type="text"
              placeholder="Search by PO number or supplier name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full max-w-xs rounded-lg border border-line bg-surface px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="pending_approval">Pending Approval</option>
                <option value="approved">Approved</option>
                <option value="sent">Sent</option>
                <option value="partially_received">Partially Received</option>
                <option value="received">Received</option>
                <option value="closed">Closed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-12 text-center text-muted">
              <FileText className="size-10 mx-auto mb-3 opacity-30 text-brand-700" />
              <p className="font-medium text-ink">No purchase orders found</p>
              <p className="text-sm mt-1">Issue purchase orders to restock ingredients and packaging from vendors.</p>
              {canManage && (
                <Button onClick={() => setCreateDialogOpen(true)} variant="primary" className="mt-4">
                  <Plus className="size-4 mr-1.5" />
                  Create First PO
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase text-muted">
                  <tr>
                    <th className="px-5 py-3">PO Number</th>
                    <th className="px-5 py-3">Supplier</th>
                    <th className="px-5 py-3">Delivery Location</th>
                    <th className="px-5 py-3">Expected Date</th>
                    <th className="px-5 py-3">Ordered Total</th>
                    <th className="px-5 py-3">Received Total</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((po) => (
                    <tr key={po.id} className="hover:bg-canvas/50 transition-colors">
                      <td className="px-5 py-3.5 font-mono font-bold text-ink">
                        <Link href={`/purchasing/${po.id}`} className="hover:text-brand-700 hover:underline">
                          {po.poNumber}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-ink">{po.supplierName}</td>
                      <td className="px-5 py-3.5 text-muted">{po.deliveryLocationName || "Primary Hub"}</td>
                      <td className="px-5 py-3.5 text-xs text-muted">
                        {po.expectedOn ? new Date(po.expectedOn).toLocaleDateString("en-IN") : "Not specified"}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-ink tabular">
                        ₹{(po.orderedTotalPaise / 100).toFixed(2)}
                      </td>
                      <td className="px-5 py-3.5 text-muted tabular">
                        ₹{(po.receivedTotalPaise / 100).toFixed(2)}
                      </td>
                      <td className="px-5 py-3.5">{renderStatusBadge(po.status)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/purchasing/${po.id}`}
                          className="inline-flex items-center text-xs font-medium text-brand-700 hover:underline"
                        >
                          View PO <ArrowUpRight className="size-3.5 ml-1" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* New PO Dialog */}
      <Dialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        title="Create Purchase Order"
        description="Draft a formal reorder request for supplier ingredients and supplies."
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleCreatePO} disabled={creatingPO || lines.length === 0}>
              {creatingPO ? "Generating PO..." : "Create Purchase Order"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Supplier *</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Delivery Destination</label>
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Expected Delivery Date</label>
              <input
                type="date"
                value={expectedOn}
                onChange={(e) => setExpectedOn(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-sm bg-surface"
              />
            </div>
          </div>

          {/* Line Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-ink uppercase">Order Line Items ({lines.length})</label>
              <Button size="sm" variant="secondary" onClick={addLine}>
                <Plus className="size-3.5 mr-1" />
                Add Item
              </Button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-line bg-surface">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-canvas text-muted font-semibold">
                  <tr>
                    <th className="px-3 py-2">Ingredient</th>
                    <th className="px-3 py-2">Purchase Unit</th>
                    <th className="px-3 py-2">Pack Factor (base units)</th>
                    <th className="px-3 py-2">Quantity</th>
                    <th className="px-3 py-2">Unit Price (₹)</th>
                    <th className="px-3 py-2">Line Total</th>
                    <th className="px-3 py-2 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {lines.map((l, idx) => {
                    const lineTotal = l.quantityOrdered * (parseFloat(l.unitPriceRs) || 0);
                    return (
                      <tr key={idx}>
                        <td className="p-2">
                          <select
                            value={l.ingredientId}
                            onChange={(e) => updateLine(idx, { ingredientId: e.target.value })}
                            className="w-full rounded border border-line px-2 py-1 text-xs bg-surface"
                          >
                            {ingredients.map((ing) => (
                              <option key={ing.id} value={ing.id}>
                                {ing.name} ({ing.baseUnit})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={l.purchaseUnit}
                            onChange={(e) => updateLine(idx, { purchaseUnit: e.target.value })}
                            className="w-20 rounded border border-line px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            value={l.unitFactor}
                            onChange={(e) => updateLine(idx, { unitFactor: parseFloat(e.target.value) || 1 })}
                            className="w-24 rounded border border-line px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            min="0.1"
                            value={l.quantityOrdered}
                            onChange={(e) => updateLine(idx, { quantityOrdered: parseFloat(e.target.value) || 1 })}
                            className="w-20 rounded border border-line px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={l.unitPriceRs}
                            onChange={(e) => updateLine(idx, { unitPriceRs: e.target.value })}
                            className="w-24 rounded border border-line px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="p-2 font-bold tabular text-ink">₹{lineTotal.toFixed(2)}</td>
                        <td className="p-2 text-right">
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeLine(idx)}
                              className="text-red-600 hover:underline"
                            >
                              ✕
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2 text-sm font-bold text-ink">
              Total Order Amount: ₹
              {lines
                .reduce((acc, cur) => acc + cur.quantityOrdered * (parseFloat(cur.unitPriceRs) || 0), 0)
                .toFixed(2)}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Notes / Special Instructions</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Deliver before 10 AM, check expiry dates > 60 days on dairy..."
              className="w-full rounded-lg border border-line px-3 py-1.5 text-xs focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
