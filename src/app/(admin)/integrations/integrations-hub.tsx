"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Clock,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  RefreshCw,
  Search,
  Server,
  Settings,
  Shield,
  Unlink,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import {
  disconnectConnectionAction,
  saveConnectionAction,
  saveMappingAction,
  syncSheetsNowAction,
  verifyConnectionAction,
} from "./actions";
import { GOOGLE_SHEETS_APPS_SCRIPT } from "@/lib/google-sheets-script";

export type ProviderCard = {
  adapter: {
    id: string;
    name: string;
    kind: "marketplace" | "payments" | "backup";
    syncEveryMinutes: number | null;
    implementedCapabilities: string[];
    requirements: string[];
    credentialFields: { key: string; label: string; secret: boolean; help?: string }[];
    docsNote: string;
  };
  connection: {
    id: string;
    provider: string;
    channelId: string | null;
    channelName: string | null;
    status: string;
    externalAccountId: string | null;
    externalOutletId: string | null;
    verifiedCapabilities: string[] | null;
    syncOrders: boolean;
    syncMenu: boolean;
    syncAvailability: boolean;
    autoAcceptOrders: boolean;
    lastVerifiedAt: Date | null;
    lastSyncAt: Date | null;
    lastOrderAt: Date | null;
    lastWebhookAt: Date | null;
    lastError: string | null;
    lastErrorAt: Date | null;
    consecutiveErrors: number;
    createdAt: Date;
    publicCredentials?: Record<string, string>;
  } | null;
};

export type ProductMappingRow = {
  id: string;
  provider: string;
  externalItemId: string;
  externalName: string | null;
  variantId: string | null;
  variantName: string | null;
  productName: string | null;
  sku: string | null;
  status: "mapped" | "unmapped" | "ignored";
  createdAt: Date;
};

export type WebhookEventRow = {
  id: string;
  provider: string;
  eventId: string;
  eventType: string | null;
  signatureValid: boolean;
  payload: unknown;
  status: "received" | "processed" | "ignored" | "failed" | "rejected";
  receivedAt: Date;
};

export type IntegrationLogRow = {
  id: string;
  provider: string;
  operation: string;
  outcome: "success" | "failure" | "unsupported" | "skipped";
  detail: string | null;
  durationMs: number | null;
  createdAt: Date;
};

export type ChannelOption = {
  id: string;
  name: string;
};

export type VariantOption = {
  id: string;
  name: string;
  productName: string;
  sku: string | null;
};

export function IntegrationsHub({
  providers,
  mappings,
  webhooks,
  logs,
  channels,
  variants,
  canManage,
  locale,
  timeZone,
}: {
  locale: string;
  timeZone: string;
  providers: ProviderCard[];
  mappings: ProductMappingRow[];
  webhooks: WebhookEventRow[];
  logs: IntegrationLogRow[];
  channels: ChannelOption[];
  variants: VariantOption[];
  canManage: boolean;
}) {
  const toast = useToast();
  // Business locale and time zone, so server and browser render the same text.
  const fmtTime = (d: Date | string | number, timeOnly = false) =>
    new Date(d).toLocaleString(locale, timeOnly ? { timeZone, timeStyle: "medium" } : { timeZone, dateStyle: "medium", timeStyle: "short" });
  const [activeTab, setActiveTab] = useState<"connections" | "mappings" | "webhooks" | "logs">("connections");
  const [searchMapping, setSearchMapping] = useState("");

  // Connection Dialog
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<ProviderCard | null>(null);
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const [channelId, setChannelId] = useState("");
  const [externalOutletId, setExternalOutletId] = useState("");
  const [syncOrders, setSyncOrders] = useState(true);
  const [syncMenu, setSyncMenu] = useState(false);
  const [syncAvailability, setSyncAvailability] = useState(false);
  const [autoAcceptOrders, setAutoAcceptOrders] = useState(false);
  const [showSecrets, setShowSecrets] = useState(false);

  // Mapping Dialog
  const [mappingModalOpen, setMappingModalOpen] = useState(false);
  const [editingMapping, setEditingMapping] = useState<ProductMappingRow | null>(null);
  const [mappingProvider, setMappingProvider] = useState("swiggy");
  const [externalItemId, setExternalItemId] = useState("");
  const [externalName, setExternalName] = useState("");
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [mappingStatus, setMappingStatus] = useState<"mapped" | "unmapped" | "ignored">("mapped");

  // Selected Webhook Payload Viewer
  const [selectedWebhook, setSelectedWebhook] = useState<WebhookEventRow | null>(null);

  const { run: runSaveConnection, pending: savingConnection } = useAction(saveConnectionAction, {
    onSuccess: () => {
      setConfigModalOpen(false);
      toast({ tone: "success", message: "Integration credentials saved securely." });
    },
  });

  const { run: runVerify, pending: verifying } = useAction(verifyConnectionAction, {
    onSuccess: (res) => {
      if (res?.ok) {
        toast({ tone: "success", message: `Connection verified successfully! ${res.detail}` });
      } else {
        toast({ tone: "error", message: `Verification failed: ${res?.detail}` });
      }
    },
  });

  const { run: runSheetsSync, pending: syncingSheets } = useAction(syncSheetsNowAction, {
    onSuccess: (res) => {
      toast({ tone: res?.ok ? "success" : "error", message: res?.ok ? `Google Sheets updated. ${res.detail}` : `Sheets backup failed: ${res?.detail}` });
    },
  });

  const copyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_SHEETS_APPS_SCRIPT);
      toast({ tone: "success", message: "Apps Script copied. Paste it into Extensions → Apps Script in your sheet." });
    } catch {
      toast({ tone: "error", message: "Couldn't copy automatically. Select the script text in the dialog instead." });
    }
  };

  const { run: runDisconnect, pending: disconnecting } = useAction(disconnectConnectionAction, {
    onSuccess: () => {
      toast({ tone: "info", message: "Provider disconnected." });
    },
  });

  const { run: runSaveMapping, pending: savingMapping } = useAction(saveMappingAction, {
    onSuccess: () => {
      setMappingModalOpen(false);
      toast({ tone: "success", message: "Product SKU mapping saved." });
    },
  });

  const openConfig = (p: ProviderCard) => {
    setSelectedProvider(p);
    const initialCreds: Record<string, string> = {};
    p.adapter.credentialFields.forEach((f) => {
      initialCreds[f.key] = p.connection?.publicCredentials?.[f.key] || "";
    });
    setCredentials(initialCreds);
    setChannelId(p.connection?.channelId || (p.adapter.kind === "marketplace" ? (channels[0]?.id || "") : ""));
    setExternalOutletId(p.connection?.externalOutletId || "");
    setSyncOrders(p.connection?.syncOrders ?? true);
    setSyncMenu(p.connection?.syncMenu ?? false);
    setSyncAvailability(p.connection?.syncAvailability ?? false);
    setAutoAcceptOrders(p.connection?.autoAcceptOrders ?? false);
    setShowSecrets(false);
    setConfigModalOpen(true);
  };

  const handleSaveConnection = () => {
    if (!selectedProvider) return;
    runSaveConnection({
      provider: selectedProvider.adapter.id,
      channelId: selectedProvider.adapter.kind === "marketplace" ? (channelId || undefined) : undefined,
      externalOutletId: selectedProvider.adapter.kind === "marketplace" ? (externalOutletId || undefined) : undefined,
      credentials,
      syncOrders,
      syncMenu,
      syncAvailability,
      autoAcceptOrders,
    });
  };

  const openNewMapping = () => {
    setEditingMapping(null);
    setMappingProvider("swiggy");
    setExternalItemId("");
    setExternalName("");
    setSelectedVariantId(variants[0]?.id || "");
    setMappingStatus("mapped");
    setMappingModalOpen(true);
  };

  const openEditMapping = (m: ProductMappingRow) => {
    setEditingMapping(m);
    setMappingProvider(m.provider);
    setExternalItemId(m.externalItemId);
    setExternalName(m.externalName || "");
    setSelectedVariantId(m.variantId || "");
    setMappingStatus(m.status);
    setMappingModalOpen(true);
  };

  const handleSaveMapping = () => {
    if (!externalItemId.trim()) return;
    runSaveMapping({
      id: editingMapping?.id,
      provider: mappingProvider,
      externalItemId: externalItemId.trim(),
      externalName: externalName.trim() || undefined,
      variantId: selectedVariantId || undefined,
      status: mappingStatus,
    });
  };

  const filteredMappings = useMemo(() => {
    if (!searchMapping.trim()) return mappings;
    const q = searchMapping.toLowerCase();
    return mappings.filter(
      (m) =>
        m.externalItemId.toLowerCase().includes(q) ||
        m.externalName?.toLowerCase().includes(q) ||
        m.productName?.toLowerCase().includes(q) ||
        m.variantName?.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q),
    );
  }, [mappings, searchMapping]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Integrations & External Channels</h1>
          <p className="text-sm text-muted">
            Manage Swiggy, Zomato, Razorpay payments, SKU mappings, and monitor inbound webhooks.
          </p>
        </div>

        {canManage && activeTab === "mappings" && (
          <Button size="sm" variant="primary" onClick={openNewMapping}>
            <Layers className="h-4 w-4 mr-1.5" />
            Add Item Mapping
          </Button>
        )}
      </div>

      {/* KPI Overview */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Available Adapters</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{providers.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-lime-50 text-lime-700">
              <Zap className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Active Connections</p>
              <p className="text-2xl font-bold text-brand-700 mt-0.5">
                {providers.filter((p) => p.connection?.status === "connected" || p.connection?.status === "credentials_saved").length}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-700">
              <Server className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Catalog SKU Mappings</p>
              <p className="text-2xl font-bold text-ink mt-0.5">
                {mappings.filter((m) => m.status === "mapped").length} / {mappings.length}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700">
              <Layers className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Inbound Webhooks</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{webhooks.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-700">
              <Code2 className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-6 overflow-x-auto border-b border-line text-sm font-medium [scrollbar-width:none]">
        <button
          onClick={() => setActiveTab("connections")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "connections"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Server className="h-4 w-4" />
          Active Providers & Gateways ({providers.length})
        </button>
        <button
          onClick={() => setActiveTab("mappings")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "mappings"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Layers className="h-4 w-4" />
          Product Mappings ({mappings.length})
        </button>
        <button
          onClick={() => setActiveTab("webhooks")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "webhooks"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Code2 className="h-4 w-4" />
          Webhook Events ({webhooks.length})
        </button>
        <button
          onClick={() => setActiveTab("logs")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "logs"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Clock className="h-4 w-4" />
          Integration Logs ({logs.length})
        </button>
      </div>

      {/* TAB 1: CONNECTIONS */}
      {activeTab === "connections" && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {providers.map((p) => {
            const conn = p.connection;
            const statusTone =
              conn?.status === "connected"
                ? "green"
                : conn?.status === "credentials_saved"
                ? "blue"
                : conn?.status === "error"
                ? "red"
                : "neutral";

            return (
              <Card key={p.adapter.id} className="flex flex-col justify-between">
                <div>
                  <CardHeader
                    title={
                      <div className="flex items-center justify-between w-full">
                        <span className="font-bold text-ink">{p.adapter.name}</span>
                        <Badge tone={statusTone}>
                          {conn?.status ? conn.status.replace("_", " ").toUpperCase() : "NOT CONFIGURED"}
                        </Badge>
                      </div>
                    }
                    description={
                      p.adapter.kind === "marketplace"
                        ? "Online Food Delivery Platform"
                        : p.adapter.kind === "backup"
                        ? "Spreadsheet backup · one tab per module"
                        : p.adapter.id === "direct_upi"
                        ? "Personal / Bank UPI VPA · 0% Gateway MDR"
                        : "Online Payment Gateway"
                    }
                  />
                  <CardBody className="space-y-4 pt-2">
                    {/* Documentation Note Alert */}
                    <div className="p-3 rounded-lg bg-surface-subtle border border-line text-xs text-muted space-y-1 [overflow-wrap:anywhere]">
                      <p className="font-semibold text-ink flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5 text-brand-700" />
                        Integration Architecture Notice
                      </p>
                      <p>{p.adapter.docsNote}</p>
                    </div>

                    {/* Status Info */}
                    {conn && (
                      <div className="space-y-2 text-xs border-t border-line pt-3">
                        {conn.publicCredentials?.upiId && (
                          <div className="flex justify-between">
                            <span className="text-muted">UPI ID / VPA:</span>
                            <span className="font-mono font-bold text-lime-800">{conn.publicCredentials.upiId}</span>
                          </div>
                        )}
                        {conn.publicCredentials?.payeeName && (
                          <div className="flex justify-between">
                            <span className="text-muted">Payee Name:</span>
                            <span className="font-semibold text-ink">{conn.publicCredentials.payeeName}</span>
                          </div>
                        )}
                        {conn.channelName && (
                          <div className="flex justify-between">
                            <span className="text-muted">Mapped Channel:</span>
                            <span className="font-semibold text-ink">{conn.channelName}</span>
                          </div>
                        )}
                        {conn.externalOutletId && (
                          <div className="flex justify-between">
                            <span className="text-muted">Outlet ID:</span>
                            <span className="font-mono text-ink">{conn.externalOutletId}</span>
                          </div>
                        )}
                        {p.adapter.kind === "backup" && (
                          <div className="flex justify-between">
                            <span className="text-muted">Last Backup:</span>
                            <span className="text-ink">{conn.lastSyncAt ? fmtTime(conn.lastSyncAt) : "Not yet"}</span>
                          </div>
                        )}
                        {p.adapter.kind === "backup" && p.adapter.syncEveryMinutes && conn.status !== "disconnected" && (
                          <div className="flex justify-between">
                            <span className="text-muted">Next Backup:</span>
                            <span className="text-ink">
                              {conn.lastSyncAt
                                ? fmtTime(new Date(conn.lastSyncAt).getTime() + p.adapter.syncEveryMinutes * 60_000)
                                : "Within 5 minutes"}{" "}
                              <span className="text-muted">(every {p.adapter.syncEveryMinutes === 60 ? "hour" : `${p.adapter.syncEveryMinutes} min`})</span>
                            </span>
                          </div>
                        )}
                        {conn.lastVerifiedAt && (
                          <div className="flex justify-between">
                            <span className="text-muted">Last Verified:</span>
                            <span className="text-ink">{fmtTime(conn.lastVerifiedAt)}</span>
                          </div>
                        )}
                        {conn.lastError && (
                          <div className="p-2 rounded bg-red-50 text-red-700 text-[11px] font-medium">
                            {conn.lastError}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Requirements List */}
                    <div className="space-y-1.5 text-xs">
                      <p className="font-semibold text-ink">Onboarding Prerequisites:</p>
                      <ul className="space-y-1 text-muted pl-4 list-disc">
                        {p.adapter.requirements.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  </CardBody>
                </div>

                <div className="p-4 border-t border-line bg-surface-subtle flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {p.adapter.kind === "backup" && canManage && (
                      <Button size="sm" variant="secondary" onClick={() => void copyAppsScript()}>
                        <Copy className="h-3.5 w-3.5 mr-1" />
                        Copy Apps Script
                      </Button>
                    )}
                    {p.adapter.kind === "backup" && conn && conn.status !== "disconnected" && canManage && (
                      <Button size="sm" variant="secondary" onClick={() => runSheetsSync({})} disabled={syncingSheets}>
                        <RefreshCw className={`h-3.5 w-3.5 mr-1 ${syncingSheets ? "animate-spin" : ""}`} />
                        {syncingSheets ? "Syncing..." : "Sync now"}
                      </Button>
                    )}
                    {conn && p.adapter.kind !== "backup" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => runVerify({ provider: p.adapter.id })}
                        disabled={verifying}
                      >
                        <RefreshCw className={`h-3.5 w-3.5 mr-1 ${verifying ? "animate-spin" : ""}`} />
                        Test Connection
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {conn && conn.status !== "disconnected" && canManage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => runDisconnect({ provider: p.adapter.id })}
                        disabled={disconnecting}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <Unlink className="h-3.5 w-3.5 mr-1" />
                        Disconnect
                      </Button>
                    )}
                    {canManage && (
                      <Button size="sm" variant="primary" onClick={() => openConfig(p)}>
                        <Settings className="h-3.5 w-3.5 mr-1" />
                        {conn ? "Configure" : "Connect"}
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* TAB 2: PRODUCT MAPPINGS */}
      {activeTab === "mappings" && (
        <Card>
          <CardHeader
            title="Aggregator SKU Mappings"
            description="Link external menu items from Swiggy/Zomato to POS product variants for automated ordering and inventory deductions."
            actions={
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
                <input
                  type="text"
                  placeholder="Search item, SKU, external ID..."
                  value={searchMapping}
                  onChange={(e) => setSearchMapping(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-line bg-surface focus:border-brand-500 focus:outline-none"
                />
              </div>
            }
          />
          <CardBody className="p-0">
            {filteredMappings.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No external product mappings configured.</div>
            ) : (
              <div className="divide-y divide-line">
                {filteredMappings.map((m) => (
                  <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="p-2.5 rounded-lg bg-brand-50 text-brand-700 font-bold uppercase text-xs">
                        {m.provider}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">
                            {m.externalName || `Item #${m.externalItemId}`}
                          </span>
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-surface border border-line text-muted">
                            Ext ID: {m.externalItemId}
                          </span>
                          <Badge tone={m.status === "mapped" ? "green" : m.status === "ignored" ? "neutral" : "amber"}>
                            {m.status.toUpperCase()}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted flex items-center gap-1.5 mt-0.5">
                          <ArrowRight className="h-3 w-3 text-muted" />
                          Linked Variant:{" "}
                          <span className="font-semibold text-ink">
                            {m.productName ? `${m.productName} (${m.variantName})` : "Unlinked"}
                          </span>
                          {m.sku && <span className="font-mono text-muted">• SKU: {m.sku}</span>}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canManage && (
                        <Button size="sm" variant="ghost" onClick={() => openEditMapping(m)}>
                          Edit Mapping
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* TAB 3: WEBHOOKS */}
      {activeTab === "webhooks" && (
        <Card>
          <CardHeader
            title="Inbound Webhook Intake Stream"
            description="Idempotent event journal capturing real-time delivery and payment provider webhook callbacks."
          />
          <CardBody className="p-0">
            {webhooks.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No webhook events received yet.</div>
            ) : (
              <div className="divide-y divide-line">
                {webhooks.map((w) => (
                  <div key={w.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="p-2 rounded-lg bg-surface border border-line font-mono font-bold text-xs uppercase text-ink">
                        {w.provider}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-xs text-ink">{w.eventId}</span>
                          <Badge tone="blue">{w.eventType || "EVENT"}</Badge>
                          <Badge tone={w.signatureValid ? "green" : "red"}>
                            {w.signatureValid ? "Signature Verified" : "Unverified / Rejected"}
                          </Badge>
                          <Badge tone={w.status === "processed" ? "green" : "neutral"}>
                            {w.status.toUpperCase()}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          Received at: {fmtTime(w.receivedAt)}
                        </p>
                      </div>
                    </div>

                    <Button size="sm" variant="secondary" onClick={() => setSelectedWebhook(w)}>
                      View JSON Payload
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* TAB 4: INTEGRATION LOGS */}
      {activeTab === "logs" && (
        <Card>
          <CardHeader
            title="Operational Integration Logs"
            description="Audited execution logs of outbound API calls, verification attempts, and sync operations."
          />
          <CardBody className="p-0">
            {logs.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No integration logs recorded yet.</div>
            ) : (
              <div className="divide-y divide-line">
                {logs.map((l) => (
                  <div key={l.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div
                        className={`w-2.5 h-2.5 rounded-full ${
                          l.outcome === "success"
                            ? "bg-lime-500"
                            : l.outcome === "failure"
                            ? "bg-red-500"
                            : "bg-gray-400"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-ink uppercase text-xs">{l.provider}</span>
                          <span className="font-mono text-xs font-semibold text-muted">[{l.operation}]</span>
                          <Badge tone={l.outcome === "success" ? "green" : l.outcome === "failure" ? "red" : "neutral"}>
                            {l.outcome.toUpperCase()}
                          </Badge>
                          {l.durationMs != null && (
                            <span className="text-[11px] text-muted font-mono">{l.durationMs}ms</span>
                          )}
                        </div>
                        {l.detail && <p className="text-xs text-ink mt-0.5">{l.detail}</p>}
                      </div>
                    </div>

                    <span className="text-xs text-muted">
                      {fmtTime(l.createdAt, true)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Configure Credentials Dialog */}
      <Dialog
        open={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        title={selectedProvider ? `Configure ${selectedProvider.adapter.name}` : "Integration"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfigModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveConnection} disabled={savingConnection}>
              {savingConnection ? "Encrypting & Saving..." : "Save Credentials"}
            </Button>
          </>
        }
      >
        {selectedProvider && (
          <div className="space-y-4 py-2">
            <div className="p-3 rounded-lg bg-lime-50/70 border border-lime-200 text-xs text-lime-800 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" />
                Server-Side AES-256-GCM Encryption
              </p>
              <p>Credentials entered here are encrypted at rest with hardware/environment secret keys.</p>
            </div>

            {/* Credential Fields */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-ink uppercase">Authentication Credentials</h4>
                <button
                  type="button"
                  onClick={() => setShowSecrets(!showSecrets)}
                  className="text-xs text-brand-700 font-semibold hover:underline flex items-center gap-1"
                >
                  {showSecrets ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showSecrets ? "Hide Secrets" : "Reveal Secrets"}
                </button>
              </div>

              {selectedProvider.adapter.credentialFields.map((f) => (
                <div key={f.key}>
                  <label className="block text-xs font-semibold text-ink uppercase mb-1">
                    {f.label} {f.secret ? "🔒" : ""}
                  </label>
                  <input
                    type={f.secret && !showSecrets ? "password" : "text"}
                    placeholder={`Enter ${f.label}`}
                    value={credentials[f.key] || ""}
                    onChange={(e) => setCredentials({ ...credentials, [f.key]: e.target.value })}
                    className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono"
                  />
                  {f.help && <p className="text-[11px] text-muted mt-0.5">{f.help}</p>}
                </div>
              ))}
            </div>

            {selectedProvider.adapter.kind === "backup" && (
              <div className="space-y-2 pt-2 border-t border-line">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-ink uppercase">Apps Script for your sheet</h4>
                  <button type="button" onClick={() => void copyAppsScript()} className="text-xs text-brand-700 font-semibold hover:underline flex items-center gap-1">
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </div>
                <pre className="max-h-48 overflow-auto rounded-lg bg-surface-subtle border border-line p-3 text-[11px] leading-relaxed font-mono text-ink whitespace-pre-wrap">{GOOGLE_SHEETS_APPS_SCRIPT}</pre>
              </div>
            )}

            {/* Channel and Outlet for marketplace aggregators */}
            {selectedProvider.adapter.kind === "marketplace" && (
              <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-line">
                <div>
                  <label className="block text-xs font-semibold text-ink uppercase mb-1">
                    Associated Sales Channel
                  </label>
                  <select
                    value={channelId}
                    onChange={(e) => setChannelId(e.target.value)}
                    className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
                  >
                    <option value="">-- No specific channel --</option>
                    {channels.map((ch) => (
                      <option key={ch.id} value={ch.id}>{ch.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink uppercase mb-1">
                    External Outlet ID
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 54321"
                    value={externalOutletId}
                    onChange={(e) => setExternalOutletId(e.target.value)}
                    className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono"
                  />
                </div>
              </div>
            )}

            {/* Toggles */}
            {selectedProvider.adapter.kind === "marketplace" && (
              <div className="space-y-2 pt-2 border-t border-line text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={syncOrders}
                    onChange={(e) => setSyncOrders(e.target.checked)}
                    className="rounded border-line"
                  />
                  Sync Inbound Orders Automatically
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={autoAcceptOrders}
                    onChange={(e) => setAutoAcceptOrders(e.target.checked)}
                    className="rounded border-line"
                  />
                  Auto-Accept Orders to Kitchen Display System (KDS)
                </label>
              </div>
            )}
          </div>
        )}
      </Dialog>

      {/* Mapping Dialog */}
      <Dialog
        open={mappingModalOpen}
        onClose={() => setMappingModalOpen(false)}
        title={editingMapping ? "Edit Item Mapping" : "Map External Item SKU"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setMappingModalOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={handleSaveMapping}
              disabled={savingMapping || !externalItemId.trim()}
            >
              {savingMapping ? "Saving..." : "Save Mapping"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Provider Platform *</label>
              <select
                value={mappingProvider}
                onChange={(e) => setMappingProvider(e.target.value)}
                disabled={!!editingMapping}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="swiggy">Swiggy</option>
                <option value="zomato">Zomato</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">External Item ID *</label>
              <input
                type="text"
                placeholder="e.g. SW_BOWL_01"
                value={externalItemId}
                onChange={(e) => setExternalItemId(e.target.value)}
                disabled={!!editingMapping}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">External Item Name</label>
            <input
              type="text"
              placeholder="e.g. Masala Dosa (Swiggy Regular)"
              value={externalName}
              onChange={(e) => setExternalName(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Linked Internal Variant</label>
            <select
              value={selectedVariantId}
              onChange={(e) => setSelectedVariantId(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            >
              <option value="">-- Unmapped / No link --</option>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.productName} — {v.name} {v.sku ? `(SKU: ${v.sku})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Mapping Status</label>
            <select
              value={mappingStatus}
              onChange={(e) => setMappingStatus(e.target.value as ProductMappingRow["status"])}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            >
              <option value="mapped">Mapped (Active for sync)</option>
              <option value="unmapped">Unmapped</option>
              <option value="ignored">Ignored (Don&apos;t alert)</option>
            </select>
          </div>
        </div>
      </Dialog>

      {/* Webhook JSON Viewer Dialog */}
      <Dialog
        open={!!selectedWebhook}
        onClose={() => setSelectedWebhook(null)}
        title={selectedWebhook ? `${selectedWebhook.provider.toUpperCase()} Webhook: ${selectedWebhook.eventId}` : "Webhook"}
        footer={
          <Button variant="secondary" onClick={() => setSelectedWebhook(null)}>Close</Button>
        }
      >
        {selectedWebhook && (
          <div className="space-y-3 py-2">
            <div className="flex items-center gap-2 text-xs">
              <Badge tone="blue">{selectedWebhook.eventType || "EVENT"}</Badge>
              <Badge tone={selectedWebhook.signatureValid ? "green" : "red"}>
                {selectedWebhook.signatureValid ? "Valid Signature" : "Invalid Signature"}
              </Badge>
              <span className="text-muted ml-auto">
                {fmtTime(selectedWebhook.receivedAt)}
              </span>
            </div>

            <pre className="max-h-96 overflow-y-auto p-3 rounded-lg bg-gray-900 text-gray-100 font-mono text-xs whitespace-pre-wrap">
              {JSON.stringify(selectedWebhook.payload, null, 2)}
            </pre>
          </div>
        )}
      </Dialog>
    </div>
  );
}
