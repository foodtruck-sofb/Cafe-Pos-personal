import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import * as s from "@/server/db/schema";
import { syncAshAndFlamesCatalog } from "@/server/services/ash-flames-sync";
import { deleteCategory, duplicateProduct, saveCategory, saveProduct } from "@/server/services/catalog";
import { deleteMediaAsset, listMediaAssets, uploadMediaAsset } from "@/server/services/media-assets";
import { getPublicWebsiteBundle, placeWebsiteOrder, saveWebsiteConfig } from "@/server/services/website";
import { defaultWebsiteConfig } from "@/lib/website-config";
import { MENU } from "@/server/seed/menu-data";
import { freshDb, setupBusiness } from "../helpers/db";

describe("Ash & Flames Platform Upgrade", () => {
  it("syncs 10 categories, 41 menu entries + 1 draft platter idempotently without overwriting confirmed prices", async () => {
    const db = await freshDb();
    const { owner: actor, businessId } = await setupBusiness(db);

    const res1 = await syncAshAndFlamesCatalog(db, actor, { applyBranding: true });
    expect(res1.categoriesUpserted).toBe(10);
    expect(res1.brandingApplied).toBe(true);

    const cats = await db.select().from(s.categories).where(eq(s.categories.businessId, businessId));
    expect(cats.filter((c) => c.isActive)).toHaveLength(10);

    const prods = await db.select().from(s.products).where(eq(s.products.businessId, businessId));
    const expectedTotal = MENU.reduce((acc, c) => acc + c.items.length, 0);
    expect(expectedTotal).toBe(42); // 41 menu entries + 1 Signature Platter draft

    const activeProds = prods.filter((p) => p.status === "active");
    expect(activeProds).toHaveLength(8); // Only the 8 confirmed Beverages are active

    const draftPlatter = prods.find((p) => p.name === "The Ash & Flames Signature Platter");
    expect(draftPlatter?.status).toBe("inactive");
    expect(draftPlatter?.isAvailable).toBe(false);

    // Confirm a price on Malai Tikka (24900)
    const tikka = prods.find((p) => p.name === "Ash & Flames Malai Tikka")!;
    const [tikkaVar] = await db.select().from(s.productVariants).where(eq(s.productVariants.productId, tikka.id));
    await saveProduct(db, actor, {
      id: tikka.id,
      categoryId: tikka.categoryId,
      name: tikka.name,
      status: "active",
      variants: [{ id: tikkaVar.id, name: tikkaVar.name, basePricePaise: 24900, isDefault: true, isActive: true }],
    });

    // Re-run sync: must NOT overwrite 24900!
    const res2 = await syncAshAndFlamesCatalog(db, actor, { applyBranding: false });
    expect(res2.productsCreated).toBe(0);
    const [tikkaVarAfter] = await db.select().from(s.productVariants).where(eq(s.productVariants.productId, tikka.id));
    expect(tikkaVarAfter.basePricePaise).toBe(24900);

    const bundle = await getPublicWebsiteBundle(db);
    expect(bundle?.config.brand.layoutTemplate).toBe("ash_flames");
    expect(bundle?.config.brand.siteTitle).toBe("ASH & FLAMES");
  });

  it("enforces dependency checks on category delete and duplicates products as drafts", async () => {
    const db = await freshDb();
    const { owner: actor } = await setupBusiness(db);

    const cat = await saveCategory(db, actor, { name: "Test Grill", isActive: true });
    const prod = await saveProduct(db, actor, {
      categoryId: cat.id,
      name: "Test Kebab",
      status: "active",
      variants: [{ name: "Regular", basePricePaise: 19900, isDefault: true, isActive: true }],
    });

    await expect(deleteCategory(db, actor, cat.id)).rejects.toThrow(/Cannot delete/);

    const copy = await duplicateProduct(db, actor, prod.id);
    const [copyRow] = await db.select().from(s.products).where(eq(s.products.id, copy.id));
    expect(copyRow.status).toBe("inactive");
    expect(copyRow.name).toContain("(Copy)");

    const emptyCat = await saveCategory(db, actor, { name: "Empty Cat", isActive: true });
    await deleteCategory(db, actor, emptyCat.id);
  });

  it("uploads media assets to PostgreSQL and blocks deletion when in use", async () => {
    const db = await freshDb();
    const { owner: actor, businessId } = await setupBusiness(db);

    const png1x1 = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    const file = new File([png1x1], "tikka.png", { type: "image/png" });
    const uploaded = await uploadMediaAsset(db, actor, file, { category: "product", altText: "Tikka photo" });
    expect(uploaded.url).toBe(`/api/media/${uploaded.id}`);

    const listed = await listMediaAssets(db, businessId);
    expect(listed.some((a) => a.id === uploaded.id)).toBe(true);

    const prod = await saveProduct(db, actor, {
      name: "Photo Dish",
      imageUrl: uploaded.url,
      variants: [{ name: "Regular", basePricePaise: 10000, isDefault: true, isActive: true }],
    });

    await expect(deleteMediaAsset(db, actor, uploaded.id)).rejects.toThrow(/assigned to product/);

    await saveProduct(db, actor, {
      id: prod.id,
      name: "Photo Dish",
      imageUrl: null,
      variants: [{ name: "Regular", basePricePaise: 10000, isDefault: true, isActive: true }],
    });
    await deleteMediaAsset(db, actor, uploaded.id);
    const after = await listMediaAssets(db, businessId);
    expect(after.some((a) => a.id === uploaded.id)).toBe(false);
  });

  it("computes delivery fee and free-delivery milestone authoritatively on the server", async () => {
    const db = await freshDb();
    const { owner: actor, businessId } = await setupBusiness(db);

    const cfg = defaultWebsiteConfig("ASH & FLAMES");
    cfg.checkout.enableHomeDelivery = true;
    cfg.checkout.deliveryFeePaise = 4000;
    cfg.checkout.freeDeliveryThresholdPaise = 49900;
    cfg.checkout.minDeliveryOrderPaise = 19900;
    cfg.checkout.serviceablePincodes = "500001, 500002";
    await saveWebsiteConfig(db, actor, cfg);

    const cat = await saveCategory(db, actor, { name: "Charcoal", isActive: true });
    const prod = await saveProduct(db, actor, {
      categoryId: cat.id,
      name: "Malai Tikka",
      status: "active",
      variants: [{ name: "Regular", basePricePaise: 25000, isDefault: true, isActive: true }],
    });
    const [variant] = await db.select().from(s.productVariants).where(eq(s.productVariants.productId, prod.id));

    // Reject unserviceable pincode
    await expect(
      placeWebsiteOrder(db, {
        businessId,
        ip: "127.0.0.1",
        order: {
          idempotencyKey: "del-bad-pin-1",
          items: [{ variantId: variant.id, quantity: 1, modifierOptionIds: [] }],
          customerName: "Omer",
          customerPhone: "9876543210",
          fulfillment: "delivery",
          deliveryAddress: "12-3-45 Banjara Hills",
          deliveryPincode: "999999",
        },
      }),
    ).rejects.toThrow(/pincode/);

    // Below free delivery threshold (25000 < 49900): charges ₹40 delivery fee + ₹20 tip
    const o1 = await placeWebsiteOrder(db, {
      businessId,
      ip: "127.0.0.2",
      order: {
        idempotencyKey: "del-with-fee-1",
        items: [{ variantId: variant.id, quantity: 1, modifierOptionIds: [] }],
        customerName: "Omer",
        customerPhone: "9876543210",
        fulfillment: "delivery",
        deliveryAddress: "12-3-45 Banjara Hills",
        deliveryPincode: "500001",
        tipPaise: 2000,
        cutleryRequested: true,
      },
    });
    const [row1] = await db.select().from(s.orders).where(eq(s.orders.id, o1.id));
    expect(row1.fulfillment).toBe("delivery");
    expect(row1.deliveryFeePaise).toBe(4000);
    expect(row1.tipPaise).toBe(2000);
    expect(row1.cutleryRequested).toBe(true);
    expect(row1.totalPaise).toBe(25000 + 4000 + 2000);

    // At/above free delivery threshold (2 * 25000 = 50000 >= 49900): delivery fee is ₹0!
    const o2 = await placeWebsiteOrder(db, {
      businessId,
      ip: "127.0.0.3",
      order: {
        idempotencyKey: "del-free-1",
        items: [{ variantId: variant.id, quantity: 2, modifierOptionIds: [] }],
        customerName: "Omer",
        customerPhone: "9876543210",
        fulfillment: "delivery",
        deliveryAddress: "12-3-45 Banjara Hills",
        deliveryPincode: "500001",
      },
    });
    const [row2] = await db.select().from(s.orders).where(eq(s.orders.id, o2.id));
    expect(row2.deliveryFeePaise).toBe(0);
    expect(row2.totalPaise).toBe(50000);
  });

  it("attaches 0-paise free gift order_items from real menu products when milestone is reached", async () => {
    const db = await freshDb();
    const { owner: actor, businessId } = await setupBusiness(db);

    const cat = await saveCategory(db, actor, { name: "Charcoal", isActive: true });
    const mainDish = await saveProduct(db, actor, {
      categoryId: cat.id,
      name: "Royal Seekh",
      status: "active",
      variants: [{ name: "Regular", basePricePaise: 30000, isDefault: true, isActive: true }],
    });
    const giftDish = await saveProduct(db, actor, {
      categoryId: cat.id,
      name: "Signature Mint Chutney",
      status: "active",
      variants: [{ name: "Regular", basePricePaise: 4000, isDefault: true, isActive: true }],
    });
    const [mainVariant] = await db.select().from(s.productVariants).where(eq(s.productVariants.productId, mainDish.id));

    const cfg = defaultWebsiteConfig("ASH & FLAMES");
    cfg.checkout.milestones = [
      {
        id: "gift-tier-1",
        title: "Free Mint Chutney",
        thresholdPaise: 50000,
        rewardType: "free_gift",
        rewardValue: 0,
        giftName: "Signature Mint Chutney",
        giftProductIds: [giftDish.id],
        badgeLabel: "Free Gift",
        rewardText: "Free Signature Mint Chutney",
      },
    ];
    await saveWebsiteConfig(db, actor, cfg);

    // Order >= 50000 (2 * 30000 = 60000) should include the 0-paise gift line
    const order = await placeWebsiteOrder(db, {
      businessId,
      ip: "127.0.0.4",
      order: {
        idempotencyKey: "gift-milestone-1",
        items: [{ variantId: mainVariant.id, quantity: 2, modifierOptionIds: [] }],
        customerName: "Omer",
        customerPhone: "9876543210",
        fulfillment: "pickup",
      },
    });

    const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id));
    expect(items).toHaveLength(2);
    const giftLine = items.find((i) => i.productId === giftDish.id);
    expect(giftLine).toBeDefined();
    expect(giftLine?.unitPricePaise).toBe(0);
    expect(giftLine?.lineTotalPaise).toBe(0);
    expect(giftLine?.variantName).toBe("Free Gift");
  });
});
