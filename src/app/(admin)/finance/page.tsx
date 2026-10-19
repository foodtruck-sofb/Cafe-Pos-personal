import Link from "next/link";
import { ArrowUpRight, DollarSign } from "lucide-react";
import { asc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { listExpenses, listExpenseCategories } from "@/server/services/finance";
import { listRecurringExpenses } from "@/server/services/recurring";
import { RecurringPanel } from "./recurring-panel";
import {
  ExpenseManager,
  type ExpenseRow,
  type CategoryOption,
  type LocationOption,
} from "./expense-manager";

export const metadata = {
  title: "Finance & Expense Management | Food Truck Operations",
};

export default async function FinancePage() {
  const actor = await requirePermission("finance.view");
  const canManage = can(actor, "expenses.manage");
  const canApprove = can(actor, "expenses.approve");

  const [expenses, categories, locations, recurring] = await Promise.all([
    listExpenses(db, actor.businessId),
    listExpenseCategories(db, actor.businessId),
    db
      .select({ id: s.locations.id, name: s.locations.name })
      .from(s.locations)
      .where(eq(s.locations.businessId, actor.businessId))
      .orderBy(asc(s.locations.name)),
    listRecurringExpenses(db, actor.businessId),
  ]);

  const expenseRows: ExpenseRow[] = expenses.map((e) => ({
    id: e.id,
    expenseDate: e.expenseDate,
    description: e.description,
    vendor: e.vendor,
    amountPaise: e.amountPaise,
    taxPaise: e.taxPaise,
    paymentMethod: e.paymentMethod,
    paymentStatus: e.paymentStatus,
    status: e.status,
    isReimbursable: e.isReimbursable,
    reimbursedAt: e.reimbursedAt,
    categoryId: e.categoryId,
    categoryName: e.categoryName,
    categoryClassification: e.categoryClassification,
    locationId: e.locationId,
    locationName: e.locationName,
    submittedByName: e.submittedByName,
    createdAt: e.createdAt,
  }));

  const categoryOptions: CategoryOption[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    classification: c.classification,
  }));

  const locationOptions: LocationOption[] = locations;

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Finance & Expense Management"
        description="Monitor operating overhead, petty cash, supplier invoices, and cash drawer reconciliations."
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Finance" },
        ]}
        actions={
          <Link href="/finance/cash">
            <Button variant="secondary" className="shadow-sm">
              <DollarSign className="size-4 mr-1 text-brand-700" />
              Cash Drawer Sessions
              <ArrowUpRight className="size-3.5 ml-1 opacity-70" />
            </Button>
          </Link>
        }
      />

      <ExpenseManager
        expenses={expenseRows}
        categories={categoryOptions}
        locations={locationOptions}
        canManage={canManage}
        canApprove={canApprove}
      />

      <RecurringPanel
        rows={recurring.map((r) => ({ id: r.r.id, categoryId: r.r.categoryId, category: r.category, description: r.r.description, amountPaise: r.r.amountPaise, frequency: r.r.frequency, nextDueOn: r.r.nextDueOn, vendor: r.r.vendor, isActive: r.r.isActive }))}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        canManage={canManage}
      />
    </div>
  );
}
