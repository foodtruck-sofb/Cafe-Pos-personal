import { createDb, resolveTarget } from "../src/server/db/create";
import { runMigrations } from "../src/server/db/migrate";
import { bootstrapBusiness, hasAnyUser } from "../src/server/services/setup";
import * as s from "../src/server/db/schema";
import { eq, inArray } from "drizzle-orm";
import { openCashSession } from "../src/server/services/cash";
import { createOrder } from "../src/server/services/orders/create";
import { recordPayment } from "../src/server/services/payments";
import { transitionOrder } from "../src/server/services/orders/lifecycle";
import { loadPermissions } from "../src/server/auth/sessions";
import type { UserActor } from "../src/server/actor";
import { assertDemoSeedAllowed } from "./demo-guard";

async function main() {
  const target = resolveTarget();
  assertDemoSeedAllowed(target);
  console.log(`Setting up local dev database at ${target.kind === "postgres" ? target.url : target.dataDir}…`);
  const db = createDb(target);
  await runMigrations(db, target);

  let businessId = "";
  let ownerId = "";

  if (await hasAnyUser(db)) {
    console.log("Database already has a user, fetching existing owner…");
    const [existingOwner] = await db.select().from(s.users).where(eq(s.users.isOwner, true)).limit(1);
    if (!existingOwner) {
      console.log("No owner found.");
      process.exit(1);
    }
    businessId = existingOwner.businessId;
    ownerId = existingOwner.id;
  } else {
    console.log("Bootstrapping business & importing seed menu…");
    const res = await bootstrapBusiness(db, {
      businessName: "Green Fork Food Truck",
      ownerName: "Test Owner",
      ownerEmail: "owner@foodtruck.test",
      ownerPassword: "local-dev-owner-pass-2026",
      importMenu: true,
      gstPreset: true,
    });
    businessId = res.businessId;
    ownerId = res.ownerId;
  }

  const owner: UserActor = {
    kind: "user",
    userId: ownerId,
    businessId,
    name: "Test Owner",
    email: "owner@foodtruck.test",
    isOwner: true,
    permissions: await loadPermissions(db, ownerId, true),
    sessionId: "seed-session",
  };

  console.log("Activating products with menu prices…");
  const products = await db.select().from(s.products).where(eq(s.products.businessId, businessId));
  // Only this business's variants, never another tenant's.
  const variants = products.length
    ? await db.select().from(s.productVariants).where(inArray(s.productVariants.productId, products.map((p) => p.id)))
    : [];

  // Set prices for variants and make products available
  const samplePrices = [14000, 16000, 18000, 22000, 24000, 26000, 19000, 28000, 15000, 20000];
  let priceIdx = 0;
  for (const v of variants) {
    const price = samplePrices[priceIdx % samplePrices.length];
    priceIdx++;
    await db.update(s.productVariants).set({ basePricePaise: price, priceIsDemo: true }).where(eq(s.productVariants.id, v.id));
  }

  for (const p of products) {
    await db.update(s.products).set({ isAvailable: true }).where(eq(s.products.id, p.id));
  }

  console.log("Opening active food truck cash shift…");
  const [truck] = await db.select().from(s.trucks).where(eq(s.trucks.businessId, businessId)).limit(1);
  const [posChannel] = await db.select().from(s.salesChannels).where(eq(s.salesChannels.code, "pos")).limit(1);
  const [kioskChannel] = await db.select().from(s.salesChannels).where(eq(s.salesChannels.code, "kiosk")).limit(1);

  if (truck) {
    try {
      await openCashSession(db, owner, {
        truckId: truck.id,
        openingFloatPaise: 200000, // Rs 2,000 opening cash
      });
      console.log("Cash session opened with Rs 2,000 float.");
    } catch {
      console.log("Cash session already open or truck assigned.");
    }
  }

  console.log("Recording initial live sample orders…");
  if (variants.length >= 3 && posChannel) {
    try {
      // Order 1: POS cash order completed
      const ord1 = await createOrder(
        db,
        owner,
        {
          idempotencyKey: "seed-order-1",
          channelId: posChannel.id,
          items: [
            { variantId: variants[0].id, quantity: 2 },
            { variantId: variants[1].id, quantity: 1 },
          ],
          customer: { name: "Aarav Sharma" },
          notes: "No onion",
        },
        { source: "pos" },
      );
      await db.update(s.orders).set({ isDemo: true }).where(eq(s.orders.id, ord1.id));
      await recordPayment(db, owner, {
        orderId: ord1.id,
        method: "cash",
        amountPaise: ord1.totalPaise,
        tenderedPaise: ord1.totalPaise,
        idempotencyKey: "seed-pay-1",
      });
      await transitionOrder(db, owner, ord1.id, "completed");
      console.log("Recorded POS order #1");
    } catch (e) {
      console.log("Order 1 skipped or exists:", (e as Error).message);
    }

    // Order 2: Kiosk digital order
    if (kioskChannel) {
      try {
        const ord2 = await createOrder(
          db,
          owner,
          {
            idempotencyKey: "seed-order-2",
            channelId: kioskChannel.id,
            items: [{ variantId: variants[2].id, quantity: 1 }],
            customer: { name: "Priya Patel" },
          },
          { source: "kiosk" },
        );
        await db.update(s.orders).set({ isDemo: true }).where(eq(s.orders.id, ord2.id));
        await recordPayment(db, owner, {
          orderId: ord2.id,
          method: "upi",
          amountPaise: ord2.totalPaise,
          idempotencyKey: "seed-pay-2",
        });
        await transitionOrder(db, owner, ord2.id, "completed");
        console.log("Recorded Kiosk order #2");
      } catch (e) {
        console.log("Order 2 skipped or exists:", (e as Error).message);
      }
    }
  }

  console.log("\nSeed completed successfully!");
  console.log("=========================================");
  console.log("Dev Credentials:");
  console.log("Email:    owner@foodtruck.test");
  console.log("Password: local-dev-owner-pass-2026");
  console.log("=========================================");
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
