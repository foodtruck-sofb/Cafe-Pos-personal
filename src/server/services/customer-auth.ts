import "server-only";
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import type { SpecialOccasion } from "../db/schema/people";
import { hashPassword, safeEqual, verifyPassword } from "../crypto";
import { invalid } from "../errors";
import { enforceRateLimit } from "../rate-limit";
import { normalizePhone, upsertCustomerByPhone } from "./customers";
import { getCustomerPortalById } from "./website";

export const CUSTOMER_SESSION_COOKIE = "af_customer_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

let ensurePromise: Promise<void> | null = null;

/**
 * Ensures customer_accounts exists even on live deployments where `db:migrate`
 * was not executed manually, keeping RLS enabled.
 */
export async function ensureCustomerAccountsTable(db: Db): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      try {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "customer_accounts" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "business_id" uuid NOT NULL REFERENCES "public"."businesses"("id"),
            "customer_id" uuid NOT NULL REFERENCES "public"."customers"("id") ON DELETE CASCADE,
            "phone" text NOT NULL,
            "email" text,
            "password_hash" text NOT NULL,
            "anniversary" date,
            "special_occasions" jsonb DEFAULT '[]'::jsonb NOT NULL,
            "last_login_at" timestamp with time zone,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `);
        await db.execute(sql`ALTER TABLE "customer_accounts" ADD COLUMN IF NOT EXISTS "anniversary" date`);
        await db.execute(sql`ALTER TABLE "customer_accounts" ADD COLUMN IF NOT EXISTS "special_occasions" jsonb DEFAULT '[]'::jsonb NOT NULL`);
        await db.execute(sql`
          CREATE UNIQUE INDEX IF NOT EXISTS "customer_accounts_biz_phone_uq"
          ON "customer_accounts" ("business_id", "phone")
        `);
        await db.execute(sql`
          CREATE UNIQUE INDEX IF NOT EXISTS "customer_accounts_customer_uq"
          ON "customer_accounts" ("customer_id")
        `);
        await db.execute(sql`ALTER TABLE "customer_accounts" ENABLE ROW LEVEL SECURITY`);
      } catch (err) {
        ensurePromise = null;
        throw err;
      }
    })();
  }
  return ensurePromise;
}

function getSigningSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.DATABASE_URL ||
    "af-customer-dev-signing-secret"
  );
}

type CustomerTokenPayload = {
  cid: string;
  bid: string;
  exp: number;
};

export function signCustomerSessionToken(customerId: string, businessId: string): string {
  const payload: CustomerTokenPayload = {
    cid: customerId,
    bid: businessId,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyCustomerSessionToken(token: string | undefined | null): CustomerTokenPayload | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<CustomerTokenPayload>;
    if (!parsed.cid || !parsed.bid || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Date.now()) return null;
    return { cid: parsed.cid, bid: parsed.bid, exp: parsed.exp };
  } catch {
    return null;
  }
}

export async function setCustomerSessionCookie(customerId: string, businessId: string) {
  const store = await cookies();
  const token = signCustomerSessionToken(customerId, businessId);
  store.set(CUSTOMER_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearCustomerSessionCookie() {
  const store = await cookies();
  store.delete(CUSTOMER_SESSION_COOKIE);
}

export async function readAuthenticatedCustomerCookie(businessId: string): Promise<{ customerId: string; businessId: string } | null> {
  const store = await cookies();
  const raw = store.get(CUSTOMER_SESSION_COOKIE)?.value;
  const payload = verifyCustomerSessionToken(raw);
  if (!payload || payload.bid !== businessId) return null;
  return { customerId: payload.cid, businessId: payload.bid };
}

function sanitizeDate(raw?: string | null): string | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw invalid("Please enter a valid date (YYYY-MM-DD).");
  return v;
}

function sanitizeSpecialOccasions(raw?: SpecialOccasion[] | null): SpecialOccasion[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: SpecialOccasion[] = [];
  for (const item of raw.slice(0, 12)) {
    const occasion = (item?.occasion ?? "").trim().slice(0, 80);
    const date = sanitizeDate(item?.date);
    if (!occasion || !date) continue;
    cleaned.push({
      id: (item.id || crypto.randomUUID()).slice(0, 64),
      occasion,
      date,
      ...(item.forWhom?.trim() ? { forWhom: item.forWhom.trim().slice(0, 80) } : {}),
      ...(item.note?.trim() ? { note: item.note.trim().slice(0, 200) } : {}),
    });
  }
  return cleaned;
}

function formatCelebrationSummary(birthday: string | null, anniversary: string | null, occasions: SpecialOccasion[]): string | null {
  const parts: string[] = [];
  if (birthday) parts.push(`Birthday: ${birthday}`);
  if (anniversary) parts.push(`Anniversary: ${anniversary}`);
  for (const o of occasions) {
    const label = o.forWhom ? `${o.occasion} (${o.forWhom})` : o.occasion;
    parts.push(`${label}: ${o.date}${o.note ? ` — ${o.note}` : ""}`);
  }
  return parts.length ? parts.join(" | ") : null;
}

export async function registerCustomerAccount(
  db: Db,
  businessId: string,
  ip: string,
  input: {
    name: string;
    phone: string;
    password: string;
    email?: string;
    birthday?: string;
    anniversary?: string;
    specialOccasions?: SpecialOccasion[];
    marketingConsent?: boolean;
  },
) {
  await enforceRateLimit(db, `cust:reg:${ip}`, 10, 60_000);
  await ensureCustomerAccountsTable(db);

  const name = input.name.trim();
  const phone = normalizePhone(input.phone);
  const email = input.email?.trim().toLowerCase() || null;
  const password = input.password;
  const birthday = sanitizeDate(input.birthday);
  const anniversary = sanitizeDate(input.anniversary);
  const specialOccasions = sanitizeSpecialOccasions(input.specialOccasions);

  if (name.length < 2) throw invalid("Please enter your full name.");
  if (phone.length < 7) throw invalid("Please enter a valid mobile number.");
  if (password.length < 6) throw invalid("Password must be at least 6 characters.");

  const [existing] = await db
    .select({ id: s.customerAccounts.id })
    .from(s.customerAccounts)
    .where(and(eq(s.customerAccounts.businessId, businessId), eq(s.customerAccounts.phone, phone)))
    .limit(1);

  if (existing) {
    throw invalid("An account already exists for this mobile number. Please sign in.");
  }

  const customerId = await upsertCustomerByPhone(db, businessId, {
    phone,
    name,
    email: email ?? undefined,
    birthday: birthday ?? undefined,
    marketingConsent: Boolean(input.marketingConsent),
    consentSource: "website_register",
  });

  if (!customerId) throw invalid("Could not create customer profile.");

  const summary = formatCelebrationSummary(birthday, anniversary, specialOccasions);
  if (summary) {
    await db.update(s.customers).set({ notes: summary }).where(eq(s.customers.id, customerId));
  }

  const passwordHash = await hashPassword(password);
  await db.insert(s.customerAccounts).values({
    businessId,
    customerId,
    phone,
    email,
    passwordHash,
    anniversary,
    specialOccasions,
    lastLoginAt: new Date(),
  });

  const portal = await getCustomerPortalById(db, businessId, customerId);
  return { customerId, name, phone, portal };
}

export async function updateCustomerCelebrations(
  db: Db,
  businessId: string,
  customerId: string,
  input: {
    birthday?: string | null;
    anniversary?: string | null;
    specialOccasions?: SpecialOccasion[];
    marketingConsent?: boolean;
  },
) {
  await ensureCustomerAccountsTable(db);
  const birthday = sanitizeDate(input.birthday);
  const anniversary = sanitizeDate(input.anniversary);
  const specialOccasions = sanitizeSpecialOccasions(input.specialOccasions);

  const custPatch: Partial<typeof s.customers.$inferInsert> = {
    birthday,
  };
  if (typeof input.marketingConsent === "boolean") {
    custPatch.marketingConsent = input.marketingConsent;
    if (input.marketingConsent) {
      custPatch.consentAt = new Date();
      custPatch.consentSource = "website_account";
      custPatch.unsubscribedAt = null;
    } else {
      custPatch.unsubscribedAt = new Date();
    }
  }
  const summary = formatCelebrationSummary(birthday, anniversary, specialOccasions);
  if (summary !== null) {
    custPatch.notes = summary;
  }

  await db
    .update(s.customers)
    .set(custPatch)
    .where(and(eq(s.customers.businessId, businessId), eq(s.customers.id, customerId)));

  await db
    .update(s.customerAccounts)
    .set({
      anniversary,
      specialOccasions,
      updatedAt: new Date(),
    })
    .where(and(eq(s.customerAccounts.businessId, businessId), eq(s.customerAccounts.customerId, customerId)));

  return getCustomerPortalById(db, businessId, customerId);
}

export async function updateCustomerProfile(
  db: Db,
  businessId: string,
  customerId: string,
  input: { name: string; email?: string | null },
) {
  await ensureCustomerAccountsTable(db);
  const name = input.name.trim();
  const email = input.email?.trim().toLowerCase() || null;

  if (name.length < 2) throw invalid("Please enter your full name (at least 2 characters).");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw invalid("Please enter a valid email address.");
  }

  await db
    .update(s.customers)
    .set({ name, email })
    .where(and(eq(s.customers.businessId, businessId), eq(s.customers.id, customerId)));

  await db
    .update(s.customerAccounts)
    .set({ email, updatedAt: new Date() })
    .where(and(eq(s.customerAccounts.businessId, businessId), eq(s.customerAccounts.customerId, customerId)));

  return getCustomerPortalById(db, businessId, customerId);
}

export async function changeCustomerPassword(
  db: Db,
  businessId: string,
  customerId: string,
  input: { currentPassword: string; newPassword: string },
) {
  await ensureCustomerAccountsTable(db);
  if (!input.currentPassword) throw invalid("Please enter your current password.");
  if (input.newPassword.length < 6) throw invalid("New password must be at least 6 characters.");

  const [account] = await db
    .select({ id: s.customerAccounts.id, passwordHash: s.customerAccounts.passwordHash })
    .from(s.customerAccounts)
    .where(and(eq(s.customerAccounts.businessId, businessId), eq(s.customerAccounts.customerId, customerId)))
    .limit(1);

  if (!account) throw invalid("Customer account not found.");

  const valid = await verifyPassword(input.currentPassword, account.passwordHash);
  if (!valid) throw invalid("Current password is incorrect.");

  const nextHash = await hashPassword(input.newPassword);
  await db
    .update(s.customerAccounts)
    .set({ passwordHash: nextHash, updatedAt: new Date() })
    .where(eq(s.customerAccounts.id, account.id));
}

export async function loginCustomerAccount(
  db: Db,
  businessId: string,
  ip: string,
  input: { phone: string; password: string },
) {
  await enforceRateLimit(db, `cust:login:${ip}`, 15, 60_000);
  await ensureCustomerAccountsTable(db);

  const phone = normalizePhone(input.phone);
  if (phone.length < 7 || !input.password) {
    throw invalid("Invalid mobile number or password.");
  }

  const [account] = await db
    .select({
      id: s.customerAccounts.id,
      customerId: s.customerAccounts.customerId,
      passwordHash: s.customerAccounts.passwordHash,
      phone: s.customerAccounts.phone,
      customerName: s.customers.name,
      anonymizedAt: s.customers.anonymizedAt,
    })
    .from(s.customerAccounts)
    .innerJoin(s.customers, eq(s.customers.id, s.customerAccounts.customerId))
    .where(and(eq(s.customerAccounts.businessId, businessId), eq(s.customerAccounts.phone, phone)))
    .limit(1);

  if (!account || account.anonymizedAt) {
    throw invalid("Invalid mobile number or password.");
  }

  const valid = await verifyPassword(input.password, account.passwordHash);
  if (!valid) {
    throw invalid("Invalid mobile number or password.");
  }

  await db
    .update(s.customerAccounts)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(s.customerAccounts.id, account.id));

  const portal = await getCustomerPortalById(db, businessId, account.customerId);
  return {
    customerId: account.customerId,
    name: account.customerName ?? portal?.fullName ?? "Customer",
    phone: account.phone,
    portal,
  };
}

export async function getAuthenticatedCustomerActiveOrders(db: Db, businessId: string, customerId: string) {
  const [cust] = await db
    .select({ id: s.customers.id })
    .from(s.customers)
    .where(and(eq(s.customers.businessId, businessId), eq(s.customers.id, customerId), isNull(s.customers.anonymizedAt)))
    .limit(1);
  if (!cust) return [];

  const rows = await db
    .select({
      id: s.orders.id,
      orderNumber: s.orders.orderNumber,
      publicToken: s.orders.publicToken,
      status: s.orders.status,
      paymentStatus: s.orders.paymentStatus,
      fulfillment: s.orders.fulfillment,
      totalPaise: s.orders.totalPaise,
      placedAt: s.orders.placedAt,
    })
    .from(s.orders)
    .where(
      and(
        eq(s.orders.businessId, businessId),
        eq(s.orders.customerId, customerId),
        sql`${s.orders.status} NOT IN ('completed', 'cancelled')`,
      ),
    )
    .orderBy(desc(s.orders.placedAt))
    .limit(5);

  return rows.map((r) => ({
    ...r,
    placedAt: r.placedAt.toISOString(),
  }));
}
