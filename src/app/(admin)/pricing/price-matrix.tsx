"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Wand2 } from "lucide-react";
import type { MatrixRow } from "@/server/services/pricing";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { Field, Input, Select } from "@/components/ui/form";
import { applyBps, formatBps, formatMoney, parseMoney, toDecimalString } from "@/lib/money";
import { roundPrice } from "@/lib/pricing/engine";
import { cn } from "@/lib/cn";
import { createBatchAction } from "./actions";

type Channel = { id: string; name: string; kind: string; isActive: boolean };

/** Spreadsheet-style editor. Edits are collected locally and saved as a draft batch — nothing goes live here. */
export function PriceMatrix({ rows, channels, currency, locale, minMarginBps, canEdit }: { rows: MatrixRow[]; channels: Channel[]; currency: string; locale: string; minMarginBps: number; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saveOpen, setSaveOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [effectiveAt, setEffectiveAt] = useState("");
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const key = (variantId: string, channelId: string) => `${variantId}:${channelId}`;
  const changed = useMemo(
    () =>
      Object.entries(edits)
        .map(([k, v]) => {
          const [variantId, channelId] = k.split(":");
          const cell = rows.find((r) => r.variantId === variantId)?.cells.find((c) => c.channelId === channelId);
          const p = parseMoney(v);
          return { variantId, channelId, p, old: cell?.pricePaise ?? 0 };
        })
        .filter((c) => c.p !== null && c.p !== c.old),
    [edits, rows],
  );
  const invalidCount = Object.values(edits).filter((v) => v.trim() !== "" && parseMoney(v) === null).length;
  const { run, pending } = useAction(createBatchAction, {
    success: (d) => (d.requiresApproval ? "Draft saved. Large changes will need approval." : "Draft saved."),
    onSuccess: (d) => router.push(`/pricing/changes/${d.id}`),
  });

  // Bulk tool state
  const [bulkChannel, setBulkChannel] = useState(channels[0]?.id ?? "");
  const [bulkFrom, setBulkFrom] = useState<"base" | string>("base");
  const [bulkMode, setBulkMode] = useState<"percent" | "amount">("percent");
  const [bulkValue, setBulkValue] = useState("20");
  const [bulkRound, setBulkRound] = useState<"none" | "nearest_1" | "nearest_5" | "nearest_10" | "end_9">("end_9");

  const applyBulk = () => {
    const next = { ...edits };
    let n = 0;
    for (const r of rows) {
      const src = bulkFrom === "base" ? r.basePricePaise : (r.cells.find((c) => c.channelId === bulkFrom)?.pricePaise ?? r.basePricePaise);
      if (!src) continue;
      const v = Number(bulkValue);
      if (!Number.isFinite(v)) return toast({ tone: "error", message: "Enter a number." });
      const raw = bulkMode === "percent" ? src + applyBps(src, Math.round(v * 100)) : src + Math.round(v * 100);
      next[key(r.variantId, bulkChannel)] = toDecimalString(roundPrice(Math.max(0, raw), bulkRound));
      n++;
    }
    setEdits(next);
    setBulkOpen(false);
    toast({ tone: "info", message: `Filled ${n} price(s). Review, then save as a draft.` });
  };

  return (
    <>
      {canEdit ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" onClick={() => setBulkOpen(true)}>
            <Wand2 className="size-4" /> Bulk adjust
          </Button>
          <div className="flex items-center gap-2">
            {changed.length ? (
              <Button variant="ghost" onClick={() => setEdits({})}>
                Discard edits
              </Button>
            ) : null}
            <Button disabled={!changed.length || invalidCount > 0} onClick={() => setSaveOpen(true)}>
              Save {changed.length || ""} change{changed.length === 1 ? "" : "s"} as draft
            </Button>
          </div>
        </div>
      ) : null}
      <Card className="overflow-x-auto shadow-xs">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-line bg-canvas/60 text-left text-xs text-muted uppercase">
              <th className="sticky left-0 z-10 bg-canvas px-4 py-3 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">Item &amp; Category</th>
              <th className="px-3 py-3 text-right">Base Master</th>
              <th className="px-3 py-3 text-right">Recipe COGS</th>
              {channels.map((c) => (
                <th key={c.id} className={cn("px-3 py-3 text-right", !c.isActive && "opacity-50")}>
                  <div className="flex flex-col items-end">
                    <span className="font-semibold text-ink">{c.name}</span>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase",
                        c.kind === "marketplace"
                          ? "bg-amber-100 text-amber-800"
                          : c.kind === "kiosk"
                            ? "bg-sky-100 text-sky-800"
                            : "bg-emerald-100 text-emerald-800",
                      )}
                    >
                      {c.kind === "marketplace" ? "Online Delivery" : c.kind === "kiosk" ? "Kiosk / QR" : "In-Truck POS"}
                    </span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.variantId} className="border-b border-line last:border-0 hover:bg-canvas/30">
                <td className="sticky left-0 z-10 bg-surface px-4 py-2.5 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                  <p className="font-semibold text-ink">{r.product}</p>
                  <p className="text-xs text-muted">
                    {r.variant !== "Regular" ? `${r.variant} · ` : ""}
                    {r.category ?? "Uncategorized"}
                  </p>
                </td>
                <td className="tabular px-3 py-2 text-right font-medium text-ink">{r.basePricePaise ? fmt(r.basePricePaise) : "—"}</td>
                <td className="tabular px-3 py-2 text-right text-muted">{r.costPaise !== null ? fmt(r.costPaise) : "—"}</td>
                {r.cells.map((c) => {
                  const k = key(r.variantId, c.channelId);
                  const edited = edits[k] !== undefined;
                  return (
                    <td key={c.channelId} className="px-2 py-2 text-right align-top">
                      {canEdit ? (
                        <input
                          aria-label={`${r.product} price on ${channels.find((x) => x.id === c.channelId)?.name}`}
                          inputMode="decimal"
                          value={edited ? edits[k] : toDecimalString(c.pricePaise)}
                          onChange={(e) => setEdits({ ...edits, [k]: e.target.value })}
                          className={cn(
                            "tabular h-9 w-24 rounded-lg border px-2 text-right text-sm font-semibold transition-colors",
                            edited
                              ? parseMoney(edits[k]) === null
                                ? "border-red-500 bg-red-50 text-red-900"
                                : "border-accent-500 bg-accent-50 text-accent-900 ring-2 ring-accent-400/30"
                              : c.belowMinMargin
                                ? "border-red-300 bg-red-50/50 hover:border-red-500"
                                : "border-line bg-surface hover:border-brand-400",
                            !c.available && "line-through opacity-50",
                          )}
                        />
                      ) : (
                        <span className="tabular font-semibold text-ink">{fmt(c.pricePaise)}</span>
                      )}
                      <div className="mt-1 flex items-center justify-end gap-1 text-[11px] leading-tight">
                        {c.source === "override" ? (
                          <span className="rounded bg-emerald-100 px-1 py-0.2 font-semibold text-emerald-800">Custom</span>
                        ) : c.source === "rule" ? (
                          <span className="rounded bg-purple-100 px-1 py-0.2 font-medium text-purple-800">{c.label}</span>
                        ) : (
                          <span className="text-muted/80">base</span>
                        )}
                        {c.marginBps !== null ? (
                          <span
                            className={cn(
                              "tabular rounded-md px-1.5 py-0.5 text-[10px] font-semibold border shadow-2xs",
                              c.belowMinMargin
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : c.marginBps >= 5000
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200/60"
                                  : "bg-amber-50 text-amber-800 border-amber-200/60",
                            )}
                            title={c.belowMinMargin ? `Margin is below minimum ${formatBps(minMarginBps, 0)}` : "Contribution margin"}
                          >
                            {c.belowMinMargin ? "⚠ " : ""}
                            {formatBps(c.marginBps, 0)}
                          </span>
                        ) : null}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted">
        <strong>Pricing Logic:</strong> Channel overrides take highest priority, followed by channel markup rules (+%), falling back to the base master price. Red badge indicates contribution margin below your {formatBps(minMarginBps, 0)} minimum target.
      </p>

      <Dialog
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="Save price changes as a draft"
        description="Next you'll preview the impact, get approval if needed, and publish."
        footer={
          <Button
            loading={pending}
            disabled={name.trim().length < 2}
            onClick={() =>
              run({
                name,
                reason: reason || undefined,
                effectiveAt: effectiveAt ? new Date(effectiveAt) : null,
                items: changed.map((c) => ({ channelId: c.channelId, itemType: "variant" as const, itemId: c.variantId, newPricePaise: c.p! })),
              })
            }
          >
            Save draft
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Name" required>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. October marketplace prices" />}</Field>
          <Field label="Reason">{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Commission increase" />}</Field>
          <Field label="Effective from (optional)" hint="Leave empty to apply when published.">
            {(p) => <Input {...p} type="datetime-local" value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} />}
          </Field>
          <p className="text-sm text-muted">{changed.length} price(s) will change.</p>
        </div>
      </Dialog>

      <Dialog open={bulkOpen} onClose={() => setBulkOpen(false)} title="Bulk adjust" description="Fills the grid for every visible row. Nothing is saved until you save a draft." footer={<Button onClick={applyBulk}>Fill prices</Button>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Channel to set">
            {(p) => (
              <Select {...p} value={bulkChannel} onChange={(e) => setBulkChannel(e.target.value)}>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Starting from">
            {(p) => (
              <Select {...p} value={bulkFrom} onChange={(e) => setBulkFrom(e.target.value)}>
                <option value="base">Base price</option>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} price
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Adjustment">
            {(p) => (
              <Select {...p} value={bulkMode} onChange={(e) => setBulkMode(e.target.value as "percent")}>
                <option value="percent">Percent (+/−)</option>
                <option value="amount">Amount in ₹ (+/−)</option>
              </Select>
            )}
          </Field>
          <Field label={bulkMode === "percent" ? "Percent" : "Amount (₹)"}>{(p) => <Input {...p} inputMode="decimal" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} />}</Field>
          <Field label="Rounding" className="sm:col-span-2">
            {(p) => (
              <Select {...p} value={bulkRound} onChange={(e) => setBulkRound(e.target.value as "end_9")}>
                <option value="none">No rounding</option>
                <option value="nearest_1">Nearest ₹1</option>
                <option value="nearest_5">Nearest ₹5</option>
                <option value="nearest_10">Nearest ₹10</option>
                <option value="end_9">Up to …9 (₹149, ₹189)</option>
              </Select>
            )}
          </Field>
        </div>
      </Dialog>
    </>
  );
}
