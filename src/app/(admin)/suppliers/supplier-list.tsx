"use client";

import { useMemo, useState } from "react";
import { Building2, ChevronDown, ChevronRight, Edit2, Mail, Phone, Plus, Tag, Trash2, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { deleteSupplierItemAction, saveSupplierAction, saveSupplierItemAction } from "./actions";

export type SupplierRow = {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  taxRegistrationNumber: string | null;
  paymentTermsDays: number;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
};

export type IngredientOption = {
  id: string;
  name: string;
  baseUnit: string;
};

export type SupplierItemRow = {
  id: string;
  supplierId: string;
  ingredientId: string;
  ingredientName: string;
  baseUnit: string;
  supplierSku: string | null;
  purchaseUnit: string;
  unitFactor: number;
  pricePaise: number;
};

export function SupplierList({
  suppliers,
  supplierItems,
  ingredients,
  canManage,
}: {
  suppliers: SupplierRow[];
  supplierItems: SupplierItemRow[];
  ingredients: IngredientOption[];
  canManage: boolean;
}) {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [expandedSupplierId, setExpandedSupplierId] = useState<string | null>(null);

  // Supplier modal
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierRow | null>(null);
  const [name, setName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [taxReg, setTaxReg] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("0");
  const [notes, setNotes] = useState("");
  const [isActive, setIsActive] = useState(true);

  // Item modal
  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [activeSupplierId, setActiveSupplierId] = useState<string>("");
  const [selectedIngredientId, setSelectedIngredientId] = useState<string>("");
  const [purchaseUnit, setPurchaseUnit] = useState("kg");
  const [unitFactor, setUnitFactor] = useState("1000");
  const [priceRs, setPriceRs] = useState("");
  const [sku, setSku] = useState("");

  const { run: saveSupplier, pending: savingSupplier } = useAction(saveSupplierAction, {
    onSuccess: () => {
      setSupplierDialogOpen(false);
      toast({ tone: "success", message: "Supplier saved successfully." });
    },
  });

  const { run: saveItem, pending: savingItem } = useAction(saveSupplierItemAction, {
    onSuccess: () => {
      setItemDialogOpen(false);
      toast({ tone: "success", message: "Supplier item price saved." });
    },
  });

  const { run: deleteItem } = useAction(deleteSupplierItemAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Item removed from supplier catalog." });
    },
  });

  const openCreateSupplier = () => {
    setEditingSupplier(null);
    setName("");
    setContactName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setTaxReg("");
    setPaymentTerms("0");
    setNotes("");
    setIsActive(true);
    setSupplierDialogOpen(true);
  };

  const openEditSupplier = (s: SupplierRow) => {
    setEditingSupplier(s);
    setName(s.name);
    setContactName(s.contactName || "");
    setPhone(s.phone || "");
    setEmail(s.email || "");
    setAddress(s.address || "");
    setTaxReg(s.taxRegistrationNumber || "");
    setPaymentTerms(s.paymentTermsDays.toString());
    setNotes(s.notes || "");
    setIsActive(s.isActive);
    setSupplierDialogOpen(true);
  };

  const handleSaveSupplier = () => {
    if (!name.trim()) return;
    saveSupplier({
      id: editingSupplier?.id,
      name: name.trim(),
      contactName: contactName.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      address: address.trim() || null,
      taxRegistrationNumber: taxReg.trim() || null,
      paymentTermsDays: parseInt(paymentTerms) || 0,
      notes: notes.trim() || null,
      isActive,
    });
  };

  const openAddItem = (supplierId: string) => {
    setActiveSupplierId(supplierId);
    setSelectedIngredientId(ingredients[0]?.id || "");
    setPurchaseUnit("kg");
    setUnitFactor("1000");
    setPriceRs("");
    setSku("");
    setItemDialogOpen(true);
  };

  const handleSaveItem = () => {
    if (!activeSupplierId || !selectedIngredientId || !priceRs) return;
    saveItem({
      supplierId: activeSupplierId,
      ingredientId: selectedIngredientId,
      purchaseUnit: purchaseUnit.trim(),
      unitFactor: parseFloat(unitFactor) || 1,
      pricePaise: Math.round(parseFloat(priceRs) * 100),
      supplierSku: sku.trim() || null,
    });
  };

  const filtered = useMemo(() => {
    return suppliers.filter((s) => {
      const q = search.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        (s.contactName && s.contactName.toLowerCase().includes(q)) ||
        (s.phone && s.phone.includes(q))
      );
    });
  }, [suppliers, search]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <Building2 className="size-5 text-brand-700" />
              <span>Approved Food & Supply Vendors ({suppliers.length})</span>
            </div>
          }
          description="Manage supplier directory, GSTIN details, payment terms, and negotiated purchase item price lists."
          actions={
            canManage ? (
              <Button onClick={openCreateSupplier} variant="primary">
                <Plus className="size-4 mr-1.5" />
                Add Supplier
              </Button>
            ) : null
          }
        />
        <CardBody className="p-0">
          <div className="p-4 border-b border-line bg-canvas/30">
            <input
              type="text"
              placeholder="Search suppliers by company name, contact, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full max-w-md rounded-lg border border-line bg-surface px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="p-12 text-center text-muted">
              <Truck className="size-10 mx-auto mb-3 opacity-30 text-brand-700" />
              <p className="font-medium text-ink">No suppliers found</p>
              <p className="text-sm mt-1">Add vendor companies and contact records to start creating purchase orders.</p>
              {canManage && (
                <Button onClick={openCreateSupplier} variant="primary" className="mt-4">
                  <Plus className="size-4 mr-1.5" />
                  Add First Supplier
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-line">
              {filtered.map((s) => {
                const isExpanded = expandedSupplierId === s.id;
                const items = supplierItems.filter((it) => it.supplierId === s.id);

                return (
                  <div key={s.id} className="transition-colors hover:bg-canvas/30">
                    <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setExpandedSupplierId(isExpanded ? null : s.id)}
                          className="mt-1 rounded-md p-0.5 text-muted hover:bg-canvas hover:text-ink"
                        >
                          {isExpanded ? <ChevronDown className="size-5" /> : <ChevronRight className="size-5" />}
                        </button>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-ink text-base">{s.name}</h3>
                            <Badge tone={s.isActive ? "green" : "neutral"}>
                              {s.isActive ? "Active Vendor" : "Inactive"}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted mt-1">
                            {s.contactName && <span>Contact: {s.contactName}</span>}
                            {s.phone && (
                              <span className="flex items-center gap-1">
                                <Phone className="size-3" /> {s.phone}
                              </span>
                            )}
                            {s.email && (
                              <span className="flex items-center gap-1">
                                <Mail className="size-3" /> {s.email}
                              </span>
                            )}
                            {s.taxRegistrationNumber && (
                              <span className="font-mono">GSTIN: {s.taxRegistrationNumber}</span>
                            )}
                            <span>Terms: {s.paymentTermsDays === 0 ? "Due on receipt" : `Net ${s.paymentTermsDays} days`}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setExpandedSupplierId(isExpanded ? null : s.id)}
                        >
                          <Tag className="size-3.5 mr-1 text-brand-700" />
                          Price List ({items.length})
                        </Button>
                        {canManage && (
                          <Button size="sm" variant="ghost" onClick={() => openEditSupplier(s)}>
                            <Edit2 className="size-3.5 mr-1" />
                            Edit
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Expandable Price List Table */}
                    {isExpanded && (
                      <div className="bg-canvas/60 border-t border-line px-5 py-4">
                        <div className="flex items-center justify-between mb-3">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-ink">
                            Negotiated Item Price Catalog ({items.length})
                          </h4>
                          {canManage && (
                            <Button size="sm" variant="secondary" onClick={() => openAddItem(s.id)}>
                              <Plus className="size-3.5 mr-1" />
                              Add Catalog Item
                            </Button>
                          )}
                        </div>

                        {items.length === 0 ? (
                          <p className="text-xs text-muted italic py-2">
                            No ingredients linked to this vendor yet. Add catalog items to automate purchase order pricing.
                          </p>
                        ) : (
                          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
                            <table className="w-full text-left text-xs">
                              <thead className="border-b border-line bg-canvas text-muted font-semibold">
                                <tr>
                                  <th className="px-4 py-2">Ingredient</th>
                                  <th className="px-4 py-2">Supplier SKU</th>
                                  <th className="px-4 py-2">Purchase Unit</th>
                                  <th className="px-4 py-2">Conversion Factor</th>
                                  <th className="px-4 py-2">Negotiated Price</th>
                                  <th className="px-4 py-2">Base Cost / {items[0]?.baseUnit || "unit"}</th>
                                  {canManage && <th className="px-4 py-2 text-right">Actions</th>}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-line">
                                {items.map((it) => {
                                  const costPerBase = it.unitFactor > 0 ? it.pricePaise / it.unitFactor : it.pricePaise;
                                  return (
                                    <tr key={it.id} className="hover:bg-canvas/50">
                                      <td className="px-4 py-2.5 font-medium text-ink">{it.ingredientName}</td>
                                      <td className="px-4 py-2.5 font-mono text-muted">{it.supplierSku || "—"}</td>
                                      <td className="px-4 py-2.5 font-medium text-ink">{it.purchaseUnit}</td>
                                      <td className="px-4 py-2.5 text-muted">
                                        1 {it.purchaseUnit} = {it.unitFactor} {it.baseUnit}
                                      </td>
                                      <td className="px-4 py-2.5 font-bold text-ink tabular">
                                        ₹{(it.pricePaise / 100).toFixed(2)}
                                      </td>
                                      <td className="px-4 py-2.5 text-muted tabular">
                                        ₹{(costPerBase / 100).toFixed(4)} / {it.baseUnit}
                                      </td>
                                      {canManage && (
                                        <td className="px-4 py-2.5 text-right">
                                          <button
                                            type="button"
                                            onClick={() => deleteItem({ itemId: it.id })}
                                            className="text-red-600 hover:text-red-800 p-1"
                                            title="Delete item"
                                          >
                                            <Trash2 className="size-3.5" />
                                          </button>
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Supplier Dialog */}
      <Dialog
        open={supplierDialogOpen}
        onClose={() => setSupplierDialogOpen(false)}
        title={editingSupplier ? "Edit Supplier Vendor" : "Add Supplier Vendor"}
        description="Supplier contact information, payment terms, and registration tax IDs."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSupplierDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveSupplier} disabled={savingSupplier || !name.trim()}>
              {savingSupplier ? "Saving..." : "Save Supplier"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Company / Vendor Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Metro Cash & Carry"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Contact Person</label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Ramesh Kumar"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +91 98765 43210"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vendor@example.com"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Payment Terms (Days)</label>
              <input
                type="number"
                min="0"
                max="365"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                placeholder="0 = Immediate, 15 = Net 15"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">GSTIN / Tax ID</label>
              <input
                type="text"
                value={taxReg}
                onChange={(e) => setTaxReg(e.target.value)}
                placeholder="e.g. 29AAAAA0000A1Z5"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Address / Warehouse</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. APMC Yard, Yeshwanthpur"
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Notes / Bank Details</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery schedule, bank account for NEFT transfers, or sales rep notes..."
              className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="vendorActive"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-line text-brand-700"
            />
            <label htmlFor="vendorActive" className="text-sm font-medium text-ink cursor-pointer">
              Vendor is active for issuing purchase orders
            </label>
          </div>
        </div>
      </Dialog>

      {/* Add Item Dialog */}
      <Dialog
        open={itemDialogOpen}
        onClose={() => setItemDialogOpen(false)}
        title="Add Ingredient to Supplier Catalog"
        description="Link an inventory ingredient with negotiated supplier purchase pack size and price."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setItemDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveItem} disabled={savingItem || !priceRs}>
              {savingItem ? "Saving..." : "Add to Catalog"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Inventory Ingredient *</label>
            <select
              value={selectedIngredientId}
              onChange={(e) => setSelectedIngredientId(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            >
              {ingredients.map((ing) => (
                <option key={ing.id} value={ing.id}>
                  {ing.name} (Base unit: {ing.baseUnit})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Purchase Unit *</label>
              <input
                type="text"
                placeholder="e.g. Bag, Box, Crate, Tin"
                value={purchaseUnit}
                onChange={(e) => setPurchaseUnit(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Unit Factor (Base Units) *</label>
              <input
                type="number"
                step="any"
                placeholder="e.g. 25000 (for 25kg in grams)"
                value={unitFactor}
                onChange={(e) => setUnitFactor(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Negotiated Price (₹) *</label>
              <input
                type="number"
                step="any"
                placeholder="e.g. 1450"
                value={priceRs}
                onChange={(e) => setPriceRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Supplier SKU (Optional)</label>
              <input
                type="text"
                placeholder="Vendor item code"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
