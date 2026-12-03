import { and, eq } from "drizzle-orm";
import { ImageIcon, Plus } from "lucide-react";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { listProducts } from "@/server/services/catalog";
import { formatters } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/layout";
import { DataTable, Pagination, parseListParams } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/client";
import { LinkButton } from "@/components/ui/button";
import { MenuTabs } from "./menu-tabs";
import { AvailabilityToggle } from "./availability-toggle";
import { MenuBulkBar } from "./menu-bulk-bar";
import { TableCheck, TableCheckAll } from "@/components/ui/list-kit";

export const metadata = { title: "Menu & Products" };

export default async function MenuPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePermission("menu.view");
  const sp = await searchParams;
  const lp = parseListParams(sp, { sorts: ["name", "updated", "category"], defaultSort: "category", defaultDir: "asc", pageSize: 50 });
  const settings = await getSettings(db, actor.businessId);
  const [{ rows, total }, cats] = await Promise.all([
    listProducts(db, actor.businessId, { q: lp.q, categoryId: lp.get("category"), status: lp.get("status"), availability: lp.get("availability"), sort: lp.sort, dir: lp.dir, page: lp.page, pageSize: lp.pageSize }),
    db.select({ id: s.categories.id, name: s.categories.name }).from(s.categories).where(and(eq(s.categories.businessId, actor.businessId))).orderBy(s.categories.sortOrder),
  ]);
  const f = formatters(settings);
  const manage = can(actor, "menu.manage");
  const unpriced = rows.filter((r) => r.maxPrice === 0).length;

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Menu & Products"
        description="One master catalog for every channel. Channel-specific prices live in Menu Pricing."
        actions={
          manage ? (
            <LinkButton href="/menu/products/new" className="bg-brand-800 hover:bg-brand-700 shadow-sm">
              <Plus className="size-4" /> Add product
            </LinkButton>
          ) : null
        }
      />
      <MenuTabs active="products" />
      {unpriced > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 shadow-xs ft-fade-in">
          {unpriced} product(s) on this page have no price yet and are hidden from ordering screens. Open a product to set its price.
        </div>
      ) : null}
      <div className="mb-4 flex flex-wrap items-center gap-2 ft-reveal">
        <SearchBox placeholder="Search name or SKU" />
        <FilterSelect param="category" label="Category" options={cats.map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect
          param="availability"
          label="Availability"
          options={[
            { value: "available", label: "Available" },
            { value: "unavailable", label: "Unavailable" },
          ]}
        />
        <FilterSelect
          param="status"
          label="Status"
          options={[
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
            { value: "archived", label: "Archived" },
          ]}
        />
      </div>
      <Card className="ft-card-hover shadow-sm">
        {manage ? <MenuBulkBar categories={cats} /> : null}
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          rowHref={(r) => `/menu/products/${r.id}`}
          basePath="/menu"
          params={lp.params}
          state={{ sort: lp.sort, dir: lp.dir }}
          empty={<EmptyState title="No products" description="Add your first product, or import a CSV under Import &amp; Export." />}
          columns={[
            ...(manage ? [{ key: "select", header: <TableCheckAll group="menu" />, interactive: true, cell: (r: (typeof rows)[number]) => <TableCheck group="menu" id={r.id} label={r.name} /> }] : []),
            {
              key: "name",
              header: "Product",
              sortKey: "name",
              mobile: "title",
              cell: (r) => (
                <span className="inline-flex items-center gap-2">
                  {r.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.imageUrl} alt="" loading="lazy" decoding="async" className="size-8 rounded object-cover" />
                  ) : (
                    <span className="grid size-8 place-items-center rounded bg-canvas text-muted">
                      <ImageIcon className="size-4" />
                    </span>
                  )}
                  {r.name}
                  {r.kind === "combo" ? <Badge tone="violet">Combo</Badge> : null}
                </span>
              ),
            },
            { key: "category", header: "Category", sortKey: "category", cell: (r) => r.categoryName ?? "—" },
            {
              key: "price",
              header: "Base price",
              align: "right",
              cell: (r) => (r.maxPrice === 0 ? <Badge tone="amber">Not set</Badge> : <span className="tabular">{r.minPrice === r.maxPrice ? f.money(r.minPrice) : `${f.money(r.minPrice)} – ${f.money(r.maxPrice)}`}</span>),
            },
            { key: "recipe", header: "Recipe", cell: (r) => (r.hasRecipe ? <Badge tone="green">Yes</Badge> : <Badge>None</Badge>) },
            { key: "status", header: "Status", cell: (r) => (r.status === "archived" ? <Badge tone="red">Archived</Badge> : r.status === "inactive" ? <Badge>Inactive</Badge> : <Badge tone="green">Active</Badge>) },
            {
              key: "available",
              header: "Available",
              cell: (r) => (manage && r.status === "active" ? <AvailabilityToggle productId={r.id} available={r.isAvailable} reason={r.unavailableReason} /> : r.isAvailable ? "Yes" : (r.unavailableReason ?? "No")),
            },
          ]}
        />
        <Pagination basePath="/menu" params={lp.params} page={lp.page} pageSize={lp.pageSize} total={total} />
      </Card>
    </div>
  );
}
