import { and, asc, count, desc, eq, gte, ilike, lte, sql, type SQL } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { cached } from "../cache";
import { round3 } from "./inventory";

export async function stockList(db: DbOrTx, businessId: string, f: { q?: string; kind?: string; status?: string; locationId?: string }) {
  const rows = await db
    .select({
      id: s.ingredients.id,
      name: s.ingredients.name,
      kind: s.ingredients.kind,
      category: s.ingredients.category,
      baseUnit: s.ingredients.baseUnit,
      avgCostPaise: s.ingredients.avgCostPaise,
      reorderLevel: s.ingredients.reorderLevel,
      reorderQuantity: s.ingredients.reorderQuantity,
      isActive: s.ingredients.isActive,
      onHand: sql<string>`coalesce((select sum(sl.quantity) from stock_levels sl where sl.ingredient_id = ${s.ingredients.id} ${f.locationId ? sql`and sl.location_id = ${f.locationId}` : sql``}), 0)`,
    })
    .from(s.ingredients)
    .where(
      and(
        eq(s.ingredients.businessId, businessId),
        f.q ? ilike(s.ingredients.name, `%${f.q}%`) : undefined,
        f.kind ? eq(s.ingredients.kind, f.kind as "ingredient") : undefined,
        f.status === "inactive" ? eq(s.ingredients.isActive, false) : eq(s.ingredients.isActive, true),
      ),
    )
    .orderBy(asc(s.ingredients.category), asc(s.ingredients.name));
  const mapped = rows.map((r) => {
    const onHand = round3(Number(r.onHand));
    const state = onHand <= 0 ? "out" : r.reorderLevel !== null && onHand <= r.reorderLevel ? "low" : "ok";
    return { ...r, onHand, valuePaise: Math.max(0, Math.round(onHand * r.avgCostPaise)), state };
  });
  return f.status === "low" ? mapped.filter((r) => r.state !== "ok") : mapped;
}

export async function movementList(
  db: DbOrTx,
  businessId: string,
  f: { ingredientId?: string; type?: string; from?: Date; to?: Date; page: number; pageSize: number },
) {
  const where: SQL | undefined = and(
    eq(s.stockMovements.businessId, businessId),
    f.ingredientId ? eq(s.stockMovements.ingredientId, f.ingredientId) : undefined,
    f.type ? eq(s.stockMovements.type, f.type as s.MovementType) : undefined,
    f.from ? gte(s.stockMovements.createdAt, f.from) : undefined,
    f.to ? lte(s.stockMovements.createdAt, f.to) : undefined,
  );
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        m: s.stockMovements,
        ingredient: s.ingredients.name,
        unit: s.ingredients.baseUnit,
        location: s.inventoryLocations.name,
        actor: s.users.name,
      })
      .from(s.stockMovements)
      .innerJoin(s.ingredients, eq(s.ingredients.id, s.stockMovements.ingredientId))
      .innerJoin(s.inventoryLocations, eq(s.inventoryLocations.id, s.stockMovements.locationId))
      .leftJoin(s.users, eq(s.users.id, s.stockMovements.actorId))
      .where(where)
      .orderBy(desc(s.stockMovements.createdAt))
      .limit(f.pageSize)
      .offset((f.page - 1) * f.pageSize),
    db.select({ total: count() }).from(s.stockMovements).where(where),
  ]);
  return { rows, total: Number(total) };
}

export async function expiringLots(db: DbOrTx, businessId: string, withinDays: number) {
  const rows = await db
    .select({ lot: s.stockLots, ingredient: s.ingredients.name, unit: s.ingredients.baseUnit, location: s.inventoryLocations.name })
    .from(s.stockLots)
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.stockLots.ingredientId))
    .innerJoin(s.inventoryLocations, eq(s.inventoryLocations.id, s.stockLots.locationId))
    .where(and(eq(s.stockLots.businessId, businessId), eq(s.stockLots.isClosed, false), sql`${s.stockLots.expiresOn} <= current_date + ${withinDays}::int`))
    .orderBy(asc(s.stockLots.expiresOn));
  return rows;
}

export async function inventoryLocations(db: DbOrTx, businessId: string) {
  return cached(`invLocations:${businessId}`, 60_000, () =>
    db
      .select()
      .from(s.inventoryLocations)
      .where(and(eq(s.inventoryLocations.businessId, businessId), eq(s.inventoryLocations.isActive, true)))
      .orderBy(desc(s.inventoryLocations.isDefault), asc(s.inventoryLocations.name)),
  );
}

export const MOVEMENT_LABEL: Record<string, string> = {
  opening: "Opening stock",
  purchase_receipt: "Goods received",
  consumption: "Sold (recipe)",
  consumption_reversal: "Order cancelled",
  waste: "Waste",
  adjustment: "Adjustment",
  count_variance: "Stocktake variance",
  transfer_in: "Transfer in",
  transfer_out: "Transfer out",
  return_to_supplier: "Returned to supplier",
  expired: "Expired",
};
