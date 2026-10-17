import { db } from "@/server/db/client";
import { requireActor } from "@/server/auth/context";
import { PageHeader } from "@/components/ui/layout";
import { listNotifications } from "@/server/services/notifications";
import { NotificationCenter, type NotificationItem } from "./notification-center";

export const metadata = {
  title: "Notifications & System Alerts | Food Truck POS",
};

export default async function NotificationsPage() {
  const actor = await requireActor();
  const rawItems = await listNotifications(db, actor.businessId, {
    status: "all",
    limit: 100,
  });

  const notifications: NotificationItem[] = rawItems.map((n) => ({
    id: n.id,
    type: n.type,
    severity: n.severity as "info" | "warning" | "critical",
    title: n.title,
    body: n.body,
    link: n.link,
    dedupeKey: n.dedupeKey,
    occurrences: n.occurrences,
    createdAt: n.createdAt,
    lastOccurredAt: n.lastOccurredAt,
    readAt: n.readAt,
    resolvedAt: n.resolvedAt,
  }));

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Notifications &amp; System Alerts"
        description="Low inventory warnings, failed deliveries, offline sync status, and system alerts with automatic deduplication."
      />

      <NotificationCenter initialNotifications={notifications} />
    </div>
  );
}
