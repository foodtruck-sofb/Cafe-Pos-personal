import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { listAdminPushDashboard } from "@/server/services/push";
import { getSettings } from "@/server/services/business";
import { PushManager } from "./push-manager";

export const metadata = {
  title: "Push Marketing & PWA Notifications | Food Truck Operations",
};

export default async function PushCampaignsPage() {
  const actor = await requirePermission("promotions.manage");
  const [dashboard, settings] = await Promise.all([
    listAdminPushDashboard(db, actor),
    getSettings(db, actor.businessId),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <PushManager
        vapidConfigured={dashboard.vapidConfigured}
        stats={dashboard.stats}
        campaigns={dashboard.campaigns.map((c) => ({
          id: c.id,
          title: c.title,
          body: c.body,
          imageUrl: c.imageUrl,
          targetUrl: c.targetUrl,
          category: c.category,
          audience: c.audience,
          status: c.status,
          scheduledAt: c.scheduledAt ? c.scheduledAt.toISOString() : null,
          sentAt: c.sentAt ? c.sentAt.toISOString() : null,
          totalTargets: c.totalTargets,
          sentCount: c.sentCount,
          failedCount: c.failedCount,
          clickCount: c.clickCount,
          createdAt: c.createdAt.toISOString(),
        }))}
        templates={dashboard.templates.map((t) => ({
          id: t.id,
          name: t.name,
          category: t.category,
          title: t.title,
          body: t.body,
          imageUrl: t.imageUrl,
          targetUrl: t.targetUrl,
        }))}
        locale={settings.locale}
        timeZone={settings.timezone}
      />
    </div>
  );
}
