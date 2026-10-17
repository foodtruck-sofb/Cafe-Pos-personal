import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import type { Db } from "@/server/db/create";
import { createSession, revokeAllSessions, validateSessionToken } from "@/server/auth/sessions";
import { hashPassword, verifyPassword, encryptSecret, decryptSecret } from "@/server/crypto";
import { generateTotpSecret, totp, verifyTotp } from "@/server/auth/totp";
import { enforceRateLimit } from "@/server/rate-limit";
import { bootstrapBusiness } from "@/server/services/setup";

let db: Db;
let ctx: Awaited<ReturnType<typeof setupBusiness>>;

beforeAll(async () => {
  db = await freshDb();
  ctx = await setupBusiness(db, { importMenu: true });
});

describe("first-run setup", () => {
  it("creates business, roles, channels and the real menu without prices", async () => {
    const products = await db.select().from(s.products);
    expect(products.length).toBe(42);
    expect(products.every((p) => !p.isAvailable)).toBe(true);
    const variants = await db.select().from(s.productVariants);
    expect(variants.every((v) => v.basePricePaise === 0)).toBe(true);
    const channels = await db.select().from(s.salesChannels);
    expect(channels.map((c) => c.code).sort()).toEqual(["catering", "kiosk", "pos", "qr", "swiggy", "zomato"]);
    expect(channels.find((c) => c.code === "swiggy")!.isActive).toBe(false);
    const roles = await db.select().from(s.roles);
    expect(roles.length).toBeGreaterThanOrEqual(8);
  });

  it("refuses to run twice", async () => {
    await expect(
      bootstrapBusiness(db, { businessName: "X", ownerName: "X", ownerEmail: "x@x.test", ownerPassword: "password123456" }),
    ).rejects.toThrow(/already/);
  });
});

describe("passwords and secrets", () => {
  it("hashes and verifies passwords", async () => {
    const h = await hashPassword("s3cret-pass!");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("s3cret-pass!", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await verifyPassword("x", null)).toBe(false);
  });

  it("encrypts secrets with authenticated encryption", () => {
    const sealed = encryptSecret("api-key-123");
    expect(sealed).not.toContain("api-key-123");
    expect(decryptSecret(sealed)).toBe("api-key-123");
    const tampered = sealed.slice(0, -4) + "AAAA";
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("verifies TOTP codes within the window", () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    expect(verifyTotp(secret, totp(secret, now), now)).toBe(true);
    expect(verifyTotp(secret, totp(secret, now - 30_000), now)).toBe(true);
    expect(verifyTotp(secret, totp(secret, now - 120_000), now)).toBe(false);
    expect(verifyTotp(secret, "abc", now)).toBe(false);
  });
});

describe("sessions", () => {
  it("validates, revokes and blocks suspended users", async () => {
    const { token } = await createSession(db, ctx.ownerId, { mfaPending: false });
    const session = await validateSessionToken(db, token);
    expect(session?.user.id).toBe(ctx.ownerId);
    expect(session?.permissions.has("users.manage")).toBe(true);
    expect(await validateSessionToken(db, "not-a-token")).toBeNull();

    await db.update(s.users).set({ status: "suspended" }).where(eq(s.users.id, ctx.ownerId));
    expect(await validateSessionToken(db, token)).toBeNull();
    await db.update(s.users).set({ status: "active" }).where(eq(s.users.id, ctx.ownerId));

    await revokeAllSessions(db, ctx.ownerId);
    expect(await validateSessionToken(db, token)).toBeNull();
  });
});

describe("rate limiting", () => {
  it("blocks after the limit within a window", async () => {
    for (let i = 0; i < 3; i++) await enforceRateLimit(db, "test:key", 3, 60);
    await expect(enforceRateLimit(db, "test:key", 3, 60)).rejects.toThrow(/Too many/);
  });
});
