"use client";

import { useState } from "react";
import { AlertTriangle, Calendar, Clock, Edit2, Layers, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { saveRuleAction } from "../actions";

export type RuleItem = {
  id: string;
  name: string;
  channelId: string | null;
  locationId: string | null;
  eventId: string | null;
  scope: "all" | "category" | "product" | "variant";
  scopeId: string | null;
  adjustment: "fixed_price" | "amount_delta" | "percent_markup" | "percent_discount";
  value: number;
  rounding: "none" | "nearest_1" | "nearest_5" | "nearest_10" | "end_9";
  minPricePaise: number | null;
  maxPricePaise: number | null;
  daysOfWeek: number[] | null;
  startMinute: number | null;
  endMinute: number | null;
  startsAt: string | null;
  endsAt: string | null;
  priority: number;
  isActive: boolean;
};

export type ConflictItem = {
  a: { id: string; name: string };
  b: { id: string; name: string };
  reason: string;
};

type OptionItem = { id: string; name: string };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function RuleBuilder({
  rules,
  conflicts,
  channels,
  categories,
  products,
  variants,
  locations,
  canManage,
}: {
  rules: RuleItem[];
  conflicts: ConflictItem[];
  channels: OptionItem[];
  categories: OptionItem[];
  products: OptionItem[];
  variants: OptionItem[];
  locations: OptionItem[];
  canManage: boolean;
}) {
  const toast = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RuleItem | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [channelId, setChannelId] = useState<string>("");
  const [locationId, setLocationId] = useState<string>("");
  const [scope, setScope] = useState<"all" | "category" | "product" | "variant">("all");
  const [scopeId, setScopeId] = useState<string>("");
  const [adjustment, setAdjustment] = useState<"fixed_price" | "amount_delta" | "percent_markup" | "percent_discount">("percent_markup");
  const [displayValue, setDisplayValue] = useState<string>("10");
  const [rounding, setRounding] = useState<"none" | "nearest_1" | "nearest_5" | "nearest_10" | "end_9">("none");
  const [minPrice, setMinPrice] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("");
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [startTime, setStartTime] = useState<string>("");
  const [endTime, setEndTime] = useState<string>("");
  const [priority, setPriority] = useState<number>(0);
  const [isActive, setIsActive] = useState<boolean>(true);

  const { run: saveRule, pending } = useAction(saveRuleAction, {
    onSuccess: (data) => {
      setDialogOpen(false);
      if (data?.conflicts?.length) {
        toast({ tone: "info", message: `Saved, but overlaps with: ${data.conflicts.join(", ")}` });
      }
    },
  });

  const openCreateDialog = () => {
    setEditingRule(null);
    setName("");
    setChannelId("");
    setLocationId("");
    setScope("all");
    setScopeId("");
    setAdjustment("percent_markup");
    setDisplayValue("10");
    setRounding("none");
    setMinPrice("");
    setMaxPrice("");
    setSelectedDays([]);
    setStartTime("");
    setEndTime("");
    setPriority(0);
    setIsActive(true);
    setDialogOpen(true);
  };

  const openEditDialog = (r: RuleItem) => {
    setEditingRule(r);
    setName(r.name);
    setChannelId(r.channelId || "");
    setLocationId(r.locationId || "");
    setScope(r.scope);
    setScopeId(r.scopeId || "");
    setAdjustment(r.adjustment);
    if (r.adjustment.startsWith("percent")) {
      setDisplayValue((r.value / 100).toString());
    } else {
      setDisplayValue((r.value / 100).toString());
    }
    setRounding(r.rounding);
    setMinPrice(r.minPricePaise ? (r.minPricePaise / 100).toString() : "");
    setMaxPrice(r.maxPricePaise ? (r.maxPricePaise / 100).toString() : "");
    setSelectedDays(r.daysOfWeek || []);
    if (r.startMinute != null) {
      const h = Math.floor(r.startMinute / 60).toString().padStart(2, "0");
      const m = (r.startMinute % 60).toString().padStart(2, "0");
      setStartTime(`${h}:${m}`);
    } else {
      setStartTime("");
    }
    if (r.endMinute != null) {
      const h = Math.floor(r.endMinute / 60).toString().padStart(2, "0");
      const m = (r.endMinute % 60).toString().padStart(2, "0");
      setEndTime(`${h}:${m}`);
    } else {
      setEndTime("");
    }
    setPriority(r.priority);
    setIsActive(r.isActive);
    setDialogOpen(true);
  };

  const handleSave = () => {
    let intVal = 0;
    const num = parseFloat(displayValue);
    if (isNaN(num)) {
      toast({ tone: "error", message: "Please enter a valid numeric adjustment value." });
      return;
    }
    if (adjustment.startsWith("percent")) {
      intVal = Math.round(num * 100);
    } else {
      intVal = Math.round(num * 100);
    }

    let startMinute: number | null = null;
    let endMinute: number | null = null;
    if (startTime && endTime) {
      const [sh, sm] = startTime.split(":").map(Number);
      const [eh, em] = endTime.split(":").map(Number);
      startMinute = sh * 60 + sm;
      endMinute = eh * 60 + em;
    }

    saveRule({
      id: editingRule?.id,
      name,
      channelId: channelId || null,
      locationId: locationId || null,
      scope,
      scopeId: scope === "all" ? null : (scopeId || null),
      adjustment,
      value: intVal,
      rounding,
      minPricePaise: minPrice ? Math.round(parseFloat(minPrice) * 100) : null,
      maxPricePaise: maxPrice ? Math.round(parseFloat(maxPrice) * 100) : null,
      daysOfWeek: selectedDays.length ? selectedDays : null,
      startMinute,
      endMinute,
      priority,
      isActive,
    });
  };

  const toggleDay = (dayIdx: number) => {
    if (selectedDays.includes(dayIdx)) {
      setSelectedDays(selectedDays.filter((d) => d !== dayIdx));
    } else {
      setSelectedDays([...selectedDays, dayIdx].sort());
    }
  };

  const toggleActive = (r: RuleItem) => {
    saveRule({
      id: r.id,
      name: r.name,
      channelId: r.channelId,
      locationId: r.locationId,
      scope: r.scope,
      scopeId: r.scopeId,
      adjustment: r.adjustment,
      value: r.value,
      rounding: r.rounding,
      minPricePaise: r.minPricePaise,
      maxPricePaise: r.maxPricePaise,
      daysOfWeek: r.daysOfWeek,
      startMinute: r.startMinute,
      endMinute: r.endMinute,
      priority: r.priority,
      isActive: !r.isActive,
    });
  };

  const formatAdjustment = (adj: RuleItem["adjustment"], val: number) => {
    switch (adj) {
      case "percent_markup":
        return `+${(val / 100).toFixed(val % 100 === 0 ? 0 : 2)}% Markup`;
      case "percent_discount":
        return `-${(val / 100).toFixed(val % 100 === 0 ? 0 : 2)}% Discount`;
      case "amount_delta":
        return `${val >= 0 ? "+" : ""}₹${(val / 100).toFixed(0)} Delta`;
      case "fixed_price":
        return `Fixed ₹${(val / 100).toFixed(0)}`;
    }
  };

  const getScopeName = (r: RuleItem) => {
    if (r.scope === "all") return "Entire Catalog";
    if (r.scope === "category") return `Category: ${categories.find((c) => c.id === r.scopeId)?.name || "Unknown"}`;
    if (r.scope === "product") return `Product: ${products.find((p) => p.id === r.scopeId)?.name || "Unknown"}`;
    if (r.scope === "variant") return `Variant: ${variants.find((v) => v.id === r.scopeId)?.name || "Unknown"}`;
    return r.scope;
  };

  return (
    <div className="space-y-6">
      {/* Conflicts Banner */}
      {conflicts.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="size-5 shrink-0 text-amber-600 mt-0.5" />
            <div className="flex-1 text-sm">
              <p className="font-semibold text-amber-950">Overlapping Rule Conflicts Detected ({conflicts.length})</p>
              <p className="mt-1 text-amber-800">
                Multiple active rules share identical channel, location, scope, and priority. The pricing engine selects one deterministically, but we recommend adjusting priorities to establish clear precedence.
              </p>
              <ul className="mt-2.5 space-y-1 text-xs">
                {conflicts.map((c, i) => (
                  <li key={i} className="flex items-center gap-1.5 font-medium">
                    <span className="font-bold underline">{c.a.name}</span> and <span className="font-bold underline">{c.b.name}</span>: {c.reason}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Rules Table / Cards */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <span>Configured Pricing Rules ({rules.length})</span>
              <Badge tone="neutral">Ordered by Priority</Badge>
            </div>
          }
          description="Rules dynamically modify base prices across sales channels (e.g. Swiggy +25% markup, Happy Hour 15-18h discounts)."
          actions={
            canManage ? (
              <Button onClick={openCreateDialog} variant="primary">
                <Plus className="size-4 mr-1.5" />
                Add Pricing Rule
              </Button>
            ) : null
          }
        />
        <CardBody className="p-0">
          {rules.length === 0 ? (
            <div className="p-12 text-center text-muted">
              <Sparkles className="size-10 mx-auto mb-3 opacity-40 text-brand-700" />
              <p className="font-medium text-ink">No automated pricing rules configured</p>
              <p className="text-sm mt-1">Direct base prices from catalog are currently being used across all channels.</p>
              {canManage && (
                <Button onClick={openCreateDialog} variant="primary" className="mt-4">
                  <Plus className="size-4 mr-1.5" />
                  Create First Rule
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase text-muted">
                  <tr>
                    <th className="px-5 py-3">Priority</th>
                    <th className="px-5 py-3">Rule Name</th>
                    <th className="px-5 py-3">Scope / Target</th>
                    <th className="px-5 py-3">Channel / Location</th>
                    <th className="px-5 py-3">Adjustment</th>
                    <th className="px-5 py-3">Schedule / Conditions</th>
                    <th className="px-5 py-3">Status</th>
                    {canManage && <th className="px-5 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rules.map((r) => {
                    const channel = channels.find((c) => c.id === r.channelId);
                    const location = locations.find((l) => l.id === r.locationId);
                    return (
                      <tr key={r.id} className="hover:bg-canvas/50 transition-colors">
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center rounded-md bg-canvas px-2 py-1 font-mono text-xs font-bold text-ink">
                            #{r.priority}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-medium text-ink">
                          <div>{r.name}</div>
                          {r.rounding !== "none" && (
                            <span className="text-[11px] text-muted font-normal">
                              Rounding: {r.rounding.replace("_", " ")}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-1 rounded bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-800">
                            <Layers className="size-3" />
                            {getScopeName(r)}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-muted">
                          <div>{channel ? channel.name : "All Channels"}</div>
                          {location && <div className="text-xs text-brand-700">{location.name}</div>}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ${
                              r.adjustment === "percent_markup"
                                ? "bg-emerald-50 text-emerald-800"
                                : r.adjustment === "percent_discount"
                                ? "bg-amber-50 text-amber-800"
                                : "bg-blue-50 text-blue-800"
                            }`}
                          >
                            {formatAdjustment(r.adjustment, r.value)}
                          </span>
                          {(r.minPricePaise || r.maxPricePaise) && (
                            <div className="mt-1 text-[11px] text-muted">
                              Bounds: ₹{(r.minPricePaise ?? 0) / 100} - ₹{r.maxPricePaise ? r.maxPricePaise / 100 : "∞"}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-muted">
                          {r.daysOfWeek && r.daysOfWeek.length > 0 ? (
                            <div className="flex items-center gap-1">
                              <Calendar className="size-3.5 text-muted" />
                              <span>{r.daysOfWeek.map((d) => DAYS[d]).join(", ")}</span>
                            </div>
                          ) : null}
                          {r.startMinute != null && r.endMinute != null ? (
                            <div className="flex items-center gap-1 mt-0.5">
                              <Clock className="size-3.5 text-muted" />
                              <span>
                                {Math.floor(r.startMinute / 60)}:{(r.startMinute % 60).toString().padStart(2, "0")} -{" "}
                                {Math.floor(r.endMinute / 60)}:{(r.endMinute % 60).toString().padStart(2, "0")}
                              </span>
                            </div>
                          ) : null}
                          {!r.daysOfWeek?.length && r.startMinute == null && <span>Always active</span>}
                        </td>
                        <td className="px-5 py-3.5">
                          {canManage ? (
                            <button
                              onClick={() => toggleActive(r)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                                r.isActive
                                  ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                              }`}
                            >
                              <span className={`size-1.5 rounded-full ${r.isActive ? "bg-emerald-600" : "bg-zinc-400"}`} />
                              {r.isActive ? "Active" : "Paused"}
                            </button>
                          ) : (
                            <Badge tone={r.isActive ? "green" : "neutral"}>
                              {r.isActive ? "Active" : "Paused"}
                            </Badge>
                          )}
                        </td>
                        {canManage && (
                          <td className="px-5 py-3.5 text-right">
                            <Button size="sm" variant="ghost" onClick={() => openEditDialog(r)}>
                              <Edit2 className="size-3.5 mr-1" />
                              Edit
                            </Button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Rule Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingRule ? "Edit Pricing Rule" : "Create Pricing Rule"}
        description="Dynamic pricing rules automatically compute live selling prices per sales channel and schedule."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave} disabled={pending || !name.trim()}>
              {pending ? "Saving..." : editingRule ? "Save Rule" : "Create Rule"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          {/* Rule Name & Priority */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Rule Name *</label>
              <input
                type="text"
                placeholder="e.g. Swiggy Marketplace Markup +25%"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Priority (Higher wins)</label>
              <input
                type="number"
                value={priority}
                onChange={(e) => setPriority(parseInt(e.target.value) || 0)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Scope & Target Selection */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Scope</label>
              <select
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value as "all" | "category" | "product" | "variant");
                  setScopeId("");
                }}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
              >
                <option value="all">Entire Catalog (All Items)</option>
                <option value="category">Specific Category</option>
                <option value="product">Specific Product</option>
                <option value="variant">Specific Variant / Size</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Target Selection</label>
              {scope === "all" ? (
                <div className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-muted">
                  Applies to all products & variants
                </div>
              ) : scope === "category" ? (
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
                >
                  <option value="">Select Category...</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : scope === "product" ? (
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
                >
                  <option value="">Select Product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
                >
                  <option value="">Select Variant...</option>
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Channel & Location */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Sales Channel</label>
              <select
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
              >
                <option value="">All Channels</option>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Location / Truck</label>
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
              >
                <option value="">All Locations</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Adjustment & Value */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Adjustment Type</label>
              <select
                value={adjustment}
                onChange={(e) => setAdjustment(e.target.value as "fixed_price" | "amount_delta" | "percent_markup" | "percent_discount")}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
              >
                <option value="percent_markup">Percent Markup (+%)</option>
                <option value="percent_discount">Percent Discount (-%)</option>
                <option value="amount_delta">Fixed Amount Delta (₹±)</option>
                <option value="fixed_price">Fixed Set Price (₹)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                {adjustment.startsWith("percent") ? "Percentage (%)" : "Amount (₹)"}
              </label>
              <input
                type="number"
                step="any"
                value={displayValue}
                onChange={(e) => setDisplayValue(e.target.value)}
                placeholder={adjustment.startsWith("percent") ? "e.g. 25" : "e.g. 199"}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Rounding Policy</label>
              <select
                value={rounding}
                onChange={(e) => setRounding(e.target.value as "none" | "nearest_1" | "nearest_5" | "nearest_10" | "end_9")}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
              >
                <option value="none">No rounding</option>
                <option value="nearest_1">Round to nearest ₹1</option>
                <option value="nearest_5">Round to nearest ₹5</option>
                <option value="nearest_10">Round to nearest ₹10</option>
                <option value="end_9">Psychological (Ends in .99 / 9)</option>
              </select>
            </div>
          </div>

          {/* Guardrails (Min/Max Price) */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Floor Price (₹ Min)</label>
              <input
                type="number"
                step="any"
                placeholder="Optional minimum price guard"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Ceiling Price (₹ Max)</label>
              <input
                type="number"
                step="any"
                placeholder="Optional maximum price guard"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Schedule / Happy Hours */}
          <div className="rounded-xl border border-line bg-canvas/30 p-3.5 space-y-3">
            <span className="text-xs font-semibold uppercase text-ink flex items-center gap-1.5">
              <Clock className="size-3.5 text-brand-700" />
              Schedule & Time Windows (Optional)
            </span>
            <div>
              <label className="block text-xs text-muted mb-1.5">Active Days of Week</label>
              <div className="flex flex-wrap gap-1.5">
                {DAYS.map((d, idx) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium border transition-colors ${
                      selectedDays.includes(idx)
                        ? "bg-brand-700 border-brand-700 text-white"
                        : "bg-surface border-line text-muted hover:border-ink hover:text-ink"
                    }`}
                  >
                    {d}
                  </button>
                ))}
                {selectedDays.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedDays([])}
                    className="text-xs text-brand-700 underline px-1"
                  >
                    Clear (All Days)
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-muted mb-1">Start Time (HH:MM)</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-lg border border-line px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none bg-surface"
                />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1">End Time (HH:MM)</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-lg border border-line px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none bg-surface"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="activeToggle"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-line text-brand-700 focus:ring-brand-500"
            />
            <label htmlFor="activeToggle" className="text-sm font-medium text-ink cursor-pointer">
              Rule is active and evaluated immediately
            </label>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
