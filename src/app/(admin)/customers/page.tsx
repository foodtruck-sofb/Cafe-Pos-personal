import { and, asc, eq, ne } from "drizzle-orm";
import * as s from "@/server/db/schema";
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

  const [customers, feedback, settings, products, coupons] = await Promise.all([
    listCustomers(db, actor.businessId),
    listFeedback(db, actor.businessId),
    getSettings(db, actor.businessId),
    db
      .select({ id: s.products.id, name: s.products.name })
      .from(s.products)
      .where(and(eq(s.products.businessId, actor.businessId), ne(s.products.status, "archived")))
      .orderBy(asc(s.products.name)),
    db
      .select({ code: s.coupons.code, name: s.coupons.name })
      .from(s.coupons)
      .where(and(eq(s.coupons.businessId, actor.businessId), eq(s.coupons.isActive, true)))
      .orderBy(asc(s.coupons.code)),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <CustomerManager
        customers={customers as Parameters<typeof CustomerManager>[0]["customers"]}
        feedback={feedback as Parameters<typeof CustomerManager>[0]["feedback"]}
        products={products}
        coupons={coupons}
        canManage={canManage}
        locale={settings.locale}
        timeZone={settings.timezone}
      />
    </div>
  );
}
