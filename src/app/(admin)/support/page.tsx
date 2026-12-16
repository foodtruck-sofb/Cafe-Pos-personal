import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { listAdminSupportTickets } from "@/server/services/support-tickets";
import { getSettings } from "@/server/services/business";
import { SupportManager } from "./support-manager";

export const metadata = {
  title: "Support Tickets & Customer Help | Food Truck Operations",
};

export default async function SupportPage() {
  const actor = await requirePermission("customers.view");
  const canManage = can(actor, "customers.manage");
  const [tickets, settings] = await Promise.all([
    listAdminSupportTickets(db, actor),
    getSettings(db, actor.businessId),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <SupportManager
        tickets={tickets.map((t) => ({
          id: t.id,
          ticketNumber: t.ticketNumber,
          orderNumber: t.orderNumber,
          customerName: t.customerName,
          customerPhone: t.customerPhone,
          category: t.category,
          subject: t.subject,
          description: t.description,
          priority: t.priority,
          status: t.status,
          adminReply: t.adminReply,
          createdAt: t.createdAt.toISOString(),
        }))}
        canManage={canManage}
        locale={settings.locale}
        timeZone={settings.timezone}
      />
    </div>
  );
}
