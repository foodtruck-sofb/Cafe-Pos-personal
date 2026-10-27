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
  console.log(`[demo-data] Connecting to database: ${target.kind === "postgres" ? "PostgreSQL (DATABASE_URL)" : `PGlite at ${target.dataDir}`}...`);
  const db = createDb(target);
  await runMigrations(db, target);

  let businessId = "";
  let ownerId = "";

  if (await hasAnyUser(db)) {
    console.log("[demo-data] Existing database found, fetching primary owner...");
    const [existingOwner] = await db.select().from(s.users).where(eq(s.users.isOwner, true)).limit(1);
    if (!existingOwner) {
      console.error("[demo-data] Error: Database has users but no owner account found.");
      process.exit(1);
    }
    businessId = existingOwner.businessId;
    ownerId = existingOwner.id;
  } else {
    console.log("[demo-data] Initializing new business 'Green Fork Food Truck' with full catalog...");
    const res = await bootstrapBusiness(db, {
      businessName: "Green Fork Food Truck",
      ownerName: "Owner Admin",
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
    name: "Owner Admin",
    email: "owner@foodtruck.test",
    isOwner: true,
    permissions: await loadPermissions(db, ownerId, true),
    sessionId: "demo-data-session",
  };

  console.log("[demo-data] Setting up active channel pricing for catalog items...");
  const products = await db.select().from(s.products).where(eq(s.products.businessId, businessId));
  // Only this business's variants, never another tenant's.
  const variants = products.length
    ? await db.select().from(s.productVariants).where(inArray(s.productVariants.productId, products.map((p) => p.id)))
    : [];

  const samplePrices = [12000, 15000, 18000, 22000, 25000, 28000, 16000, 19000, 24000, 30000];
  let priceIdx = 0;
  for (const v of variants) {
    const price = samplePrices[priceIdx % samplePrices.length];
    priceIdx++;
    await db.update(s.productVariants).set({ basePricePaise: price, priceIsDemo: true }).where(eq(s.productVariants.id, v.id));
  }

  for (const p of products) {
    await db.update(s.products).set({ isAvailable: true }).where(eq(s.products.id, p.id));
  }

  console.log("[demo-data] Opening active shift and cash drawer...");
  const [truck] = await db.select().from(s.trucks).where(eq(s.trucks.businessId, businessId)).limit(1);
  const [posChannel] = await db.select().from(s.salesChannels).where(eq(s.salesChannels.code, "pos")).limit(1);
  const [kioskChannel] = await db.select().from(s.salesChannels).where(eq(s.salesChannels.code, "kiosk")).limit(1);
  const [qrChannel] = await db.select().from(s.salesChannels).where(eq(s.salesChannels.code, "qr")).limit(1);

  if (truck) {
    try {
      await openCashSession(db, owner, {
        truckId: truck.id,
        openingFloatPaise: 250000, // Rs 2,500 float
      });
      console.log("[demo-data] Cash session opened with Rs 2,500.00 float.");
    } catch {
      console.log("[demo-data] Cash session already active.");
    }
  }

  console.log("[demo-data] Seeding sample orders across channels...");
  if (variants.length >= 4 && posChannel) {
    // 1. POS Cash Order
    try {
      const ord1 = await createOrder(
        db,
        owner,
        {
          idempotencyKey: `demo-order-pos-${Date.now()}`,
          channelId: posChannel.id,
          items: [
            { variantId: variants[0].id, quantity: 2 },
            { variantId: variants[1].id, quantity: 1 },
          ],
          customer: { name: "Ananya Roy", phone: "9876543210" },
          notes: "Extra napkins",
        },
        { source: "pos" },
      );
      await db.update(s.orders).set({ isDemo: true }).where(eq(s.orders.id, ord1.id));
      await recordPayment(db, owner, {
        orderId: ord1.id,
        method: "cash",
        amountPaise: ord1.totalPaise,
        tenderedPaise: ord1.totalPaise,
        idempotencyKey: `demo-pay-pos-${Date.now()}`,
      });
      await transitionOrder(db, owner, ord1.id, "completed");
      console.log(`[demo-data] Created completed POS cash order ${ord1.orderNumber}`);
    } catch (e) {
      console.log("[demo-data] POS order seed note:", (e as Error).message);
    }

    // 2. Kiosk UPI Order
    if (kioskChannel) {
      try {
        const ord2 = await createOrder(
          db,
          owner,
          {
            idempotencyKey: `demo-order-kiosk-${Date.now()}`,
            channelId: kioskChannel.id,
            items: [{ variantId: variants[2].id, quantity: 2 }],
            customer: { name: "Vikram Malhotra" },
          },
          { source: "kiosk" },
        );
        await db.update(s.orders).set({ isDemo: true }).where(eq(s.orders.id, ord2.id));
        await recordPayment(db, owner, {
          orderId: ord2.id,
          method: "upi",
          amountPaise: ord2.totalPaise,
          idempotencyKey: `demo-pay-kiosk-${Date.now()}`,
        });
        await transitionOrder(db, owner, ord2.id, "completed");
        console.log(`[demo-data] Created completed Kiosk UPI order ${ord2.orderNumber}`);
      } catch (e) {
        console.log("[demo-data] Kiosk order seed note:", (e as Error).message);
      }
    }

    // 3. QR Table Order (In Preparation)
    if (qrChannel) {
      try {
        const ord3 = await createOrder(
          db,
          owner,
          {
            idempotencyKey: `demo-order-qr-${Date.now()}`,
            channelId: qrChannel.id,
            items: [{ variantId: variants[3].id, quantity: 1 }],
            customer: { name: "Siddharth Jain" },
          },
          { source: "qr" },
        );
        await db.update(s.orders).set({ isDemo: true }).where(eq(s.orders.id, ord3.id));
        await recordPayment(db, owner, {
          orderId: ord3.id,
          method: "upi",
          amountPaise: ord3.totalPaise,
          idempotencyKey: `demo-pay-qr-${Date.now()}`,
        });
        await transitionOrder(db, owner, ord3.id, "preparing");
        console.log(`[demo-data] Created active QR order ${ord3.orderNumber} in KDS prep queue`);
      } catch (e) {
        console.log("[demo-data] QR order seed note:", (e as Error).message);
      }
    }
  }

  console.log("\n[demo-data] Demo data seeded successfully!");
  console.log("=========================================");
  console.log("Credentials:");
  console.log("Email:    owner@foodtruck.test");
  console.log("Password: local-dev-owner-pass-2026");
  console.log("=========================================");
  process.exit(0);
}

main().catch((err) => {
  console.error("[demo-data] Execution failed:", err);
  process.exit(1);
});
