import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { listCustomers, listFeedback } from "@/server/services/customers";
import { getSettings } from "@/server/services/business";
import { CustomerManager } from "./customer-manager";

export const metadata = {
  title: "Customers, Loyalty & Feedback | Food Truck Operations",
};

export default async function CustomersPage() {
  const actor = await requirePermission("customers.view");
  const canManage = can(actor, "customers.manage");

  const [customers, feedback, settings] = await Promise.all([
    listCustomers(db, actor.businessId),
    listFeedback(db, actor.businessId),
    getSettings(db, actor.businessId),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <CustomerManager
        customers={customers as Parameters<typeof CustomerManager>[0]["customers"]}
        feedback={feedback as Parameters<typeof CustomerManager>[0]["feedback"]}
        canManage={canManage}
        locale={settings.locale}
        timeZone={settings.timezone}
      />
    </div>
  );
}
