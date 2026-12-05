import { describe, expect, it } from "vitest";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";
import { defaultWebsiteConfig } from "@/lib/website-config";
import {
  activateMealPass,
  getPublicWebsiteBundle,
  getWebsiteConfig,
  joinPublicRewards,
  lookupCustomerPortalByPhone,
  placeWebsiteOrder,
  redeemMealPassPunch,
  requestPublicMealPass,
  saveMealPassPlan,
  saveWebsiteConfig,
  validatePublicReferralCode,
} from "@/server/services/website";
import { upsertCustomerByPhone } from "@/server/services/customers";
import { updateSettings } from "@/server/services/business";
import { createOrder } from "@/server/services/orders/create";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";

describe("Customer Website CMS, Meal Passes & Growth", () => {
  it("saves website config, custom pages, and loads public bundle safely", async () => {
    const db = await freshDb();
    const { businessId, owner } = await setupBusiness(db);
    await menuFixture(db, owner);

    const cfg = defaultWebsiteConfig("Green Fork Test");
    cfg.brand.siteTitle = "Green Fork Custom";
    cfg.customPages.push({
      id: "pg-1",
      slug: "nutrition",
      title: "Nutrition Guide",
      seoDescription: "Macros and ingredients",
      isPublished: true,
      showInNav: true,
      sections: [],
    });

    await saveWebsiteConfig(db, owner, cfg);
    const loaded = await getWebsiteConfig(db, businessId);
    expect(loaded.brand.siteTitle).toBe("Green Fork Custom");
    expect(loaded.customPages.some((p) => p.slug === "nutrition")).toBe(true);

    const bundle = await getPublicWebsiteBundle(db);
    expect(bundle).not.toBeNull();
    expect(bundle!.config.brand.siteTitle).toBe("Green Fork Custom");
  });

  it("manages meal pass plans, public reservation, activation, and punch redemption", async () => {
    const db = await freshDb();
    const { businessId, owner } = await setupBusiness(db);

    const plan = await saveMealPassPlan(db, owner, {
      name: "5-Meal Protein Pass",
      mealsCount: 5,
      pricePaise: 99900,
      savingsText: "Save ₹150",
      isActive: true,
      sortOrder: 0,
    });

    const reserved = await requestPublicMealPass(db, businessId, "127.0.0.1", {
      planId: plan.id,
      customerName: "Rohan",
      customerPhone: "9876543210",
    });
    expect(reserved.pass.status).toBe("pending_payment");
    expect(reserved.pass.remainingMeals).toBe(5);

    const activated = await activateMealPass(db, owner, reserved.pass.id);
    expect(activated.status).toBe("active");

    const afterPunch = await redeemMealPassPunch(db, owner, reserved.pass.id);
    expect(afterPunch.remainingMeals).toBe(4);
  });

  it("places a website order with referral bonus and looks up customer portal", async () => {
    const db = await freshDb();
    const { businessId, owner } = await setupBusiness(db);
    const { variant } = await menuFixture(db, owner);

    const referrerId = await upsertCustomerByPhone(db, businessId, {
      phone: "9111111111",
      name: "Referrer",
      marketingConsent: true,
      consentSource: "pos",
    });
    const portalBefore = await lookupCustomerPortalByPhone(db, businessId, "9111111111");
    expect(portalBefore?.referralCode).toBeTruthy();
    expect(referrerId).toBeTruthy();

    const order = await placeWebsiteOrder(db, {
      businessId,
      ip: "127.0.0.1",
      order: {
        idempotencyKey: "web-order-test-12345",
        items: [{ variantId: variant.id, quantity: 1, modifierOptionIds: [] }],
        customerName: "New Friend",
        customerPhone: "9222222222",
        customerEmail: "friend@example.test",
        customerBirthday: "1998-05-14",
        marketingConsent: true,
        referralCode: portalBefore!.referralCode!,
      },
    });
    expect(order.orderNumber).toBeTruthy();

    const referrerAfter = await lookupCustomerPortalByPhone(db, businessId, "9111111111");
    const refereeAfter = await lookupCustomerPortalByPhone(db, businessId, "9222222222");
    expect(referrerAfter!.pointsBalance).toBe(50);
    expect(referrerAfter!.referralCount).toBe(1);
    expect(referrerAfter!.referralPointsEarned).toBe(50);
    expect(refereeAfter!.pointsBalance).toBe(50);
    expect(refereeAfter!.punchProgress).toBe(1);
  });

  it("lets new customers join rewards for a real referral code and validates codes", async () => {
    const db = await freshDb();
    const { businessId } = await setupBusiness(db);

    const joined = await joinPublicRewards(db, businessId, "127.0.0.1", {
      name: "Priya",
      phone: "9333333333",
    });
    expect(joined?.referralCode).toBeTruthy();

    const valid = await validatePublicReferralCode(db, businessId, joined!.referralCode!, "9444444444");
    expect(valid.valid).toBe(true);

    const selfRef = await validatePublicReferralCode(db, businessId, joined!.referralCode!, "9333333333");
    expect(selfRef.valid).toBe(false);

    const invalidCode = await validatePublicReferralCode(db, businessId, "BADCODE");
    expect(invalidCode.valid).toBe(false);
  });

  it("blocks public website orders when website is toggled unlive", async () => {
    const db = await freshDb();
    const { businessId, owner } = await setupBusiness(db);
    const { variant } = await menuFixture(db, owner);

    const cfg = defaultWebsiteConfig("Green Fork Test");
    cfg.offlineMode.isLive = false;
    cfg.offlineMode.template = "coming_soon";
    await saveWebsiteConfig(db, owner, cfg);

    await expect(
      placeWebsiteOrder(db, {
        businessId,
        ip: "127.0.0.1",
        order: {
          idempotencyKey: "web-order-unlive-123",
          items: [{ variantId: variant.id, quantity: 1, modifierOptionIds: [] }],
          customerName: "Blocked",
          marketingConsent: false,
        },
      }),
    ).rejects.toThrow(/paused/i);
  });

  it("blocks zero-price website orders, ignores ₹0 orders on punch card, and updates settings cleanly", async () => {
    const db = await freshDb();
    const { businessId, owner } = await setupBusiness(db);
    const { variant, pos } = await menuFixture(db, owner);

    // 1. Set variant price to 0 and verify public website order is rejected
    await db.update(s.productVariants).set({ basePricePaise: 0 }).where(eq(s.productVariants.id, variant.id));
    await expect(
      placeWebsiteOrder(db, {
        businessId,
        ip: "127.0.0.1",
        order: {
          idempotencyKey: "web-order-zero-price-123",
          items: [{ variantId: variant.id, quantity: 1, modifierOptionIds: [] }],
          customerName: "Zero Tester",
          customerPhone: "9555555555",
          marketingConsent: false,
        },
      }),
    ).rejects.toThrow(/price/i);

    // 2. Even if a ₹0.00 order exists in DB, punch card must not count it
    await createOrder(
      db,
      owner,
      {
        idempotencyKey: "pos-zero-order-123",
        channelId: pos.id,
        items: [{ variantId: variant.id, quantity: 1, modifierOptionIds: [] }],
        customer: { name: "Zero Tester", phone: "9555555555", marketingConsent: false },
      },
      { source: "pos" },
    );
    const portal = await lookupCustomerPortalByPhone(db, businessId, "9555555555");
    expect(portal).not.toBeNull();
    expect(portal!.totalOrders).toBe(0);
    expect(portal!.punchProgress).toBe(0);

    // 3. updateSettings succeeds cleanly
    const updated = await updateSettings(db, owner, { displayName: "Updated Cafe Name" });
    expect(updated.displayName).toBe("Updated Cafe Name");
  });
});
