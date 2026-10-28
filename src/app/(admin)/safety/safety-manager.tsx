"use client";

import { useFmt } from "@/components/ui/format";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  FileCheck,
  Plus,
  ShieldCheck,
  Thermometer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { downloadCsv, ExportButton, ListPager, ListToolbar, useListView } from "@/components/ui/list-kit";
import {
  completeRunAction,
  getRunDetailsAction,
  recordResponseAction,
  saveTemplateAction,
  startRunAction,
} from "./actions";

export type ChecklistItem = {
  id: string;
  templateId: string;
  label: string;
  kind: "check" | "temperature" | "number" | "text";
  minValue: number | null;
  maxValue: number | null;
  unit: string | null;
  isRequired: boolean;
  sortOrder: number;
};

export type TemplateRow = {
  id: string;
  name: string;
  category: string;
  frequency: "per_shift" | "daily" | "weekly" | "monthly" | "on_demand";
  responsibleRole: string | null;
  dueTime: string | null;
  isActive: boolean;
  items: ChecklistItem[];
};

export type RunRow = {
  id: string;
  day: string;
  status: "in_progress" | "completed";
  exceptionCount: number;
  notes: string | null;
  createdAt: Date;
  completedAt: Date | null;
  templateId: string;
  templateName: string;
  templateCategory: string;
  truckId: string | null;
  truckName: string | null;
  startedByName: string | null;
};

export type RunDetail = RunRow & {
  items: (ChecklistItem & {
    response?: {
      checked: boolean | null;
      numericValue: number | null;
      textValue: string | null;
      isException: boolean;
      note: string | null;
    } | null;
  })[];
};

export type TruckOption = {
  id: string;
  name: string;
};

export type LocationOption = {
  id: string;
  name: string;
};

export function SafetyManager({
  templates,
  runs,
  trucks,
  locations,
  canOperate,
  canManage,
}: {
  templates: TemplateRow[];
  runs: RunRow[];
  trucks: TruckOption[];
  locations: LocationOption[];
  canOperate: boolean;
  canManage: boolean;
}) {
  const fmt = useFmt();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"runs" | "templates">("runs");
  const runView = useListView(runs, {
    getId: (r) => r.id,
    searchText: (r) => [r.templateName, r.templateCategory, r.truckName, r.startedByName, r.notes].filter(Boolean).join(" "),
    filters: {
      status: (r, v) => r.status === v,
      issues: (r, v) => (v === "yes" ? r.exceptionCount > 0 : r.exceptionCount === 0),
      template: (r, v) => r.templateId === v,
      truck: (r, v) => r.truckId === v,
      month: (r, v) => r.day.startsWith(v),
    },
    sorts: {
      day: (a, b) => a.day.localeCompare(b.day) || +new Date(a.createdAt) - +new Date(b.createdAt),
      issues: (a, b) => a.exceptionCount - b.exceptionCount,
    },
    defaultSort: "day",
  });
  const runMonths = [...new Set(runs.map((r) => r.day.slice(0, 7)))].sort().reverse();
  const exportRuns = (rows: RunRow[]) =>
    downloadCsv(
      `safety-runs-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Day", "Checklist", "Category", "Truck", "Status", "Exceptions", "Started by", "Completed at", "Notes"],
      rows.map((r) => [r.day, r.templateName, r.templateCategory, r.truckName, r.status, r.exceptionCount, r.startedByName, r.completedAt ? new Date(r.completedAt).toISOString() : "", r.notes]),
    );

  // Start Run Modal
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState(templates[0]?.id || "");
  const [selectedTruckId, setSelectedTruckId] = useState(trucks[0]?.id || "");
  const [selectedLocId, setSelectedLocId] = useState(locations[0]?.id || "");

  // Active Run Detail / Execution Modal
  const [runModalOpen, setRunModalOpen] = useState(false);
  const [activeRunDetail, setActiveRunDetail] = useState<RunDetail | null>(null);
  const [loadingRun, setLoadingRun] = useState(false);
  const [runCompletionNotes, setRunCompletionNotes] = useState("");

  // Create Template Modal
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templateCategory, setTemplateCategory] = useState("Daily Kitchen Safety");
  const [templateFrequency, setTemplateFrequency] = useState<"per_shift" | "daily" | "weekly" | "monthly" | "on_demand">("daily");
  const [templateRole, setTemplateRole] = useState("Kitchen Chef");

  const { run: runStart, pending: starting } = useAction(startRunAction, {
    onSuccess: (newRun) => {
      setStartModalOpen(false);
      toast({ tone: "success", message: "Checklist run started." });
      if (newRun?.id) {
        handleOpenRun(newRun.id);
      }
    },
  });

  const { run: runRecordResponse } = useAction(recordResponseAction, {
    onSuccess: () => {
      // Re-fetch detail
      if (activeRunDetail) {
        getRunDetailsAction(activeRunDetail.id).then((fresh) => {
          if (fresh) setActiveRunDetail(fresh as RunDetail);
        });
      }
    },
  });

  const { run: runComplete, pending: completing } = useAction(completeRunAction, {
    onSuccess: () => {
      setRunModalOpen(false);
      toast({ tone: "success", message: "Safety checklist completed and signed off." });
    },
  });

  const { run: runSaveTemplate, pending: savingTemplate } = useAction(saveTemplateAction, {
    onSuccess: () => {
      setTemplateModalOpen(false);
      toast({ tone: "success", message: "Checklist template saved." });
    },
  });

  const handleOpenRun = async (runId: string) => {
    setLoadingRun(true);
    setRunModalOpen(true);
    try {
      const data = await getRunDetailsAction(runId);
      if (data) {
        setActiveRunDetail(data as RunDetail);
        setRunCompletionNotes(data.notes || "");
      }
    } finally {
      setLoadingRun(false);
    }
  };

  const handleToggleCheck = (itemId: string, currentVal: boolean | null | undefined) => {
    if (!activeRunDetail || activeRunDetail.status === "completed") return;
    runRecordResponse({
      runId: activeRunDetail.id,
      itemId,
      checked: !currentVal,
    });
  };

  const handleNumericBlur = (itemId: string, val: string) => {
    if (!activeRunDetail || activeRunDetail.status === "completed") return;
    const num = parseFloat(val);
    if (isNaN(num)) return;
    runRecordResponse({
      runId: activeRunDetail.id,
      itemId,
      numericValue: num,
    });
  };

  const handleCompleteRun = () => {
    if (!activeRunDetail) return;
    runComplete({
      runId: activeRunDetail.id,
      notes: runCompletionNotes.trim() || undefined,
    });
  };

  const handleSaveNewTemplate = () => {
    if (!templateName.trim()) return;
    runSaveTemplate({
      name: templateName.trim(),
      category: templateCategory.trim(),
      frequency: templateFrequency,
      responsibleRole: templateRole.trim() || null,
      isActive: true,
      items: [
        {
          label: "Chiller Fridge Temperature",
          kind: "temperature",
          minValue: 1,
          maxValue: 4,
          unit: "°C",
          isRequired: true,
          sortOrder: 0,
        },
        {
          label: "Deep Freezer Temperature",
          kind: "temperature",
          minValue: -25,
          maxValue: -18,
          unit: "°C",
          isRequired: true,
          sortOrder: 1,
        },
        {
          label: "Food Prep Stainless Table Sanitization",
          kind: "check",
          isRequired: true,
          sortOrder: 2,
        },
        {
          label: "Generator Fuel & Oil Level Check",
          kind: "check",
          isRequired: true,
          sortOrder: 3,
        },
      ],
    });
  };

  const completedRunsCount = useMemo(() => runs.filter((r) => r.status === "completed").length, [runs]);
  const totalExceptionsFlagged = useMemo(
    () => runs.reduce((acc, r) => acc + r.exceptionCount, 0),
    [runs],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Food Safety & Compliance</h1>
          <p className="text-sm text-muted">
            Daily pre-trip and closing safety checklists, HACCP temperature monitoring, and exception logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canOperate && (
            <Button size="sm" variant="accent" onClick={() => setStartModalOpen(true)}>
              <Thermometer className="h-4 w-4 mr-1.5" />
              Start Safety Checklist
            </Button>
          )}
          {canManage && activeTab === "templates" && (
            <Button size="sm" variant="primary" onClick={() => setTemplateModalOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" />
              New Template
            </Button>
          )}
        </div>
      </div>

      {/* KPI Overview */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Total Completed Runs</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{completedRunsCount}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-lime-50 text-lime-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Exceptions Flagged</p>
              <p className="text-2xl font-bold text-red-600 mt-0.5">{totalExceptionsFlagged}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-red-50 text-red-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Active Templates</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{templates.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-700">
              <FileCheck className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Compliance Rate</p>
              <p className="text-2xl font-bold text-lime-700 mt-0.5">
                {runs.length > 0
                  ? `${Math.round(((runs.length - totalExceptionsFlagged) / runs.length) * 100)}%`
                  : "100%"}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 overflow-x-auto border-b border-line text-sm font-medium [scrollbar-width:none]">
        <button
          onClick={() => setActiveTab("runs")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "runs"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Clock className="h-4 w-4" />
          Safety Inspection Runs ({runs.length})
        </button>
        <button
          onClick={() => setActiveTab("templates")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "templates"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <FileCheck className="h-4 w-4" />
          Checklist Templates ({templates.length})
        </button>
      </div>

      {/* TAB 1: RUNS LIST */}
      {activeTab === "runs" && (
        <Card>
          <CardHeader
            title="Daily Inspection Logs & Temperature Runs"
            description="HACCP compliance logs, temperature readings, and sign-offs."
          />
          <ListToolbar
            view={runView}
            placeholder="Search checklist, truck, staff…"
            filters={[
              { key: "status", label: "Status", options: [{ value: "in_progress", label: "In progress" }, { value: "completed", label: "Completed" }] },
              { key: "issues", label: "Exceptions", options: [{ value: "yes", label: "Has exceptions" }, { value: "no", label: "All clear" }] },
              { key: "template", label: "Checklist", options: templates.map((t) => ({ value: t.id, label: t.name })) },
              { key: "truck", label: "Truck", options: trucks.map((t) => ({ value: t.id, label: t.name })) },
              { key: "month", label: "Month", options: runMonths.map((m) => ({ value: m, label: m })) },
            ]}
            sorts={[
              { key: "day", label: "Day" },
              { key: "issues", label: "Exceptions" },
            ]}
          >
            <ExportButton onClick={() => exportRuns(runView.filtered)} label={runView.activeFilterCount ? `Export ${runView.filtered.length}` : "Export all"} />
          </ListToolbar>
          <CardBody className="p-0">
            {runView.filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                {runs.length ? "No runs match these filters." : <>No safety inspection runs recorded yet. Click &ldquo;Start Safety Checklist&rdquo; to begin.</>}
              </div>
            ) : (
              <div className="divide-y divide-line">
                {runView.visible.map((r) => (
                  <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div
                        className={`p-2.5 rounded-lg ${
                          r.exceptionCount > 0
                            ? "bg-red-50 text-red-700"
                            : r.status === "completed"
                            ? "bg-lime-50 text-lime-800"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {r.exceptionCount > 0 ? (
                          <AlertTriangle className="h-5 w-5" />
                        ) : (
                          <CheckCircle2 className="h-5 w-5" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink">{r.templateName}</span>
                          <Badge tone={r.status === "completed" ? "green" : "blue"}>
                            {r.status === "completed" ? "Completed" : "In Progress"}
                          </Badge>
                          {r.exceptionCount > 0 ? (
                            <Badge tone="red">{r.exceptionCount} Violation(s)</Badge>
                          ) : (
                            <Badge tone="green">0 Violations</Badge>
                          )}
                          {r.truckName && <Badge tone="neutral">{r.truckName}</Badge>}
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          Date: {r.day} • Started by {r.startedByName || "Staff"} •{" "}
                          {fmt.time(r.createdAt)}
                        </p>
                      </div>
                    </div>

                    <Button size="sm" variant="secondary" onClick={() => handleOpenRun(r.id)}>
                      {r.status === "in_progress" ? "Execute / Fill" : "Inspect Run"}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
          <ListPager view={runView} />
        </Card>
      )}

      {/* TAB 2: TEMPLATES CONFIG */}
      {activeTab === "templates" && (
        <Card>
          <CardHeader
            title="SOP & Checklist Templates"
            description="Defined standard operating procedures, frequency, and critical control limits."
          />
          <CardBody className="p-0">
            <div className="divide-y divide-line">
              {templates.map((t) => (
                <div key={t.id} className="p-4 hover:bg-surface-subtle transition-colors space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileCheck className="h-5 w-5 text-brand-700" />
                      <span className="font-semibold text-ink">{t.name}</span>
                      <Badge tone="violet">{t.category}</Badge>
                      <Badge tone="neutral">{t.frequency.toUpperCase()}</Badge>
                    </div>
                    <span className="text-xs font-semibold text-muted">
                      {t.items.length} inspection items
                    </span>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 text-xs text-muted pl-7">
                    {t.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between border-b border-line pb-1">
                        <span>• {item.label}</span>
                        {item.kind === "temperature" && (
                          <span className="font-mono text-ink">
                            Safe: {item.minValue}°C to {item.maxValue}°C
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {/* Start Run Modal */}
      <Dialog
        open={startModalOpen}
        onClose={() => setStartModalOpen(false)}
        title="Start Safety Checklist Run"
        footer={
          <>
            <Button variant="ghost" onClick={() => setStartModalOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={starting || !selectedTemplateId}
              onClick={() =>
                runStart({
                  templateId: selectedTemplateId,
                  truckId: selectedTruckId || undefined,
                  locationId: selectedLocId || undefined,
                })
              }
            >
              {starting ? "Starting..." : "Begin Inspection"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Checklist Template *</label>
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>{t.name} ({t.category})</option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Truck Vehicle</label>
              <select
                value={selectedTruckId}
                onChange={(e) => setSelectedTruckId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="">-- No specific truck --</option>
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Trading Location</label>
              <select
                value={selectedLocId}
                onChange={(e) => setSelectedLocId(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="">-- No specific location --</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </Dialog>

      {/* Active Run Execution Drawer / Dialog */}
      <Dialog
        open={runModalOpen}
        onClose={() => setRunModalOpen(false)}
        title={activeRunDetail ? `${activeRunDetail.templateName} (${activeRunDetail.day})` : "Checklist Run"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRunModalOpen(false)}>Close</Button>
            {activeRunDetail?.status === "in_progress" && canOperate && (
              <Button variant="primary" onClick={handleCompleteRun} disabled={completing}>
                {completing ? "Completing..." : "Complete & Sign Off"}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4 py-2">
          {loadingRun ? (
            <div className="p-8 text-center text-sm text-muted">Loading checklist items...</div>
          ) : activeRunDetail ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-surface-subtle border border-line rounded-lg text-xs">
                <div>
                  <span className="font-semibold text-ink">Status: </span>
                  <Badge tone={activeRunDetail.status === "completed" ? "green" : "blue"}>
                    {activeRunDetail.status.toUpperCase()}
                  </Badge>
                </div>
                <div>
                  <span className="font-semibold text-ink">Violations: </span>
                  <span
                    className={`font-bold ${
                      activeRunDetail.exceptionCount > 0 ? "text-red-600" : "text-lime-700"
                    }`}
                  >
                    {activeRunDetail.exceptionCount}
                  </span>
                </div>
              </div>

              {/* Items List */}
              <div className="divide-y divide-line border border-line rounded-lg">
                {activeRunDetail.items.map((item) => {
                  const resp = item.response;
                  const isEx = resp?.isException;

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 space-y-2 transition-colors ${
                        isEx ? "bg-red-50/50" : "hover:bg-surface-subtle"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <p className="text-sm font-semibold text-ink flex items-center gap-1.5">
                            {item.label}
                            {item.isRequired && <span className="text-red-500">*</span>}
                          </p>
                          {item.kind === "temperature" && (
                            <p className="text-xs text-muted font-mono">
                              Target Range: {item.minValue}°C to {item.maxValue}°C
                            </p>
                          )}
                        </div>

                        {/* Input widget */}
                        <div className="flex items-center gap-2">
                          {item.kind === "check" ? (
                            <button
                              type="button"
                              onClick={() => handleToggleCheck(item.id, resp?.checked)}
                              disabled={activeRunDetail.status === "completed"}
                              className={`w-6 h-6 rounded flex items-center justify-center border transition-colors ${
                                resp?.checked
                                  ? "bg-[#151515] border-[#151515] text-lime-300"
                                  : "border-line bg-surface hover:border-brand-500"
                              }`}
                            >
                              {resp?.checked && <Check className="h-4 w-4" />}
                            </button>
                          ) : (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                step="0.1"
                                defaultValue={resp?.numericValue ?? ""}
                                onBlur={(e) => handleNumericBlur(item.id, e.target.value)}
                                disabled={activeRunDetail.status === "completed"}
                                className={`w-24 text-right rounded border px-2 py-1 text-xs font-mono font-bold ${
                                  isEx
                                    ? "border-red-500 text-red-700 bg-red-50"
                                    : "border-line bg-surface"
                                }`}
                              />
                              <span className="text-xs text-muted">{item.unit || "units"}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Exception Warning Alert */}
                      {isEx && (
                        <div className="flex items-center gap-2 p-2 rounded bg-red-100/70 text-red-800 text-xs font-semibold">
                          <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                          <span>OUT OF SAFE RANGE! Temperature violation flagged. Corrective action required.</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Completion Notes */}
              <div>
                <label className="block text-xs font-semibold text-ink uppercase mb-1">
                  Corrective Actions / Shift Notes
                </label>
                <textarea
                  rows={2}
                  value={runCompletionNotes}
                  onChange={(e) => setRunCompletionNotes(e.target.value)}
                  disabled={activeRunDetail.status === "completed"}
                  placeholder="e.g. Fridge thermostat adjusted; re-checked at 3.2°C after 30 mins."
                  className="w-full rounded-lg border border-line p-2 text-xs bg-surface"
                />
              </div>
            </div>
          ) : null}
        </div>
      </Dialog>

      {/* New Template Modal */}
      <Dialog
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title="Create Checklist Template"
        footer={
          <>
            <Button variant="ghost" onClick={() => setTemplateModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveNewTemplate} disabled={savingTemplate || !templateName.trim()}>
              {savingTemplate ? "Saving..." : "Save Template"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Template Name *</label>
            <input
              type="text"
              placeholder="e.g. Daily Opening & Temperature Log"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Category</label>
              <input
                type="text"
                value={templateCategory}
                onChange={(e) => setTemplateCategory(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Frequency</label>
              <select
                value={templateFrequency}
                onChange={(e) =>
                  setTemplateFrequency(
                    e.target.value as "daily" | "per_shift" | "weekly" | "monthly" | "on_demand",
                  )
                }
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="daily">Daily</option>
                <option value="per_shift">Per Shift</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="on_demand">On Demand</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Responsible Role</label>
            <input
              type="text"
              value={templateRole}
              onChange={(e) => setTemplateRole(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
