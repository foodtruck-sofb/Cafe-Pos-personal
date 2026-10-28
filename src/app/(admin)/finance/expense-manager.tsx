"use client";

import { useMemo, useState } from "react";
import { Check, FolderPlus, Percent, Plus, Receipt, Tag, TrendingDown, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, StatCard } from "@/components/ui/layout";
import { ConfirmButton, Dialog, useAction, useToast } from "@/components/ui/client";
import { BulkBar, BulkButton, downloadCsv, ExportButton, ListPager, ListToolbar, SelectPageCheckbox, SelectRowCheckbox, useListView } from "@/components/ui/list-kit";
import { bulkDecideExpensesAction, decideExpenseAction, markReimbursedAction, saveExpenseAction, saveExpenseCategoryAction } from "./actions";

export type ExpenseRow = {
  id: string;
  expenseDate: string;
  description: string;
  vendor: string | null;
  amountPaise: number;
  taxPaise: number;
  paymentMethod: string | null;
  paymentStatus: "unpaid" | "paid";
  status: "submitted" | "approved" | "rejected";
  isReimbursable: boolean;
  reimbursedAt: Date | null;
  categoryId: string;
  categoryName: string;
  categoryClassification: string;
  locationId: string | null;
  locationName: string | null;
  submittedByName: string | null;
  createdAt: Date;
};

export type CategoryOption = {
  id: string;
  name: string;
  classification: "operating" | "inventory_purchase" | "labor" | "platform_fee";
};

export type LocationOption = {
  id: string;
  name: string;
};

export function ExpenseManager({
  expenses,
  categories,
  locations,
  canManage,
  canApprove,
}: {
  expenses: ExpenseRow[];
  categories: CategoryOption[];
  locations: LocationOption[];
  canManage: boolean;
  canApprove: boolean;
}) {
  const toast = useToast();

  // New Expense Dialog
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [categoryId, setCategoryId] = useState(categories[0]?.id || "");
  const [description, setDescription] = useState("");
  const [vendor, setVendor] = useState("");
  const [amountRs, setAmountRs] = useState("");
  const [taxRs, setTaxRs] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [locationId, setLocationId] = useState("");
  const [isReimbursable, setIsReimbursable] = useState(false);

  // New Category Dialog
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatClassification, setNewCatClassification] = useState<
    "operating" | "inventory_purchase" | "labor" | "platform_fee"
  >("operating");

  const { run: saveExpense, pending: savingExpense } = useAction(saveExpenseAction, {
    onSuccess: () => {
      setExpenseDialogOpen(false);
      toast({ tone: "success", message: "Expense recorded successfully." });
    },
  });

  const { run: decideExpense, pending: deciding } = useAction(decideExpenseAction, {
    onSuccess: (data) => {
      toast({ tone: "success", message: `Expense ${data?.status}.` });
    },
  });

  const { run: saveCategory, pending: savingCategory } = useAction(saveExpenseCategoryAction, {
    onSuccess: () => {
      setCategoryDialogOpen(false);
      setNewCatName("");
      toast({ tone: "success", message: "Expense category added." });
    },
  });

  const handleSaveExpense = () => {
    if (!description.trim() || !amountRs || !categoryId) return;
    saveExpense({
      categoryId,
      expenseDate,
      description: description.trim(),
      vendor: vendor.trim() || null,
      amountPaise: Math.round(parseFloat(amountRs) * 100),
      taxPaise: Math.round((parseFloat(taxRs) || 0) * 100),
      paymentMethod: paymentMethod.trim() || null,
      paymentStatus: "paid",
      locationId: locationId || null,
      isReimbursable,
    });
  };

  const handleSaveCategory = () => {
    if (!newCatName.trim()) return;
    saveCategory({
      name: newCatName.trim(),
      classification: newCatClassification,
      isActive: true,
      sortOrder: 10,
    });
  };

  const view = useListView(expenses, {
    getId: (e) => e.id,
    searchText: (e) => [e.description, e.vendor, e.categoryName, e.locationName, e.submittedByName].filter(Boolean).join(" "),
    filters: {
      category: (e, v) => e.categoryId === v,
      status: (e, v) => e.status === v,
      location: (e, v) => (v === "none" ? !e.locationId : e.locationId === v),
      payment: (e, v) => (v === "reimburse" ? e.isReimbursable && !e.reimbursedAt : e.paymentStatus === v),
      month: (e, v) => e.expenseDate.startsWith(v),
    },
    sorts: {
      date: (a, b) => a.expenseDate.localeCompare(b.expenseDate),
      amount: (a, b) => a.amountPaise - b.amountPaise,
      vendor: (a, b) => (a.vendor ?? "").localeCompare(b.vendor ?? ""),
      category: (a, b) => a.categoryName.localeCompare(b.categoryName),
    },
    defaultSort: "date",
  });
  const months = [...new Set(expenses.map((e) => e.expenseDate.slice(0, 7)))].sort().reverse();
  const exportExpenses = (rows: ExpenseRow[]) =>
    downloadCsv(
      `expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Date", "Description", "Vendor", "Category", "Type", "Location", "Amount (Rs)", "GST (Rs)", "Payment method", "Payment", "Status", "Reimbursable", "Reimbursed", "Submitted by"],
      rows.map((e) => [e.expenseDate, e.description, e.vendor, e.categoryName, e.categoryClassification, e.locationName, (e.amountPaise / 100).toFixed(2), (e.taxPaise / 100).toFixed(2), e.paymentMethod, e.paymentStatus, e.status, e.isReimbursable ? "Yes" : "No", e.reimbursedAt ? "Yes" : "No", e.submittedByName]),
    );
  const pendingSelected = view.selectedRows.filter((e) => e.status === "submitted").map((e) => e.id);
  const { run: bulkDecide, pending: bulkDeciding } = useAction(bulkDecideExpensesAction, {
    onSuccess: (n) => {
      view.clearSelection();
      toast({ tone: "success", message: `${n ?? 0} expense(s) updated.` });
    },
  });

  // Financial summary
  const summary = useMemo(() => {
    let opex = 0;
    let cogsPurchase = 0;
    let pendingCount = 0;
    let totalTax = 0;

    for (const e of expenses) {
      if (e.status === "rejected") continue;
      if (e.status === "submitted") pendingCount++;
      totalTax += e.taxPaise;

      if (e.categoryClassification === "operating") opex += e.amountPaise;
      else if (e.categoryClassification === "inventory_purchase") cogsPurchase += e.amountPaise;
    }

    return { opex, cogsPurchase, pendingCount, totalTax };
  }, [expenses]);

  // Category breakdown for visual distribution
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; amountPaise: number }>();
    let total = 0;
    for (const e of expenses) {
      if (e.status === "rejected") continue;
      const prev = map.get(e.categoryId) ?? { name: e.categoryName, amountPaise: 0 };
      prev.amountPaise += e.amountPaise;
      map.set(e.categoryId, prev);
      total += e.amountPaise;
    }
    const colors = ["#151515", "#d97706", "#2563eb", "#ea580c", "#a3e635", "#7c3aed", "#64748b"];
    return Array.from(map.values())
      .filter((c) => c.amountPaise > 0)
      .sort((a, b) => b.amountPaise - a.amountPaise)
      .map((c, i) => ({
        ...c,
        amount: Math.round(c.amountPaise / 100),
        pct: total > 0 ? Math.round((c.amountPaise / total) * 100) : 0,
        color: colors[i % colors.length],
      }));
  }, [expenses]);

  return (
    <div className="space-y-6">
      {/* Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Operating Overhead (Opex)"
          value={`₹${(summary.opex / 100).toFixed(0)}`}
          sub="Fuel, maintenance & recorded overhead"
          tone="default"
          icon={Wallet}
          iconTone="purple"
        />
        <StatCard
          label="Inventory Purchases"
          value={`₹${(summary.cogsPurchase / 100).toFixed(0)}`}
          sub="Recognized as COGS when consumed"
          tone="default"
          icon={Receipt}
          iconTone="brand"
        />
        <StatCard
          label="Pending Approvals"
          value={summary.pendingCount}
          sub="Requires manager approval"
          tone={summary.pendingCount > 0 ? "warn" : "default"}
          icon={Tag}
          iconTone="amber"
        />
        <StatCard
          label="Input Tax Credit (GST)"
          value={`₹${(summary.totalTax / 100).toFixed(0)}`}
          sub="Total GST paid on expense invoices"
          tone="good"
          icon={Percent}
          iconTone="emerald"
        />
      </div>

      {/* Visual Category Breakdown Progress Bar */}
      {categoryBreakdown.length > 0 ? (
        <Card>
          <CardHeader
            title="Operating Expenses by Category"
            description="Visual distribution of recorded overhead across departments."
          />
          <CardBody className="space-y-4">
            {/* Multi-segment stacked distribution bar */}
            <div className="h-3 w-full overflow-hidden rounded-full bg-canvas-alt flex border border-line-subtle shadow-2xs">
              {categoryBreakdown.map((c) => (
                <div
                  key={c.name}
                  style={{ width: `${c.pct}%`, backgroundColor: c.color }}
                  title={`${c.name}: ₹${c.amount} (${c.pct}%)`}
                  className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full hover:opacity-90"
                />
              ))}
            </div>

            {/* Category Legend & Micro Progress Meters */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-1">
              {categoryBreakdown.map((c) => (
                <div
                  key={c.name}
                  className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface p-2.5 shadow-2xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="truncate text-xs font-semibold text-ink">{c.name}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="tabular font-display text-xs font-bold text-ink">₹{c.amount.toLocaleString("en-IN")}</span>
                    <span className="ml-1 text-[11px] font-medium text-muted">({c.pct}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Main Expenses Table */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <Receipt className="size-5 text-brand-700" />
              <span>Business Operating Expenses & Cost Tracking</span>
            </div>
          }
          description="Log operating costs (fuel, permits, maintenance, marketing) and staff petty-cash reimbursements."
          actions={
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => setCategoryDialogOpen(true)}>
                <FolderPlus className="size-3.5 mr-1" />
                Categories
              </Button>
              {canManage && (
                <Button size="sm" variant="primary" onClick={() => setExpenseDialogOpen(true)}>
                  <Plus className="size-4 mr-1" />
                  Record Expense
                </Button>
              )}
            </div>
          }
        />
        <CardBody className="p-0">
          <ListToolbar
            view={view}
            placeholder="Search description, vendor, category…"
            filters={[
              { key: "status", label: "Status", options: [{ value: "submitted", label: "Pending approval" }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Rejected" }] },
              { key: "category", label: "Category", options: categories.map((c) => ({ value: c.id, label: c.name })) },
              { key: "month", label: "Month", options: months.map((m) => ({ value: m, label: m })) },
              { key: "location", label: "Location", options: [...locations.map((l) => ({ value: l.id, label: l.name })), { value: "none", label: "No location" }] },
              { key: "payment", label: "Payment", options: [{ value: "paid", label: "Paid" }, { value: "unpaid", label: "Unpaid" }, { value: "reimburse", label: "Awaiting reimbursement" }] },
            ]}
            sorts={[
              { key: "date", label: "Date" },
              { key: "amount", label: "Amount" },
              { key: "vendor", label: "Vendor" },
              { key: "category", label: "Category" },
            ]}
          >
            <ExportButton onClick={() => exportExpenses(view.filtered)} label={view.activeFilterCount ? `Export ${view.filtered.length}` : "Export all"} />
          </ListToolbar>
          <BulkBar view={view}>
            <BulkButton onClick={() => exportExpenses(view.selectedRows)}>Export selected</BulkButton>
            {canApprove ? (
              <>
                <BulkButton disabled={bulkDeciding || !pendingSelected.length} onClick={() => bulkDecide({ expenseIds: pendingSelected, approve: true })}>
                  Approve {pendingSelected.length || ""}
                </BulkButton>
                <BulkButton
                  tone="danger"
                  disabled={bulkDeciding || !pendingSelected.length}
                  onClick={() => {
                    if (confirm(`Reject ${pendingSelected.length} pending expense(s)?`)) bulkDecide({ expenseIds: pendingSelected, approve: false });
                  }}
                >
                  Reject {pendingSelected.length || ""}
                </BulkButton>
              </>
            ) : null}
          </BulkBar>

          {view.filtered.length === 0 ? (
            <div className="p-12 text-center text-muted">
              <TrendingDown className="size-10 mx-auto mb-3 opacity-30 text-brand-700" />
              <p className="font-medium text-ink">No expenses recorded for this selection</p>
              <p className="text-sm mt-1">Log daily overhead expenses to calculate accurate food truck net margins.</p>
              {canManage && (
                <Button variant="primary" onClick={() => setExpenseDialogOpen(true)} className="mt-4">
                  <Plus className="size-4 mr-1.5" />
                  Record First Expense
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase text-muted">
                  <tr>
                    <th className="w-10 pl-5 py-3">
                      <SelectPageCheckbox view={view} />
                    </th>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Description & Vendor</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Payment</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Status</th>
                    {canApprove && <th className="px-5 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {view.visible.map((exp) => (
                    <tr key={exp.id} className={`hover:bg-canvas/50 transition-colors ${view.isSelected(exp.id) ? "bg-lime-50/60" : ""}`}>
                      <td className="pl-5 py-3.5">
                        <SelectRowCheckbox view={view} id={exp.id} label={exp.description} />
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-xs text-muted">
                        <div className="font-medium text-ink">
                          {new Date(exp.expenseDate).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-ink">
                        <div>{exp.description}</div>
                        <div className="text-xs text-muted flex items-center gap-2 mt-0.5">
                          {exp.vendor && <span>Vendor: {exp.vendor}</span>}
                          {exp.locationName && <span className="text-brand-700">• {exp.locationName}</span>}
                          {exp.isReimbursable && (
                            <span className="font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded text-[10px]">
                              Reimbursable
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-ink">
                          <Tag className="size-3 text-muted" />
                          {exp.categoryName}
                        </span>
                        <div className="text-[10px] text-muted capitalize">
                          {exp.categoryClassification.replace(/_/g, " ")}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted">
                        <div>{exp.paymentMethod || "Cash"}</div>
                        <span className={`text-[11px] font-medium ${exp.paymentStatus === "paid" ? "text-lime-700" : "text-amber-700"}`}>
                          {exp.paymentStatus === "paid" ? "Paid" : "Unpaid"}
                        </span>
                        {exp.isReimbursable ? (
                          exp.reimbursedAt ? (
                            <div className="text-[11px] text-lime-700">Reimbursed</div>
                          ) : canApprove ? (
                            <ConfirmButton
                              action={markReimbursedAction}
                              input={{ expenseId: exp.id }}
                              label="Mark reimbursed"
                              size="sm"
                              variant="ghost"
                              confirmVariant="primary"
                              title="Mark this expense as reimbursed?"
                              description="Records that the staff member has been paid back."
                              confirmLabel="Mark reimbursed"
                              success="Marked reimbursed."
                            />
                          ) : (
                            <div className="text-[11px] text-amber-700">Awaiting reimbursement</div>
                          )
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-ink tabular whitespace-nowrap">
                        ₹{(exp.amountPaise / 100).toFixed(2)}
                        {exp.taxPaise > 0 && (
                          <div className="text-[10px] font-normal text-muted">
                            (incl. ₹{(exp.taxPaise / 100).toFixed(2)} GST)
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <Badge
                          tone={
                            exp.status === "approved"
                              ? "green"
                              : exp.status === "rejected"
                              ? "red"
                              : "amber"
                          }
                        >
                          {exp.status === "approved"
                            ? "Approved"
                            : exp.status === "rejected"
                            ? "Rejected"
                            : "Pending Approval"}
                        </Badge>
                      </td>
                      {canApprove && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {exp.status === "submitted" ? (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => decideExpense({ expenseId: exp.id, approve: true })}
                                disabled={deciding}
                                title="Approve expense"
                              >
                                <Check className="size-3.5 mr-1" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => decideExpense({ expenseId: exp.id, approve: false })}
                                disabled={deciding}
                                title="Reject expense"
                              >
                                <X className="size-3.5 mr-1 text-red-600" />
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted">Resolved</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
        <ListPager view={view} />
      </Card>

      {/* Record Expense Dialog */}
      <Dialog
        open={expenseDialogOpen}
        onClose={() => setExpenseDialogOpen(false)}
        title="Record Operating Expense"
        description="Log operational costs, supplier consumables, fuel, repairs, or staff petty-cash."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setExpenseDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSaveExpense}
              disabled={savingExpense || !description.trim() || !amountRs}
            >
              {savingExpense ? "Saving..." : "Record Expense"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Expense Date *</label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Category *</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.classification.replace(/_/g, " ")})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Description *</label>
              <input
                type="text"
                placeholder="e.g. Generator Diesel (20L)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Vendor / Payee</label>
              <input
                type="text"
                placeholder="e.g. Indian Oil Petrol Pump"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Total Amount (₹) *</label>
              <input
                type="number"
                step="any"
                min="0.1"
                placeholder="e.g. 1850"
                value={amountRs}
                onChange={(e) => setAmountRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm font-bold focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">GST Tax (₹)</label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="e.g. 90"
                value={taxRs}
                onChange={(e) => setTaxRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="Cash">Cash (Petty cash / Drawer)</option>
                <option value="UPI">UPI / GPay / PhonePe</option>
                <option value="Credit Card">Corporate Credit Card</option>
                <option value="Bank Transfer">Bank Transfer (NEFT/IMPS)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Location / Food Truck</label>
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="">General Overhead (All Trucks)</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center pt-6">
              <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={isReimbursable}
                  onChange={(e) => setIsReimbursable(e.target.checked)}
                  className="rounded border-line text-brand-700"
                />
                Paid out of staff pocket (Reimbursable)
              </label>
            </div>
          </div>
        </div>
      </Dialog>

      {/* Category Dialog */}
      <Dialog
        open={categoryDialogOpen}
        onClose={() => setCategoryDialogOpen(false)}
        title="Expense Categories"
        description="Configure how expenses flow into financial statements and P&L."
        size="md"
        footer={
          <Button variant="ghost" onClick={() => setCategoryDialogOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="space-y-4 py-2">
          {/* Add Category Form */}
          <div className="rounded-xl border border-line bg-canvas/30 p-3.5 space-y-3">
            <h4 className="text-xs font-bold uppercase text-ink">Add New Category</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-muted mb-1">Category Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Generator Fuel"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="w-full rounded border border-line px-2.5 py-1.5 text-xs bg-surface"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">Financial Classification</label>
                <select
                  value={newCatClassification}
                  onChange={(e) => setNewCatClassification(e.target.value as "operating" | "inventory_purchase" | "labor" | "platform_fee")}
                  className="w-full rounded border border-line px-2.5 py-1.5 text-xs bg-surface"
                >
                  <option value="operating">Operating Expense (Opex)</option>
                  <option value="inventory_purchase">Inventory Purchase (COGS)</option>
                  <option value="labor">Labor / Staff Costs</option>
                  <option value="platform_fee">Marketplace / Platform Fee</option>
                </select>
              </div>
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={handleSaveCategory}
              disabled={savingCategory || !newCatName.trim()}
            >
              {savingCategory ? "Adding..." : "Add Category"}
            </Button>
          </div>

          {/* List Existing Categories */}
          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {categories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-xs"
              >
                <span className="font-medium text-ink">{c.name}</span>
                <Badge tone={c.classification === "operating" ? "blue" : "neutral"}>
                  {c.classification.replace(/_/g, " ")}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
