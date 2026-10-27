import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { issueResetLink, saveRole, saveUser } from "@/server/services/users";
import { createSession, loadPermissions, validateSessionToken } from "@/server/auth/sessions";
import { beginMfaSetup, changePassword, confirmMfa } from "@/server/services/account";
import { completeMfa, login } from "@/server/services/auth";
import { totp } from "@/server/auth/totp";

let db: Db;
let owner: UserActor;
let manager: UserActor;
let roles: Record<string, string>;

beforeAll(async () => {
  db = await freshDb();
  const ctx = await setupBusiness(db);
  owner = ctx.owner;
  roles = Object.fromEntries((await db.select().from(s.roles)).map((r) => [r.name, r.id]));
  // Manager role plus users.manage — still can't hand out permissions it lacks.
  await db.insert(s.rolePermissions).values({ roleId: roles["Manager"], permission: "users.manage" });
  const m = await saveUser(db, owner, { name: "Mona Manager", email: "mona@example.test", roleIds: [roles["Manager"]], password: "manager-pass-1234" });
  manager = { ...owner, userId: m.id!, isOwner: false, name: "Mona", email: "mona@example.test", permissions: await loadPermissions(db, m.id!, false) };
});

describe("privilege escalation guards", () => {
  it("non-owners cannot grant roles or permissions beyond their own", async () => {
    await expect(saveUser(db, manager, { name: "Sneaky", email: "sneaky@example.test", roleIds: [roles["Administrator"]], password: "sneaky-pass-1234" })).rejects.toThrow(/only assign roles/);
    const ok = await saveUser(db, manager, { name: "Cal Cashier", email: "cal@example.test", roleIds: [roles["Cashier"]], password: "cashier-pass-1234" });
    expect(ok.id).toBeTruthy();
    await expect(saveRole(db, manager, { name: "Super", permissions: ["backup.manage"] })).rejects.toThrow(/only include permissions/);
    await expect(saveUser(db, manager, { id: owner.userId, name: "Owner", email: "owner@example.test", roleIds: [roles["Cashier"]], password: "hijacked-pass-1234" })).rejects.toThrow(/Only the owner/);
    await expect(saveUser(db, manager, { id: manager.userId, name: "Mona", email: "mona@example.test", roleIds: [roles["Cashier"], roles["Manager"]] })).rejects.toThrow(/own roles/);
    await expect(saveUser(db, owner, { name: "Weak", email: "weak@example.test", roleIds: [roles["Cashier"]], password: "short" })).rejects.toThrow(/at least 10/);
  });

  it("GF-03: non-owners can only issue reset links for users with no extra permissions", async () => {
    const admin = await saveUser(db, owner, { name: "Ada Admin", email: "ada@example.test", roleIds: [roles["Administrator"]], password: "admin-pass-12345" });
    const [cal] = await db.select().from(s.users).where(eq(s.users.email, "cal@example.test"));
    await expect(issueResetLink(db, manager, admin.id!)).rejects.toThrow(/permissions you don't/);
    await expect(issueResetLink(db, manager, owner.userId)).rejects.toThrow(/Only the owner/);
    expect((await issueResetLink(db, manager, cal.id)).link).toContain("token");
    expect((await issueResetLink(db, owner, admin.id!)).link).toBeTruthy();
  });

  it("suspending a user ends their sessions", async () => {
    const [cal] = await db.select().from(s.users).where(eq(s.users.email, "cal@example.test"));
    const { token } = await createSession(db, cal.id, { mfaPending: false });
    expect(await validateSessionToken(db, token)).not.toBeNull();
    await saveUser(db, owner, { id: cal.id, name: cal.name, email: cal.email, roleIds: [roles["Cashier"]], status: "suspended" });
    const [rows] = await db.select().from(s.sessions).where(eq(s.sessions.userId, cal.id));
    expect(rows.revokedAt).not.toBeNull();
  });
});

describe("account security", () => {
  it("changes password (signing out other sessions) and enrols MFA", async () => {
    const a = await createSession(db, manager.userId, { mfaPending: false });
    const b = await createSession(db, manager.userId, { mfaPending: false });
    const me = { ...manager, sessionId: a.sessionId };
    await expect(changePassword(db, me, { current: "wrong", next: "new-manager-pass-99" })).rejects.toThrow(/incorrect/);
    await changePassword(db, me, { current: "manager-pass-1234", next: "new-manager-pass-99" });
    expect(await validateSessionToken(db, a.token)).not.toBeNull();
    expect(await validateSessionToken(db, b.token)).toBeNull();

    const { secret } = await beginMfaSetup(db, me);
    await expect(confirmMfa(db, me, "000000")).rejects.toThrow(/didn't match/);
    await confirmMfa(db, me, totp(secret));
    const res = await login(db, { email: "mona@example.test", password: "new-manager-pass-99", ip: "9.9.9.9", userAgent: null });
    expect(res.mfaPending).toBe(true);
  });

  it("GF-04: MFA guesses are limited per user, not reset by a fresh password login", async () => {
    for (let i = 0; i < 10; i++) {
      // Each guess on a brand-new session, as an attacker who knows the password would do.
      const { sessionId } = await createSession(db, manager.userId, { mfaPending: true });
      await expect(completeMfa(db, { sessionId, userId: manager.userId, code: "000000", ip: null })).rejects.toThrow(/not valid/);
    }
    const { sessionId } = await createSession(db, manager.userId, { mfaPending: true });
    await expect(completeMfa(db, { sessionId, userId: manager.userId, code: "000000", ip: null })).rejects.toThrow(/Too many incorrect codes/);
  });
});
