import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import * as s from "@/server/db/schema";
import { queryRows } from "@/server/db/util";
import { createOrder } from "@/server/services/orders/create";
import { getOrderDetail } from "@/server/services/orders/queries";
import { bootstrapBusiness } from "@/server/services/setup";
import { freshDb } from "../helpers/db";

describe("SEC-01: RLS and multi-tenant isolation", () => {
  it("enables row-level security on every public schema table", async () => {
    const db = await freshDb();
    const rows = await queryRows<{ tablename: string; rowsecurity: boolean }>(
      db,
      sql`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(90);
    const disabled = rows.filter((r) => !r.rowsecurity).map((r) => r.tablename);
    expect(disabled).toEqual([]);
  });

  it("blocks non-bypassrls roles from reading sensitive tables when RLS is enabled", async () => {
    const db = await freshDb();
    await bootstrapBusiness(db, {
      businessName: "Tenant A",
      ownerName: "Alice",
      ownerEmail: "alice@example.test",
      ownerPassword: "correct horse battery staple",
      importMenu: false,
      gstPreset: true,
    });

    await db.execute(sql`CREATE ROLE anon_probe NOLOGIN NOBYPASSRLS`);
    await db.execute(sql`GRANT USAGE ON SCHEMA public TO anon_probe`);
    await db.execute(sql`GRANT SELECT ON public.users, public.businesses, public.orders, public.sessions TO anon_probe`);

    await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL ROLE anon_probe`);
      const usersRows = await queryRows<{ id: string }>(tx, sql`SELECT id FROM public.users`);
      const bizRows = await queryRows<{ id: string }>(tx, sql`SELECT id FROM public.businesses`);
      const orderRows = await queryRows<{ id: string }>(tx, sql`SELECT id FROM public.orders`);
      const sessionRows = await queryRows<{ id: string }>(tx, sql`SELECT id FROM public.sessions`);
      expect(usersRows).toEqual([]);
      expect(bizRows).toEqual([]);
      expect(orderRows).toEqual([]);
      expect(sessionRows).toEqual([]);
    });
  });

  it("isolates tenant data across separate businesses", async () => {
    const db = await freshDb();
    const bizA = await bootstrapBusiness(db, {
      businessName: "Cafe Alpha",
      ownerName: "Alice",
      ownerEmail: "alice@alpha.test",
      ownerPassword: "correct horse battery staple",
      importMenu: true,
      gstPreset: true,
    });
    const [bizB] = await db.insert(s.businesses).values({ name: "Cafe Beta" }).returning({ id: s.businesses.id });
    expect(bizB?.id).toBeTruthy();

    const variantsA = await queryRows<{ id: string }>(
      db,
      sql`SELECT pv.id FROM product_variants pv INNER JOIN products p ON p.id = pv.product_id WHERE p.business_id = ${bizA.businessId} LIMIT 1`,
    );
    const channelsA = await queryRows<{ id: string }>(
      db,
      sql`SELECT id FROM sales_channels WHERE business_id = ${bizA.businessId} LIMIT 1`,
    );
    expect(variantsA.length).toBe(1);
    expect(channelsA.length).toBe(1);

    await db.execute(sql`UPDATE products SET is_available = true WHERE business_id = ${bizA.businessId}`);
    await db.execute(sql`UPDATE product_variants SET base_price_paise = 10000 WHERE id = ${variantsA[0]!.id}`);

    const actorA = {
      kind: "user" as const,
      userId: bizA.ownerId,
      businessId: bizA.businessId,
      name: "Alice",
      email: "alice@alpha.test",
      isOwner: true,
      permissions: new Set<never>(),
      sessionId: "s-a",
    };

    const orderA = await createOrder(
      db,
      actorA,
      {
        idempotencyKey: "rls-tenant-isolation-key-1",
        channelId: channelsA[0]!.id,
        items: [{ variantId: variantsA[0]!.id, quantity: 1 }],
      },
      { source: "pos" },
    );

    const detailFromB = await getOrderDetail(db, bizB!.id, orderA.id);
    expect(detailFromB).toBeNull();
  });
});
