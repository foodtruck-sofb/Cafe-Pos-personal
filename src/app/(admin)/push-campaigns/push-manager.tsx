"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Calendar,
  CheckCircle2,
  Copy,
  KeyRound,
  MousePointerClick,
  Plus,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { useAction, useToast } from "@/components/ui/client";
import {
  createOrSendCampaignAction,
  deleteCampaignAction,
  deleteTemplateAction,
  dispatchCampaignAction,
  generateVapidKeysAction,
  saveTemplateAction,
} from "./actions";

type CampaignRow = {
  id: string;
  title: string;
  body: string;
  imageUrl: string | null;
  targetUrl: string;
  category: string;
  audience: "all" | "registered" | "guest" | "active_recent" | "inactive";
  status: "draft" | "scheduled" | "sending" | "sent" | "failed";
  scheduledAt: string | null;
  sentAt: string | null;
  totalTargets: number;
  sentCount: number;
  failedCount: number;
  clickCount: number;
  createdAt: string;
};

type TemplateRow = {
  id: string;
  name: string;
  category: string;
  title: string;
  body: string;
  imageUrl: string | null;
  targetUrl: string;
};

export function PushManager({
  vapidConfigured,
  stats,
  campaigns,
  templates,
  locale,
  timeZone,
}: {
  vapidConfigured: boolean;
  stats: {
    totalDevices: number;
    registeredDevices: number;
    guestDevices: number;
    androidDevices: number;
    iosDevices: number;
    desktopDevices: number;
    totalSent: number;
    totalFailed: number;
    totalClicks: number;
    ctrPercent: number;
  };
  campaigns: CampaignRow[];
  templates: TemplateRow[];
  locale: string;
  timeZone: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const fmtDate = (d: string) => new Date(d).toLocaleString(locale, { timeZone });

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [targetUrl, setTargetUrl] = useState("/onlineorders/offers");
  const [category, setCategory] = useState("offers");
  const [audience, setAudience] = useState<CampaignRow["audience"]>("all");
  const [sendMode, setSendMode] = useState<"now" | "schedule">("now");
  const [scheduledAt, setScheduledAt] = useState("");

  const [generatedKeys, setGeneratedKeys] = useState<{ publicKey: string; privateKey: string } | null>(null);
  const [tplName, setTplName] = useState("");

  const { run: runCreateOrSend, pending: sending } = useAction(createOrSendCampaignAction, {
    onSuccess: (res) => {
      toast({
        tone: "success",
        message:
          res.status === "scheduled"
            ? "Campaign scheduled!"
            : `Campaign dispatched (${res.sentCount} sent, ${res.failedCount} failed).`,
      });
      setTitle("");
      setBody("");
      setImageUrl("");
      router.refresh();
    },
  });

  const { run: runDispatch, pending: dispatching } = useAction(dispatchCampaignAction, {
    onSuccess: (res) => {
      toast({ tone: "success", message: `Dispatched: ${res.sentCount} sent, ${res.failedCount} failed.` });
      router.refresh();
    },
  });

  const { run: runDeleteCamp } = useAction(deleteCampaignAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Campaign deleted." });
      router.refresh();
    },
  });

  const { run: runSaveTpl, pending: savingTpl } = useAction(saveTemplateAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Template saved." });
      setTplName("");
      router.refresh();
    },
  });

  const { run: runDeleteTpl } = useAction(deleteTemplateAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Template deleted." });
      router.refresh();
    },
  });

  const { run: runGenVapid, pending: generatingKeys } = useAction(generateVapidKeysAction, {
    onSuccess: (res) => {
      setGeneratedKeys({ publicKey: res.publicKey, privateKey: res.privateKey });
      toast({ tone: "success", message: "Generated fresh VAPID keypair — add to environment variables." });
    },
  });

  const applyTemplate = (tpl: TemplateRow) => {
    setTitle(tpl.title);
    setBody(tpl.body);
    setImageUrl(tpl.imageUrl ?? "");
    setTargetUrl(tpl.targetUrl || "/onlineorders");
    setCategory(tpl.category);
    toast({ tone: "success", message: `Loaded template "${tpl.name}" into composer.` });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runCreateOrSend({
      title,
      body,
      imageUrl: imageUrl.trim() || null,
      targetUrl,
      category,
      audience,
      sendNow: sendMode === "now",
      scheduledAt: sendMode === "schedule" && scheduledAt ? new Date(scheduledAt).toISOString() : null,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-ink">Push Marketing &amp; PWA Campaigns</h1>
          <p className="text-sm text-muted">
            Send rich Web Push promotions to installed PWA &amp; subscribed mobile/desktop customers.
          </p>
        </div>
        {!vapidConfigured ? (
          <Button variant="secondary" loading={generatingKeys} onClick={() => runGenVapid({})}>
            <KeyRound className="size-4" /> Generate VAPID Keys
          </Button>
        ) : (
          <Badge tone="green">VAPID Push Configured</Badge>
        )}
      </div>

      {!vapidConfigured ? (
        <Card>
          <CardBody className="space-y-3 border-l-4 border-amber-500">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-ink">VAPID Keys Required for Live Web Push</p>
                <p className="text-xs text-muted">
                  Add <code className="rounded bg-canvas px-1 py-0.5">VAPID_PUBLIC_KEY</code>,{" "}
                  <code className="rounded bg-canvas px-1 py-0.5">VAPID_PRIVATE_KEY</code>, and{" "}
                  <code className="rounded bg-canvas px-1 py-0.5">VAPID_SUBJECT</code> to your Vercel /{" "}
                  <code className="rounded bg-canvas px-1 py-0.5">.env</code> environment variables.
                </p>
              </div>
              {!generatedKeys ? (
                <Button size="sm" loading={generatingKeys} onClick={() => runGenVapid({})}>
                  Generate Keypair Now
                </Button>
              ) : null}
            </div>
            {generatedKeys ? (
              <div className="rounded-xl border border-line bg-canvas p-3 font-mono text-[11px] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">VAPID_PUBLIC_KEY={generatedKeys.publicKey}</span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(generatedKeys.publicKey)}
                    className="inline-flex items-center gap-1 font-sans text-xs font-bold text-brand-700"
                  >
                    <Copy className="size-3" /> Copy
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">VAPID_PRIVATE_KEY={generatedKeys.privateKey}</span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(generatedKeys.privateKey)}
                    className="inline-flex items-center gap-1 font-sans text-xs font-bold text-brand-700"
                  >
                    <Copy className="size-3" /> Copy
                  </button>
                </div>
                <p className="text-muted">VAPID_SUBJECT=mailto:ashflameshyd@gmail.com</p>
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      {/* Analytics KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Subscribed Devices</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">{stats.totalDevices}</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {stats.registeredDevices} registered · {stats.guestDevices} guest
              </p>
            </div>
            <Smartphone className="size-6 text-brand-600" />
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Platform Breakdown</p>
              <p className="mt-1 text-sm font-extrabold text-ink">
                Android {stats.androidDevices} · iOS {stats.iosDevices} · Desktop {stats.desktopDevices}
              </p>
            </div>
            <Users className="size-6 text-emerald-600" />
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Push Dispatched</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">{stats.totalSent}</p>
              <p className="mt-0.5 text-[11px] text-muted">{stats.totalFailed} failed / expired</p>
            </div>
            <Bell className="size-6 text-amber-500" />
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Measured Clicks &amp; CTR</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">
                {stats.totalClicks} <span className="text-sm font-bold text-muted">({stats.ctrPercent}%)</span>
              </p>
              <p className="mt-0.5 text-[11px] text-muted">Recorded via notification tap</p>
            </div>
            <MousePointerClick className="size-6 text-blue-600" />
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Composer */}
        <Card className="lg:col-span-7">
          <CardHeader
            title="Notification Composer"
            description="Compose a rich push campaign or schedule it for later"
          />
          <CardBody>
            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block text-xs font-bold text-ink">
                Notification Title *
                <input
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 🔥 Weekend Special – Get 20% OFF Today!"
                  className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>

              <label className="block text-xs font-bold text-ink">
                Notification Message *
                <textarea
                  required
                  rows={3}
                  maxLength={300}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Fresh charcoal tikka & loaded fries waiting. Tap to order now!"
                  className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm font-normal"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-ink">
                  Target URL (Deep Link)
                  <input
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="/onlineorders/offers"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Promotional Banner Image URL (optional)
                  <input
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="/brand/banner.png or https://..."
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-ink">
                  Category
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  >
                    <option value="offers">Offers &amp; Promos</option>
                    <option value="discount">Discount Campaign</option>
                    <option value="new_menu">New Menu Launch</option>
                    <option value="festival">Festival Special</option>
                    <option value="weekend">Weekend Promotion</option>
                    <option value="limited_time">Limited-Time Deal</option>
                    <option value="order_reminder">Order Reminder</option>
                    <option value="reengagement">Customer Re-engagement</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-ink">
                  Target Audience
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as CampaignRow["audience"])}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  >
                    <option value="all">All Subscribed Customers ({stats.totalDevices})</option>
                    <option value="registered">Registered Customers Only ({stats.registeredDevices})</option>
                    <option value="guest">Guest Subscribers Only ({stats.guestDevices})</option>
                    <option value="active_recent">Recently Active (Last 7 Days)</option>
                    <option value="inactive">Inactive Customers (14+ Days)</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-canvas/60 p-3 text-xs font-semibold">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="radio"
                    checked={sendMode === "now"}
                    onChange={() => setSendMode("now")}
                  />
                  <Send className="size-3.5 text-brand-700" /> Send Immediately
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="radio"
                    checked={sendMode === "schedule"}
                    onChange={() => setSendMode("schedule")}
                  />
                  <Calendar className="size-3.5 text-brand-700" /> Schedule for Later
                </label>
                {sendMode === "schedule" ? (
                  <input
                    type="datetime-local"
                    required
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="h-9 rounded-lg border border-line bg-white px-2.5 text-xs"
                  />
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <input
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="Save as template name..."
                    className="h-9 rounded-xl border border-line bg-white px-3 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={savingTpl}
                    disabled={!tplName.trim() || !title.trim() || !body.trim()}
                    onClick={() =>
                      runSaveTpl({
                        name: tplName,
                        category,
                        title,
                        body,
                        imageUrl: imageUrl.trim() || null,
                        targetUrl,
                      })
                    }
                  >
                    <Plus className="size-3.5" /> Save Template
                  </Button>
                </div>

                <Button type="submit" loading={sending}>
                  <Send className="size-4" />
                  {sendMode === "now" ? "Send Push Campaign" : "Schedule Campaign"}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        {/* Ready-Made Templates */}
        <Card className="lg:col-span-5">
          <CardHeader
            title="Ready-Made Marketing Templates"
            description="Click any template to load it into the composer"
          />
          <CardBody className="space-y-2.5 max-h-[520px] overflow-y-auto">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-2xl border border-line bg-canvas/40 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ink">{tpl.name}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-brand-700 border border-line hover:bg-brand-50"
                    >
                      <Sparkles className="size-3" /> Use
                    </button>
                    <button
                      type="button"
                      onClick={() => runDeleteTpl({ templateId: tpl.id })}
                      className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
                      title="Delete template"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs font-bold text-ink">{tpl.title}</p>
                <p className="text-[11px] text-muted line-clamp-2">{tpl.body}</p>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      {/* Campaign History */}
      <Card>
        <CardHeader
          title="Campaign History & Delivery Analytics"
          description="Track dispatched & scheduled notifications, delivery counts, and click performance"
        />
        <CardBody>
          {campaigns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line py-10 text-center text-sm text-muted">
              No push campaigns sent yet. Pick a template above or compose your first offer!
            </div>
          ) : (
            <div className="divide-y divide-line">
              {campaigns.map((c) => {
                const ctr = c.sentCount > 0 ? Math.round((c.clickCount / c.sentCount) * 1000) / 10 : 0;
                const tone =
                  c.status === "sent"
                    ? "green"
                    : c.status === "scheduled"
                      ? "blue"
                      : c.status === "failed"
                        ? "red"
                        : "amber";
                return (
                  <div key={c.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-ink">{c.title}</span>
                        <Badge tone={tone}>{c.status}</Badge>
                        <Badge tone="neutral">{c.audience}</Badge>
                      </div>
                      <p className="text-xs text-muted">{c.body}</p>
                      <p className="text-[11px] text-muted">
                        Target: <code className="text-ink">{c.targetUrl}</code> ·{" "}
                        {c.sentAt
                          ? `Sent ${fmtDate(c.sentAt)}`
                          : c.scheduledAt
                            ? `Scheduled for ${fmtDate(c.scheduledAt)}`
                            : `Created ${fmtDate(c.createdAt)}`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="text-right text-xs">
                        <p className="font-bold text-ink">
                          <CheckCircle2 className="mr-1 inline size-3.5 text-emerald-600" />
                          {c.sentCount} sent · {c.failedCount} failed
                        </p>
                        <p className="text-[11px] text-muted">
                          {c.clickCount} clicks ({ctr}% CTR)
                        </p>
                      </div>
                      {(c.status === "draft" || c.status === "scheduled" || c.status === "failed") ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={dispatching}
                          onClick={() => runDispatch({ campaignId: c.id })}
                        >
                          <Send className="size-3.5" /> Send Now
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => runDeleteCamp({ campaignId: c.id })}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
