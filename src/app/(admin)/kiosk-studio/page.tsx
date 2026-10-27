import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { AlertTriangle, CheckCircle2, Clock, ImageIcon, Megaphone, MonitorSmartphone, Rocket } from "lucide-react";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { getDraft, getKioskState, validateForPublish } from "@/server/services/kiosk/config";
import { campaignState, listCampaigns } from "@/server/services/kiosk/campaigns";
import { formatters } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, Notice, StatCard } from "@/components/ui/layout";
import { LinkButton } from "@/components/ui/button";
import { MaintenanceToggle } from "./maintenance-toggle";
import { KioskPreviewFrame } from "./preview-frame";

export const metadata = { title: "Kiosk Studio" };

/** A kiosk that hasn't fetched content for this long is shown as out of sync. */
const STALE_MS = 3 * 60_000;

export default async function KioskStudioOverview() {
  const actor = await requirePermission("kiosk.content");
  const settings = await getSettings(db, actor.businessId);
  const f = formatters(settings);
  const now = new Date();
  const [draft, state, campaigns, kiosks, [mediaStats]] = await Promise.all([
    getDraft(db, actor.businessId),
    getKioskState(db, actor.businessId),
    listCampaigns(db, actor.businessId),
    db
      .select({ id: s.devices.id, name: s.devices.name, status: s.devices.status, lastSeenAt: s.devices.lastSeenAt })
      .from(s.devices)
      .where(and(eq(s.devices.businessId, actor.businessId), eq(s.devices.type, "kiosk"))),
    db
      .select({ n: sql<number>`count(*)::int`, bytes: sql<number>`coalesce(sum(${s.kioskMedia.sizeBytes}),0)::bigint` })
      .from(s.kioskMedia)
      .where(eq(s.kioskMedia.businessId, actor.businessId)),
  ]);
  const problems = await validateForPublish(db, actor.businessId, draft.config);
  const states = campaigns.map((c) => ({ c, st: campaignState(c, now) }));
  const live = states.filter((x) => x.st === "live");
  const scheduled = states.filter((x) => x.st === "scheduled");
  const canPublish = actor.isOwner || actor.permissions.has("kiosk.publish");
  const mb = (Number(mediaStats?.bytes ?? 0) / (1024 * 1024)).toFixed(1);

  return (
    <div className="space-y-5">
      {state?.maintenance ? (
        <Notice tone="red" title="Kiosk ordering is paused (maintenance mode)">
          {state.maintenanceMessage || "Customers see the maintenance screen."} Existing orders, payments and the kitchen keep working.
        </Notice>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Live content"
          value={draft.live ? `v${draft.live.version}` : "Defaults"}
          sub={draft.live ? `Published ${f.dateTime(draft.live.publishedAt)}${draft.live.publishedBy ? ` by ${draft.live.publishedBy}` : ""}` : "Nothing published yet — kiosks show the built-in Green Fork content."}
          icon={Rocket}
          href="/kiosk-studio/publish"
        />
        <StatCard
          label="Draft"
          value={draft.dirty ? "Unpublished changes" : "Up to date"}
          sub={draft.updatedAt ? `Last edited ${f.dateTime(draft.updatedAt)}` : "No edits yet"}
          icon={Clock}
          iconTone={draft.dirty ? "amber" : "brand"}
          href="/kiosk-studio/publish"
        />
        <StatCard label="Campaigns" value={`${live.length} live`} sub={`${scheduled.length} scheduled · ${campaigns.length} total`} icon={Megaphone} href="/kiosk-studio/campaigns" />
        <StatCard label="Media library" value={`${mediaStats?.n ?? 0} files`} sub={`${mb} MB stored`} icon={ImageIcon} href="/kiosk-studio/media" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Welcome screen (draft)" description="What a customer sees first. Opens the full interactive preview." actions={<LinkButton size="sm" variant="secondary" href="/kiosk-studio/publish">Preview & publish</LinkButton>} />
          <CardBody>
            <KioskPreviewFrame screen="welcome" orientation="landscape" />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Configuration check" description="Problems that would block publishing." />
          <CardBody>
            {problems.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-lime-700">
                <CheckCircle2 className="size-4" /> Draft is ready to publish.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {problems.map((p, i) => (
                  <li key={i} className="flex gap-2 text-rose-700">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {p.message}
                  </li>
                ))}
              </ul>
            )}
            {canPublish ? (
              <div className="mt-5 border-t border-line pt-4">
                <MaintenanceToggle enabled={state?.maintenance ?? false} message={state?.maintenanceMessage ?? ""} reopensAt={state?.reopensAt?.toISOString() ?? null} />
              </div>
            ) : null}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Kiosks" description="Last time each paired kiosk fetched content." actions={<LinkButton size="sm" variant="secondary" href="/devices?tab=kiosks">Manage kiosks</LinkButton>} />
          <CardBody>
            {kiosks.length === 0 ? (
              <p className="text-sm text-muted">No kiosks paired yet. Pair one under Devices to put this content on a screen.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {kiosks.map((k) => {
                  const stale = !k.lastSeenAt || now.getTime() - k.lastSeenAt.getTime() > STALE_MS;
                  return (
                    <li key={k.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="flex items-center gap-2 font-medium text-ink">
                        <MonitorSmartphone className="size-4 text-muted" /> {k.name}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="text-xs text-muted">{k.lastSeenAt ? f.dateTime(k.lastSeenAt) : "never"}</span>
                        {k.status !== "active" ? <Badge tone="neutral">{k.status}</Badge> : stale ? <Badge tone="amber">Out of sync</Badge> : <Badge tone="green">Synced</Badge>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Live & scheduled campaigns" actions={<LinkButton size="sm" variant="secondary" href="/kiosk-studio/campaigns">All campaigns</LinkButton>} />
          <CardBody>
            {live.length + scheduled.length === 0 ? (
              <p className="text-sm text-muted">No campaigns running. The attract screen uses your playlist and the default Green Fork slides.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {[...live, ...scheduled].map(({ c, st }) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                    <Link href="/kiosk-studio/campaigns" className="font-medium text-ink hover:underline">{c.name}</Link>
                    <span className="flex items-center gap-2 text-xs text-muted">
                      {st === "scheduled" && c.startsAt ? `starts ${f.dateTime(c.startsAt)}` : c.endsAt ? `ends ${f.dateTime(c.endsAt)}` : "no end date"}
                      <Badge tone={st === "live" ? "green" : "blue"}>{st}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
