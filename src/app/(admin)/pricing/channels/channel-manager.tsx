"use client";

import { useState } from "react";
import { AlertCircle, Edit2, Package, Plus, ShieldCheck, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { saveChannelAction, createChannelAction } from "../actions";

export type ChannelPackagingItem = {
  ingredientId: string;
  ingredientName: string;
  quantityPerOrder: number;
};

export type FullChannel = {
  id: string;
  name: string;
  code: string;
  kind: "direct" | "marketplace" | "catering";
  provider: string | null;
  isActive: boolean;
  commissionBps: number;
  commissionBasis: "gross_incl_tax" | "subtotal_ex_tax" | "net_after_discount_ex_tax";
  fixedFeePerOrderPaise: number;
  taxOnCommissionBps: number;
  paymentFeeBps: number;
  packagingChargePaise: number;
  commissionVerified: boolean;
  commissionNotes: string | null;
  packaging: ChannelPackagingItem[];
};

export type IngredientOption = {
  id: string;
  name: string;
  unit: string;
};

export function ChannelManager({
  channels,
  packagingIngredients,
  canManage,
}: {
  channels: FullChannel[];
  packagingIngredients: IngredientOption[];
  canManage: boolean;
}) {
  const toast = useToast();
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<FullChannel | null>(null);

  // Edit form state
  const [name, setName] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [commissionPct, setCommissionPct] = useState("0");
  const [commissionBasis, setCommissionBasis] = useState<"gross_incl_tax" | "subtotal_ex_tax" | "net_after_discount_ex_tax">("subtotal_ex_tax");
  const [fixedFeeRs, setFixedFeeRs] = useState("0");
  const [taxOnCommissionPct, setTaxOnCommissionPct] = useState("18");
  const [paymentFeePct, setPaymentFeePct] = useState("0");
  const [packagingChargeRs, setPackagingChargeRs] = useState("0");
  const [commissionVerified, setCommissionVerified] = useState(false);
  const [commissionNotes, setCommissionNotes] = useState("");
  const [packagingList, setPackagingList] = useState<{ ingredientId: string; quantityPerOrder: number }[]>([]);

  // Create channel form state
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelCode, setNewChannelCode] = useState("");
  const [newChannelKind, setNewChannelKind] = useState<"direct" | "marketplace" | "catering">("direct");

  const { run: saveChannel, pending: savingChannel } = useAction(saveChannelAction, {
    onSuccess: () => {
      setEditDialogOpen(false);
      toast({ tone: "success", message: "Channel configuration updated." });
    },
  });

  const { run: createChannel, pending: creatingChannel } = useAction(createChannelAction, {
    onSuccess: () => {
      setCreateDialogOpen(false);
      toast({ tone: "success", message: "New sales channel created." });
    },
  });

  const openEdit = (c: FullChannel) => {
    setEditingChannel(c);
    setName(c.name);
    setIsActive(c.isActive);
    setCommissionPct((c.commissionBps / 100).toString());
    setCommissionBasis(c.commissionBasis);
    setFixedFeeRs((c.fixedFeePerOrderPaise / 100).toString());
    setTaxOnCommissionPct((c.taxOnCommissionBps / 100).toString());
    setPaymentFeePct((c.paymentFeeBps / 100).toString());
    setPackagingChargeRs((c.packagingChargePaise / 100).toString());
    setCommissionVerified(c.commissionVerified);
    setCommissionNotes(c.commissionNotes || "");
    setPackagingList(c.packaging.map((p) => ({ ingredientId: p.ingredientId, quantityPerOrder: p.quantityPerOrder })));
    setEditDialogOpen(true);
  };

  const handleSaveChannel = () => {
    if (!editingChannel) return;
    const commBps = Math.round((parseFloat(commissionPct) || 0) * 100);
    const fixedPaise = Math.round((parseFloat(fixedFeeRs) || 0) * 100);
    const taxOnCommBps = Math.round((parseFloat(taxOnCommissionPct) || 0) * 100);
    const payFeeBps = Math.round((parseFloat(paymentFeePct) || 0) * 100);
    const pkgChargePaise = Math.round((parseFloat(packagingChargeRs) || 0) * 100);

    saveChannel({
      id: editingChannel.id,
      name,
      isActive,
      commissionBps: commBps,
      commissionBasis,
      fixedFeePerOrderPaise: fixedPaise,
      taxOnCommissionBps: taxOnCommBps,
      paymentFeeBps: payFeeBps,
      packagingChargePaise: pkgChargePaise,
      commissionVerified,
      commissionNotes: commissionNotes.trim() || null,
      packaging: packagingList.filter((p) => p.ingredientId && p.quantityPerOrder > 0),
    });
  };

  const handleCreateChannel = () => {
    if (!newChannelName.trim() || !newChannelCode.trim()) return;
    createChannel({
      name: newChannelName.trim(),
      code: newChannelCode.trim().toLowerCase(),
      kind: newChannelKind,
    });
  };

  const addPackagingItem = () => {
    if (packagingIngredients.length === 0) return;
    setPackagingList([...packagingList, { ingredientId: packagingIngredients[0].id, quantityPerOrder: 1 }]);
  };

  const removePackagingItem = (idx: number) => {
    setPackagingList(packagingList.filter((_, i) => i !== idx));
  };

  const updatePackagingItem = (idx: number, ingredientId: string, quantityPerOrder: number) => {
    const next = [...packagingList];
    next[idx] = { ingredientId, quantityPerOrder };
    setPackagingList(next);
  };

  return (
    <div className="space-y-6">
      {/* Top Section */}
      <Card>
        <CardHeader
          title="Sales Channels & Fee Configurations"
          description="Manage commission rates, contract basis, per-order fixed fees, and automatic packaging inventory depletion per channel."
          actions={
            canManage ? (
              <Button onClick={() => setCreateDialogOpen(true)} variant="primary">
                <Plus className="size-4 mr-1.5" />
                Add Sales Channel
              </Button>
            ) : null
          }
        />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase text-muted">
                <tr>
                  <th className="px-5 py-3">Channel</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Commission & Basis</th>
                  <th className="px-5 py-3">Fixed Fee / Order</th>
                  <th className="px-5 py-3">Packaging Depletion</th>
                  <th className="px-5 py-3">Agreement Verified</th>
                  <th className="px-5 py-3">Status</th>
                  {canManage && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {channels.map((c) => (
                  <tr key={c.id} className="hover:bg-canvas/50 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-ink">
                      <div className="flex items-center gap-2">
                        <Store className="size-4 text-brand-700" />
                        <div>
                          <span>{c.name}</span>
                          <span className="ml-1.5 font-mono text-xs text-muted">({c.code})</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={c.kind === "marketplace" ? "amber" : "blue"}>
                        {c.kind}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-ink">
                        {(c.commissionBps / 100).toFixed(1)}%
                        {c.taxOnCommissionBps > 0 && (
                          <span className="text-xs font-normal text-muted ml-1">(+18% GST)</span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted capitalize">
                        Basis: {c.commissionBasis.replace(/_/g, " ")}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 tabular">
                      <div className="font-medium text-ink">₹{(c.fixedFeePerOrderPaise / 100).toFixed(0)}</div>
                      {c.paymentFeeBps > 0 && (
                        <div className="text-[11px] text-muted">
                          +{(c.paymentFeeBps / 100).toFixed(1)}% payment gateway
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-muted">
                      {c.packaging.length > 0 ? (
                        <div className="space-y-0.5">
                          {c.packaging.map((p, idx) => (
                            <div key={idx} className="flex items-center gap-1 font-medium text-ink">
                              <Package className="size-3 text-muted" />
                              <span>
                                {p.quantityPerOrder}× {p.ingredientName}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted italic">None configured</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      {c.commissionVerified ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md">
                          <ShieldCheck className="size-3.5 text-emerald-600" />
                          Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md">
                          <AlertCircle className="size-3.5 text-amber-600" />
                          Unverified
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={c.isActive ? "green" : "neutral"}>
                        {c.isActive ? "Active" : "Disabled"}
                      </Badge>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3.5 text-right">
                        <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>
                          <Edit2 className="size-3.5 mr-1" />
                          Configure
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {/* Edit Channel Dialog */}
      <Dialog
        open={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        title={`Configure Channel: ${editingChannel?.name}`}
        description="Set verified fee schedules, aggregator contract terms, and auto-depleted packaging materials."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveChannel} disabled={savingChannel}>
              {savingChannel ? "Saving..." : "Save Channel Fees"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Channel Display Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center pt-6">
              <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-line text-brand-700"
                />
                Channel is active for orders & menu publishing
              </label>
            </div>
          </div>

          {/* Commission & Basis */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Commission Rate (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={commissionPct}
                onChange={(e) => setCommissionPct(e.target.value)}
                placeholder="e.g. 23.5"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Commission Basis</label>
              <select
                value={commissionBasis}
                onChange={(e) => setCommissionBasis(e.target.value as "gross_incl_tax" | "subtotal_ex_tax" | "net_after_discount_ex_tax")}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
              >
                <option value="subtotal_ex_tax">Subtotal Ex-Tax</option>
                <option value="gross_incl_tax">Gross Incl-Tax (Customer Price)</option>
                <option value="net_after_discount_ex_tax">Net After Discount Ex-Tax</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">GST on Commission (%)</label>
              <input
                type="number"
                step="1"
                value={taxOnCommissionPct}
                onChange={(e) => setTaxOnCommissionPct(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Other Fees */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Fixed Fee / Order (₹)</label>
              <input
                type="number"
                step="1"
                min="0"
                value={fixedFeeRs}
                onChange={(e) => setFixedFeeRs(e.target.value)}
                placeholder="e.g. 5"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Payment Fee (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={paymentFeePct}
                onChange={(e) => setPaymentFeePct(e.target.value)}
                placeholder="e.g. 1.84"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Packaging Charge (₹)</label>
              <input
                type="number"
                step="1"
                min="0"
                value={packagingChargeRs}
                onChange={(e) => setPackagingChargeRs(e.target.value)}
                placeholder="e.g. 15"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Verification & Contract Notes */}
          <div className="rounded-xl border border-line bg-canvas/30 p-3.5 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="verifyCheck"
                checked={commissionVerified}
                onChange={(e) => setCommissionVerified(e.target.checked)}
                className="rounded border-line text-brand-700"
              />
              <label htmlFor="verifyCheck" className="text-sm font-medium text-ink cursor-pointer">
                Verified against current merchant contract agreement
              </label>
            </div>
            <textarea
              rows={2}
              placeholder="Contract notes, e.g. 'Signed addendum with Swiggy on 1st March 2026: 23% + 18% GST, Rs 3.50 tech fee'."
              value={commissionNotes}
              onChange={(e) => setCommissionNotes(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-1.5 text-xs focus:border-brand-500 focus:outline-none bg-surface"
            />
          </div>

          {/* Packaging Depletion */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ink uppercase">
                Per-Order Packaging Items (Auto-Deducted)
              </label>
              <Button size="sm" variant="ghost" onClick={addPackagingItem}>
                <Plus className="size-3.5 mr-1" />
                Add Material
              </Button>
            </div>
            {packagingList.length === 0 ? (
              <p className="text-xs text-muted italic">No packaging materials tied to this channel.</p>
            ) : (
              <div className="space-y-2">
                {packagingList.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={item.ingredientId}
                      onChange={(e) => updatePackagingItem(idx, e.target.value, item.quantityPerOrder)}
                      className="flex-1 rounded-lg border border-line px-3 py-1.5 text-sm bg-surface"
                    >
                      {packagingIngredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} ({ing.unit})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      max="10"
                      value={item.quantityPerOrder}
                      onChange={(e) => updatePackagingItem(idx, item.ingredientId, parseInt(e.target.value) || 1)}
                      className="w-20 rounded-lg border border-line px-2 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => removePackagingItem(idx)}
                      className="text-xs text-red-600 hover:underline px-1"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Dialog>

      {/* Create Channel Dialog */}
      <Dialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        title="Create New Sales Channel"
        description="Add a new ordering channel (e.g. Corporate Catering, Private Event Booth, or new aggregator)."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleCreateChannel}
              disabled={creatingChannel || !newChannelName.trim() || !newChannelCode.trim()}
            >
              {creatingChannel ? "Creating..." : "Create Channel"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Channel Name *</label>
            <input
              type="text"
              placeholder="e.g. Corporate Catering"
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Unique Code *</label>
            <input
              type="text"
              placeholder="e.g. catering_direct"
              value={newChannelCode}
              onChange={(e) => setNewChannelCode(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none font-mono"
            />
            <p className="text-[11px] text-muted mt-1">Lowercase letters, numbers, and underscores only.</p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Channel Kind</label>
            <select
              value={newChannelKind}
              onChange={(e) => setNewChannelKind(e.target.value as "direct" | "marketplace" | "catering")}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
            >
              <option value="direct">Direct (POS, Self-Service, Truck Counter)</option>
              <option value="marketplace">Marketplace Aggregator (Swiggy, Zomato, etc.)</option>
              <option value="catering">Catering & Event Bookings</option>
            </select>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
