"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, DollarSign, FileSpreadsheet, Percent, Plus, RefreshCw, Store, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, StatCard } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { downloadCsv, ExportButton, ListPager, ListToolbar, useListView } from "@/components/ui/list-kit";
import { createSettlementAction, reconcileSettlementAction } from "./actions";

export type SettlementRow = {
  id: string;
  provider: string;
  reference: string;
  channelId: string | null;
  channelName: string | null;
  periodStart: string;
  periodEnd: string;
  payoutDate: string | null;
  grossSalesPaise: number;
  commissionPaise: number;
  taxOnFeesPaise: number;
  otherDeductionsPaise: number;
  netPayoutPaise: number;
  expectedNetPaise: number | null;
  status: "imported" | "reconciled" | "discrepancy";
  source: string;
  createdAt: Date;
};

export type ChannelOption = {
  id: string;
  name: string;
};

export function SettlementManager({
  settlements,
  channels,
  canManage,
}: {
  settlements: SettlementRow[];
  channels: ChannelOption[];
  canManage: boolean;
}) {
  const toast = useToast();

  // Create settlement dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [provider, setProvider] = useState("Swiggy");
  const [channelId, setChannelId] = useState(channels[0]?.id || "");
  const [reference, setReference] = useState("");
  const [periodStart, setPeriodStart] = useState(new Date().toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState(new Date().toISOString().slice(0, 10));
  const [payoutDate, setPayoutDate] = useState("");
  const [grossSalesRs, setGrossSalesRs] = useState("");
  const [commissionRs, setCommissionRs] = useState("");
  const [taxOnFeesRs, setTaxOnFeesRs] = useState("");
  const [otherDeductionsRs, setOtherDeductionsRs] = useState("0");
  const [netPayoutRs, setNetPayoutRs] = useState("");
  const [sampleOrdersText, setSampleOrdersText] = useState("");

  const { run: createSettlement, pending: creating } = useAction(createSettlementAction, {
    onSuccess: () => {
      setDialogOpen(false);
      toast({ tone: "success", message: "Settlement statement imported." });
    },
  });

  const { run: runReconcile, pending: reconciling } = useAction(reconcileSettlementAction, {
    onSuccess: (data) => {
      toast({
        tone: data?.status === "discrepancy" ? "error" : "success",
        message: `Reconciliation complete: ${data?.matchedCount} matched, ${data?.mismatchCount} discrepancies.`,
      });
    },
  });

  const handleCreateSettlement = () => {
    if (!reference.trim() || !netPayoutRs) return;

    // Parse optional line items if provided in format: OrderID, Gross, Commission, Net
    const lines = sampleOrdersText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => {
        const parts = line.split(",").map((p) => p.trim());
        const extId = parts[0];
        const g = Math.round((parseFloat(parts[1]) || 0) * 100);
        const c = Math.round((parseFloat(parts[2]) || 0) * 100);
        const n = Math.round((parseFloat(parts[3]) || (g - c) / 100) * 100);
        return {
          externalOrderId: extId,
          grossPaise: g,
          commissionPaise: c,
          feesPaise: 0,
          netPaise: n,
        };
      });

    createSettlement({
      channelId: channelId || null,
      provider: provider.trim(),
      reference: reference.trim(),
      periodStart,
      periodEnd,
      payoutDate: payoutDate || null,
      grossSalesPaise: Math.round((parseFloat(grossSalesRs) || 0) * 100),
      commissionPaise: Math.round((parseFloat(commissionRs) || 0) * 100),
      taxOnFeesPaise: Math.round((parseFloat(taxOnFeesRs) || 0) * 100),
      otherDeductionsPaise: Math.round((parseFloat(otherDeductionsRs) || 0) * 100),
      netPayoutPaise: Math.round(parseFloat(netPayoutRs) * 100),
      lines,
    });
  };

  const view = useListView(settlements, {
    getId: (s) => s.id,
    searchText: (s) => [s.reference, s.provider, s.channelName].filter(Boolean).join(" "),
    filters: {
      provider: (s, v) => s.provider.toLowerCase() === v,
      status: (s, v) => s.status === v,
      month: (s, v) => s.periodStart.startsWith(v),
    },
    sorts: {
      period: (a, b) => a.periodStart.localeCompare(b.periodStart),
      net: (a, b) => a.netPayoutPaise - b.netPayoutPaise,
      commission: (a, b) => a.commissionPaise - b.commissionPaise,
    },
    defaultSort: "period",
  });
  const providers = [...new Set(settlements.map((s) => s.provider.toLowerCase()))].sort();
  const months = [...new Set(settlements.map((s) => s.periodStart.slice(0, 7)))].sort().reverse();
  const exportSettlements = (rows: SettlementRow[]) =>
    downloadCsv(
      `settlements-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Provider", "Reference", "Channel", "Period start", "Period end", "Payout date", "Gross (Rs)", "Commission (Rs)", "Tax on fees (Rs)", "Other deductions (Rs)", "Net payout (Rs)", "Expected net (Rs)", "Status"],
      rows.map((s) => [s.provider, s.reference, s.channelName, s.periodStart, s.periodEnd, s.payoutDate, (s.grossSalesPaise / 100).toFixed(2), (s.commissionPaise / 100).toFixed(2), (s.taxOnFeesPaise / 100).toFixed(2), (s.otherDeductionsPaise / 100).toFixed(2), (s.netPayoutPaise / 100).toFixed(2), s.expectedNetPaise === null ? "" : (s.expectedNetPaise / 100).toFixed(2), s.status]),
    );

  // Aggregates
  const totals = useMemo(() => {
    let gross = 0;
    let commission = 0;
    let net = 0;
    let discrepancies = 0;

    for (const s of settlements) {
      gross += s.grossSalesPaise;
      commission += s.commissionPaise + s.taxOnFeesPaise;
      net += s.netPayoutPaise;
      if (s.status === "discrepancy") discrepancies++;
    }

    return { gross, commission, net, discrepancies };
  }, [settlements]);

  const netPct = totals.gross > 0 ? Math.round((totals.net / totals.gross) * 100) : 0;
  const commissionPct = totals.gross > 0 ? Math.round((totals.commission / totals.gross) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Gross Platform Sales"
          value={`₹${(totals.gross / 100).toFixed(0)}`}
          sub="Customer billings before aggregator fees"
          tone="default"
          icon={DollarSign}
          iconTone="brand"
        />
        <StatCard
          label="Commissions & Fees"
          value={`₹${(totals.commission / 100).toFixed(0)}`}
          sub="Aggregator take-rate + 18% GST"
          tone="bad"
          icon={Percent}
          iconTone="rose"
        />
        <StatCard
          label="Net Bank Credits"
          value={`₹${(totals.net / 100).toFixed(0)}`}
          sub="Deposits cleared into bank account"
          tone="good"
          icon={TrendingUp}
          iconTone="emerald"
        />
        <StatCard
          label="Discrepancy Alerts"
          value={totals.discrepancies}
          sub="Payouts differing from POS calculations"
          tone={totals.discrepancies > 0 ? "warn" : "default"}
          icon={AlertTriangle}
          iconTone="amber"
        />
      </div>

      {/* Visual Aggregator Payout vs Deduction Bar */}
      {totals.gross > 0 ? (
        <Card>
          <CardHeader
            title="Net Bank Realization vs Platform Cut"
            description="Visual split of customer payments delivered into your bank versus aggregator commissions."
          />
          <CardBody className="space-y-3">
            <div className="h-3 w-full overflow-hidden rounded-full bg-canvas-alt flex border border-line-subtle shadow-2xs">
              <div
                style={{ width: `${netPct}%` }}
                title={`Net Bank Deposit: ₹${(totals.net / 100).toFixed(0)} (${netPct}%)`}
                className="h-full bg-lime-600 transition-all duration-500 rounded-l-full"
              />
              <div
                style={{ width: `${commissionPct}%` }}
                title={`Platform Commissions: ₹${(totals.commission / 100).toFixed(0)} (${commissionPct}%)`}
                className="h-full bg-rose-500 transition-all duration-500 rounded-r-full"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between text-xs gap-3">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-lime-600 shrink-0" />
                <span className="font-semibold text-ink">Net Bank Deposit ({netPct}%)</span>
                <span className="tabular text-muted">₹{(totals.net / 100).toLocaleString("en-IN")}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-rose-500 shrink-0" />
                <span className="font-semibold text-ink">Commissions &amp; Taxes ({commissionPct}%)</span>
                <span className="tabular text-muted">₹{(totals.commission / 100).toLocaleString("en-IN")}</span>
              </div>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Settlements Table */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="size-5 text-brand-700" />
              <span>Settlement Statements & Reconciliations ({settlements.length})</span>
            </div>
          }
          description="Reconcile payout deposits from Swiggy, Zomato, Razorpay, and Paytm against recorded orders."
          actions={
            canManage ? (
              <Button size="sm" variant="primary" onClick={() => setDialogOpen(true)}>
                <Plus className="size-4 mr-1" />
                Import Statement
              </Button>
            ) : null
          }
        />
        <CardBody className="p-0">
          <ListToolbar
            view={view}
            placeholder="Search reference, provider…"
            filters={[
              { key: "provider", label: "Provider", options: providers.map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) })) },
              { key: "status", label: "Status", options: [{ value: "imported", label: "Imported" }, { value: "reconciled", label: "Reconciled" }, { value: "discrepancy", label: "Discrepancy" }] },
              { key: "month", label: "Month", options: months.map((m) => ({ value: m, label: m })) },
            ]}
            sorts={[
              { key: "period", label: "Period" },
              { key: "net", label: "Net payout" },
              { key: "commission", label: "Commission" },
            ]}
          >
            <ExportButton onClick={() => exportSettlements(view.filtered)} label={view.activeFilterCount ? `Export ${view.filtered.length}` : "Export all"} />
          </ListToolbar>

          {view.filtered.length === 0 ? (
            <div className="p-12 text-center text-muted">
              <FileSpreadsheet className="size-10 mx-auto mb-3 opacity-30 text-brand-700" />
              <p className="font-medium text-ink">No settlement records imported</p>
              <p className="text-sm mt-1">Import payout statements to detect marketplace overcharges and verify bank credits.</p>
              {canManage && (
                <Button variant="primary" onClick={() => setDialogOpen(true)} className="mt-4">
                  <Plus className="size-4 mr-1.5" />
                  Import First Statement
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase text-muted">
                  <tr>
                    <th className="px-5 py-3">Provider & Ref</th>
                    <th className="px-5 py-3">Settlement Cycle</th>
                    <th className="px-5 py-3">Payout Date</th>
                    <th className="px-5 py-3">Gross Sales</th>
                    <th className="px-5 py-3">Commissions & Tax</th>
                    <th className="px-5 py-3">Net Payout</th>
                    <th className="px-5 py-3">Audit Status</th>
                    {canManage && <th className="px-5 py-3 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {view.visible.map((st) => (
                    <tr key={st.id} className="hover:bg-canvas/50 transition-colors">
                      <td className="px-5 py-3.5 font-medium text-ink">
                        <div className="flex items-center gap-2">
                          <Store className="size-4 text-brand-700" />
                          <div>
                            <span className="font-bold">{st.provider}</span>
                            <div className="font-mono text-xs text-muted">{st.reference}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted">
                        {new Date(st.periodStart).toLocaleDateString("en-IN")} —{" "}
                        {new Date(st.periodEnd).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted">
                        {st.payoutDate ? new Date(st.payoutDate).toLocaleDateString("en-IN") : "Pending"}
                      </td>
                      <td className="px-5 py-3.5 tabular font-medium text-ink">
                        ₹{(st.grossSalesPaise / 100).toFixed(2)}
                      </td>
                      <td className="px-5 py-3.5 tabular text-red-600 text-xs">
                        -₹{((st.commissionPaise + st.taxOnFeesPaise) / 100).toFixed(2)}
                      </td>
                      <td className="px-5 py-3.5 tabular font-extrabold text-lime-800">
                        ₹{(st.netPayoutPaise / 100).toFixed(2)}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          tone={
                            st.status === "reconciled"
                              ? "green"
                              : st.status === "discrepancy"
                              ? "amber"
                              : "neutral"
                          }
                        >
                          {st.status === "reconciled"
                            ? "Reconciled"
                            : st.status === "discrepancy"
                            ? "Discrepancy"
                            : "Imported"}
                        </Badge>
                      </td>
                      {canManage && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => runReconcile({ settlementId: st.id })}
                            disabled={reconciling}
                          >
                            <RefreshCw className="size-3.5 mr-1" />
                            Match Orders
                          </Button>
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

      {/* Import Settlement Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Import Settlement Payout Statement"
        description="Record weekly/bi-weekly payout statements from delivery aggregators or payment gateways."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleCreateSettlement}
              disabled={creating || !reference.trim() || !netPayoutRs}
            >
              {creating ? "Importing..." : "Import Statement"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Provider *</label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="Swiggy">Swiggy Delivery</option>
                <option value="Zomato">Zomato Food Delivery</option>
                <option value="Razorpay">Razorpay POS / PG</option>
                <option value="Paytm">Paytm UPI Soundbox</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Channel (Optional)</label>
              <select
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="">-- No channel link --</option>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Statement Reference / UTR *</label>
              <input
                type="text"
                placeholder="e.g. SWIGGY-STMT-2026W14"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Bank Payout Date</label>
              <input
                type="date"
                value={payoutDate}
                onChange={(e) => setPayoutDate(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-sm bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Period Start *</label>
              <input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Period End *</label>
              <input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-sm bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-5">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Gross Sales (₹)</label>
              <input
                type="number"
                step="any"
                placeholder="e.g. 54200"
                value={grossSalesRs}
                onChange={(e) => setGrossSalesRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Commission (₹)</label>
              <input
                type="number"
                step="any"
                placeholder="e.g. 12460"
                value={commissionRs}
                onChange={(e) => setCommissionRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm text-red-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">GST on Fee (₹)</label>
              <input
                type="number"
                step="any"
                placeholder="e.g. 2242.80"
                value={taxOnFeesRs}
                onChange={(e) => setTaxOnFeesRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm text-red-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Deductions (₹)</label>
              <input
                type="number"
                step="any"
                placeholder="0"
                value={otherDeductionsRs}
                onChange={(e) => setOtherDeductionsRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm text-amber-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Net Payout (₹) *</label>
              <input
                type="number"
                step="any"
                placeholder="e.g. 39497.20"
                value={netPayoutRs}
                onChange={(e) => setNetPayoutRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm font-bold text-lime-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">
              Sample Order Lines (CSV: ExternalOrderID, Gross, Commission, Net)
            </label>
            <textarea
              rows={3}
              placeholder="SWIG-98421, 450, 103.50, 346.50&#10;SWIG-98422, 600, 138.00, 462.00"
              value={sampleOrdersText}
              onChange={(e) => setSampleOrdersText(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-1.5 text-xs font-mono bg-surface"
            />
            <p className="text-[11px] text-muted mt-1">
              Paste order breakdown lines to automatically match with registered POS orders.
            </p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
