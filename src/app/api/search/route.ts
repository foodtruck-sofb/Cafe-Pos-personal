import { ilike, or, eq, and, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { getActor } from "@/server/auth/context";
import { AppError, errorHeaders, httpStatus, logError } from "@/server/errors";
import { enforceRateLimit } from "@/server/rate-limit";

export async function GET(req: Request) {
  const actor = await getActor();
  if (!actor) return Response.json({ results: [] }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q")?.trim() ?? "").slice(0, 100);
  if (q.length < 2) return Response.json({ results: [] });

  const escaped = q.replace(/[%_\\]/g, "\\$&");
  const pattern = `%${escaped}%`;
  const results: { type: string; label: string; sub?: string; href: string }[] = [];

  try {
    await enforceRateLimit(db, `search:${actor.userId ?? actor.businessId}`, 120, 60);
    const canOrders = actor.permissions.has("orders.view") || actor.isOwner;
    const canMenu = actor.permissions.has("menu.view") || actor.isOwner;
    const canInv = actor.permissions.has("inventory.view") || actor.isOwner;
    const canCust = actor.permissions.has("customers.view") || actor.isOwner;
    const canSup = actor.permissions.has("suppliers.manage") || actor.isOwner;
    const canStaff = actor.permissions.has("staff.view") || actor.isOwner;

    const [orders, products, ingredients, customers, suppliers, staffMembers] = await Promise.all([
      canOrders
        ? db
            .select({
              id: s.orders.id,
              orderNumber: s.orders.orderNumber,
              customerName: s.orders.customerName,
              customerPhone: s.orders.customerPhone,
              totalPaise: s.orders.totalPaise,
            })
            .from(s.orders)
            .where(
              and(
                eq(s.orders.businessId, actor.businessId),
                or(
                  ilike(s.orders.orderNumber, pattern),
                  ilike(s.orders.customerName, pattern),
                  ilike(s.orders.customerPhone, pattern),
                  ilike(s.orders.externalOrderId, pattern),
                ),
              ),
            )
            .limit(5)
        : Promise.resolve([]),
      canMenu
        ? db
            .select({
              id: s.products.id,
              name: s.products.name,
              description: s.products.description,
            })
            .from(s.products)
            .where(
              and(
                eq(s.products.businessId, actor.businessId),
                or(ilike(s.products.name, pattern), ilike(s.products.description, pattern)),
              ),
            )
            .limit(5)
        : Promise.resolve([]),
      canInv
        ? db
            .select({
              id: s.ingredients.id,
              name: s.ingredients.name,
              baseUnit: s.ingredients.baseUnit,
            })
            .from(s.ingredients)
            .where(
              and(
                eq(s.ingredients.businessId, actor.businessId),
                ilike(s.ingredients.name, pattern),
              ),
            )
            .limit(5)
        : Promise.resolve([]),
      canCust
        ? db
            .select({
              id: s.customers.id,
              name: s.customers.name,
              phone: s.customers.phone,
              pointsBalance: s.customers.pointsBalance,
            })
            .from(s.customers)
            .where(
              and(
                eq(s.customers.businessId, actor.businessId),
                or(ilike(s.customers.name, pattern), ilike(s.customers.phone, pattern)),
              ),
            )
            .limit(5)
        : Promise.resolve([]),
      canSup
        ? db
            .select({
              id: s.suppliers.id,
              name: s.suppliers.name,
              contactName: s.suppliers.contactName,
              phone: s.suppliers.phone,
            })
            .from(s.suppliers)
            .where(
              and(
                eq(s.suppliers.businessId, actor.businessId),
                or(ilike(s.suppliers.name, pattern), ilike(s.suppliers.contactName, pattern)),
              ),
            )
            .limit(5)
        : Promise.resolve([]),
      canStaff
        ? db
            .select({
              id: s.users.id,
              name: s.users.name,
              email: s.users.email,
              phone: s.users.phone,
              status: s.users.status,
            })
            .from(s.users)
            .where(
              and(
                eq(s.users.businessId, actor.businessId),
                or(
                  ilike(s.users.name, pattern),
                  ilike(s.users.email, pattern),
                  sql`coalesce(${s.users.phone}, '') ilike ${pattern}`,
                ),
              ),
            )
            .limit(5)
        : Promise.resolve([]),
    ]);

    for (const o of orders) {
      results.push({
        type: "Order",
        label: o.orderNumber,
        sub: `${o.customerName ?? "Guest"}${o.customerPhone ? ` · ${o.customerPhone}` : ""} · ₹${(o.totalPaise / 100).toFixed(0)}`,
        href: `/orders/${o.id}`,
      });
    }
    for (const p of products) {
      results.push({
        type: "Product",
        label: p.name,
        sub: p.description ? p.description.slice(0, 40) : "Menu item",
        href: `/menu/products/${p.id}`,
      });
    }
    for (const i of ingredients) {
      results.push({
        type: "Ingredient",
        label: i.name,
        sub: `Base unit: ${i.baseUnit}`,
        href: `/inventory/ingredients/${i.id}`,
      });
    }
    for (const c of customers) {
      results.push({
        type: "Customer",
        label: c.name ?? c.phone ?? "Customer",
        sub: `${c.phone ?? "No phone"} · ${c.pointsBalance} pts`,
        href: `/customers`,
      });
    }
    for (const sup of suppliers) {
      results.push({
        type: "Supplier",
        label: sup.name,
        sub: sup.contactName ? `Contact: ${sup.contactName}` : "Supplier",
        href: `/suppliers`,
      });
    }
    for (const st of staffMembers) {
      results.push({
        type: "Staff",
        label: st.name,
        sub: `${st.phone ?? st.email} · ${st.status}`,
        href: `/staff`,
      });
    }
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message, results: [] }, { status: httpStatus(err), headers: errorHeaders(err) });
    logError("api.search", err);
  }

  return Response.json({ results });
}
