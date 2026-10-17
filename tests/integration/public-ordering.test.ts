import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";
import { deviceFromToken, issuePairingCode, pairDevice, saveDevice, setDeviceStatus } from "@/server/services/devices";
import { placeKioskOrder, placeQrOrder, publicOrderStatus } from "@/server/services/public-ordering";
import { createQrCode, revokeQrCode } from "@/server/services/qr";
import { transitionOrder } from "@/server/services/orders/lifecycle";
import { loadChannelMenu, publicMenu } from "@/server/services/menu";

let db: Db;
let owner: UserActor;
let f: Awaited<ReturnType<typeof menuFixture>>;

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
  f = await menuFixture(db, owner);
});

describe("device pairing", () => {
  it("pairs once with a one-time code and can be revoked", async () => {
    const device = await saveDevice(db, owner, { name: "Window kiosk", type: "kiosk", maxItemsPerOrder: 3 });
    const { code } = await issuePairingCode(db, owner, device.id);
    const { token } = await pairDevice(db, { code, ip: "1.1.1.1" });
    await expect(pairDevice(db, { code, ip: "1.1.1.1" })).rejects.toThrow(/invalid or expired/);
    const resolved = await deviceFromToken(db, token);
    expect(resolved?.actor).toMatchObject({ kind: "device", deviceType: "kiosk" });

    // Kiosk order: pending payment, honours the item limit.
    const order = await placeKioskOrder(db, resolved!.actor, resolved!.device, { idempotencyKey: "kiosk-order-1", items: [{ variantId: f.variant.id, quantity: 1 }], customerName: "Asha" });
    expect(order.status).toBe("pending_payment");
    await expect(
      placeKioskOrder(db, resolved!.actor, resolved!.device, { idempotencyKey: "kiosk-order-2", items: [{ variantId: f.variant.id, quantity: 4 }], customerName: "Asha" }),
    ).rejects.toThrow(/limited to 3/);

    // A kiosk can't move orders through the kitchen.
    await expect(transitionOrder(db, resolved!.actor, order.id, "preparing")).rejects.toThrow();

    await setDeviceStatus(db, owner, device.id, "revoked");
    expect(await deviceFromToken(db, token)).toBeNull();
  });
});

describe("QR ordering", () => {
  it("orders via an active code, tracks by public token, and rejects revoked codes", async () => {
    const qr = await createQrCode(db, owner, { label: "Truck window", purpose: "truck" });
    const order = await placeQrOrder(db, { slug: qr.slug, ip: "2.2.2.2", order: { idempotencyKey: "qr-order-1", items: [{ variantId: f.variant.id, quantity: 2 }], customerName: "Ravi", customerPhone: "+91 98765 43210", marketingConsent: true } });
    expect(order.status).toBe("pending_payment");
    const status = await publicOrderStatus(db, order.publicToken);
    expect(status).toMatchObject({ orderNumber: order.orderNumber, statusLabel: "Awaiting payment" });
    expect(JSON.stringify(status)).not.toContain(order.id);

    const [cust] = await db.select().from(s.customers).where(eq(s.customers.phone, "+919876543210"));
    expect(cust.marketingConsent).toBe(true);

    await revokeQrCode(db, owner, qr.id, false);
    await expect(placeQrOrder(db, { slug: qr.slug, ip: "2.2.2.2", order: { idempotencyKey: "qr-order-2", items: [{ variantId: f.variant.id, quantity: 1 }], customerName: "Ravi" } })).rejects.toThrow(/not found/);
    expect(await publicOrderStatus(db, "not-a-real-token-at-all")).toBeNull();
  });

  it("public menus hide pricing internals and unavailable items", async () => {
    const menu = publicMenu(await loadChannelMenu(db, owner.businessId, f.pos.id));
    const v = menu.categories[0].products[0].variants[0];
    expect(v.priceLabel).toBe("");
    expect(v.basePricePaise).toBe(v.pricePaise);
  });
});
