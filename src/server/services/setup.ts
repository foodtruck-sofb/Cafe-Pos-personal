import { and, count, eq } from "drizzle-orm";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { hashPassword } from "../crypto";
import { ROLE_TEMPLATES } from "../auth/permissions";
import { CHECKLIST_TEMPLATES, EXPENSE_CATEGORIES, MENU, SEED_INGREDIENTS } from "../seed/menu-data";
import { conflict } from "../errors";

export type BootstrapInput = {
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
  timezone?: string;
  currency?: string;
  importMenu?: boolean;
  gstPreset?: boolean;
};

let knownHasUsers = false;

export async function hasAnyUser(db: DbOrTx): Promise<boolean> {
  if (!process.env.VITEST && knownHasUsers) return true;
  const [row] = await db.select({ n: count() }).from(s.users);
  const exists = Number(row.n) > 0;
  if (exists && !process.env.VITEST) knownHasUsers = true;
  return exists;
}

export const DEFAULT_CHANNELS: (typeof s.salesChannels.$inferInsert & { businessId?: string })[] = [
  { businessId: "", code: "pos", name: "In-house POS", kind: "direct", sortOrder: 1, commissionVerified: true },
  { businessId: "", code: "kiosk", name: "Self-service kiosk", kind: "direct", sortOrder: 2, commissionVerified: true },
  { businessId: "", code: "qr", name: "QR ordering", kind: "direct", sortOrder: 3, commissionVerified: true },
  {
    businessId: "",
    code: "swiggy",
    name: "Swiggy",
    kind: "marketplace",
    provider: "swiggy",
    isActive: false,
    sortOrder: 4,
    commissionNotes: "Enter the commission, fee basis and GST-on-commission from your signed Swiggy agreement.",
  },
  {
    businessId: "",
    code: "zomato",
    name: "Zomato",
    kind: "marketplace",
    provider: "zomato",
    isActive: false,
    sortOrder: 5,
    commissionNotes: "Enter the commission, fee basis and GST-on-commission from your signed Zomato agreement.",
  },
  { businessId: "", code: "catering", name: "Catering & events", kind: "catering", sortOrder: 6, commissionVerified: true },
];

/**
 * Creates a business with safe defaults. Used by the first-run setup screen, the seed script and tests.
 * Never creates default credentials: the owner supplies them.
 */
export async function bootstrapBusiness(db: Db, input: BootstrapInput) {
  return db.transaction(async (tx) => {
    if (await hasAnyUser(tx)) throw conflict("Setup has already been completed.");

    const [business] = await tx.insert(s.businesses).values({ name: input.businessName }).returning();
    const businessId = business.id;

    const [truck] = await tx.insert(s.trucks).values({ businessId, name: "Truck 1" }).returning();
    const [location] = await tx.insert(s.locations).values({ businessId, name: "Home spot" }).returning();
    await tx.insert(s.inventoryLocations).values({ businessId, name: "Truck 1 storage", kind: "truck", truckId: truck.id, isDefault: true });

    let defaultTaxCategoryId: string | null = null;
    if (input.gstPreset) {
      const [cgst, sgst] = await tx
        .insert(s.taxRates)
        .values([
          { businessId, name: "CGST 2.5%", rateBps: 250, notes: "Preset — verify with your accountant before use." },
          { businessId, name: "SGST 2.5%", rateBps: 250, notes: "Preset — verify with your accountant before use." },
        ])
        .returning();
      const [cat] = await tx
        .insert(s.taxCategories)
        .values({ businessId, name: "Restaurant service (GST 5%)", description: "Preset. Confirm applicability for your registration." })
        .returning();
      await tx.insert(s.taxCategoryRates).values([
        { taxCategoryId: cat.id, taxRateId: cgst.id },
        { taxCategoryId: cat.id, taxRateId: sgst.id },
      ]);
      defaultTaxCategoryId = cat.id;
    }

    await tx.insert(s.businessSettings).values({
      businessId,
      displayName: input.businessName,
      timezone: input.timezone ?? "Asia/Kolkata",
      currency: input.currency ?? "INR",
      defaultTruckId: truck.id,
      defaultLocationId: location.id,
      defaultTaxCategoryId,
      setupCompletedAt: new Date(),
    });

    await tx.insert(s.salesChannels).values(DEFAULT_CHANNELS.map((c) => ({ ...c, businessId })));

    const roleRows = await tx
      .insert(s.roles)
      .values(ROLE_TEMPLATES.map((r) => ({ businessId, name: r.name, description: r.description, isSystem: true })))
      .returning();
    const perms = roleRows.flatMap((role) => {
      const template = ROLE_TEMPLATES.find((t) => t.name === role.name)!;
      return template.permissions.map((permission) => ({ roleId: role.id, permission }));
    });
    await tx.insert(s.rolePermissions).values(perms);

    const [owner] = await tx
      .insert(s.users)
      .values({
        businessId,
        email: input.ownerEmail.trim().toLowerCase(),
        name: input.ownerName.trim(),
        passwordHash: await hashPassword(input.ownerPassword),
        isOwner: true,
        status: "active",
      })
      .returning();
    const ownerRole = roleRows.find((r) => r.name === "Owner")!;
    await tx.insert(s.userRoles).values({ userId: owner.id, roleId: ownerRole.id });

    await tx.insert(s.expenseCategories).values(EXPENSE_CATEGORIES.map((c, i) => ({ businessId, ...c, sortOrder: i })));

    for (const t of CHECKLIST_TEMPLATES) {
      const [tpl] = await tx
        .insert(s.checklistTemplates)
        .values({ businessId, name: t.name, category: t.category, frequency: t.frequency })
        .returning();
      await tx.insert(s.checklistTemplateItems).values(
        t.items.map((it, i) => ({
          templateId: tpl.id,
          label: it.label,
          kind: it.kind ?? "check",
          minValue: it.min ?? null,
          maxValue: it.max ?? null,
          unit: it.unit ?? null,
          sortOrder: i,
        })),
      );
    }

    if (input.importMenu) await importSeedMenu(tx, businessId);

    await tx.insert(s.auditLogs).values({
      businessId,
      actorType: "user",
      actorId: owner.id,
      actorName: owner.name,
      action: "setup.completed",
      entityType: "business",
      entityId: businessId,
      summary: `Business "${input.businessName}" created${input.importMenu ? " with seeded menu" : ""}`,
    });

    return { businessId, ownerId: owner.id, truckId: truck.id, locationId: location.id };
  });
}

/** Imports the real menu (no prices) and core ingredients (no costs). Idempotent per category name. */
export async function importSeedMenu(tx: DbOrTx, businessId: string) {
  let sort = 0;
  for (const cat of MENU) {
    const existing = await tx
      .select()
      .from(s.categories)
      .where(and(eq(s.categories.businessId, businessId), eq(s.categories.name, cat.name)))
      .limit(1);
    if (existing.length) continue;
    const [category] = await tx
      .insert(s.categories)
      .values({
        businessId,
        name: cat.name,
        menuGroup: cat.group,
        description: cat.description ?? null,
        isFeatured: cat.isFeatured ?? false,
        kdsStation: cat.station,
        sortOrder: sort++,
      })
      .returning();
    let i = 0;
    for (const item of cat.items) {
      const [product] = await tx
        .insert(s.products)
        .values({
          businessId,
          categoryId: category.id,
          name: item.name,
          shortDescription: item.shortDescription ?? null,
          description: item.description ?? null,
          kind: item.kind ?? "standard",
          servingText: item.serving || null,
          ingredientsText: item.ingredients || null,
          proteinGrams: item.protein,
          calories: item.kcal,
          nutritionVerified: false,
          allergens: item.allergens,
          dietaryLabels: item.dietary,
          isSignature: item.isSignature ?? false,
          isBestseller: item.isBestseller ?? false,
          sortOrder: i++,
          isAvailable: false,
          unavailableReason: "Price not set",
        })
        .returning();
      await tx.insert(s.productVariants).values({
        productId: product.id,
        name: "Regular",
        basePricePaise: 0,
        isDefault: true,
      });
    }
  }
  for (const ing of SEED_INGREDIENTS) {
    const [row] = await tx
      .insert(s.ingredients)
      .values({ businessId, name: ing.name, baseUnit: ing.baseUnit, kind: ing.kind, category: ing.category })
      .onConflictDoNothing()
      .returning();
    if (row && ing.units?.length) {
      await tx.insert(s.ingredientUnits).values(ing.units.map((u) => ({ ingredientId: row.id, name: u.name, factor: u.factor })));
    }
  }
}
