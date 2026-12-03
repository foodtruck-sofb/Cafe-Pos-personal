import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor } from "../actor";
import { forbidden } from "../errors";
import { loadPermissions, revokeAllSessions } from "../auth/sessions";
import { issueAuthToken, validatePassword } from "./auth";
import { audit } from "../audit";
import { hashPassword } from "../crypto";
import { conflict, invalid, notFound } from "../errors";
import { ALL_PERMISSIONS, type Permission } from "../auth/permissions";

export const SaveUserInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(30).nullish(),
  status: z.enum(["active", "invited", "suspended"]).default("active"),
  roleIds: z.array(z.uuid()).min(1),
  password: z.string().max(200).optional(),
});

export async function listUsers(db: Db, businessId: string) {
  const userRows = await db
    .select({
      id: s.users.id,
      name: s.users.name,
      email: s.users.email,
      phone: s.users.phone,
      status: s.users.status,
      isOwner: s.users.isOwner,
      mfaEnabled: sql<boolean>`${s.users.mfaEnabledAt} is not null`,
      lastLoginAt: s.users.lastLoginAt,
      createdAt: s.users.createdAt,
    })
    .from(s.users)
    .where(eq(s.users.businessId, businessId))
    .orderBy(s.users.name);

  const roleMappings = await db
    .select({
      userId: s.userRoles.userId,
      roleId: s.roles.id,
      roleName: s.roles.name,
    })
    .from(s.userRoles)
    .innerJoin(s.roles, eq(s.roles.id, s.userRoles.roleId))
    .where(eq(s.roles.businessId, businessId));

  return userRows.map((u) => ({
    ...u,
    roles: roleMappings.filter((r) => r.userId === u.id).map((r) => ({ id: r.roleId, name: r.roleName })),
  }));
}

/**
 * Escalation guard: a non-owner may only grant roles whose permissions they already hold,
 * may not change their own roles, and may never edit the owner account.
 */
async function assertCanGrantRoles(tx: Parameters<Parameters<Db["transaction"]>[0]>[0], actor: Actor, roleIds: string[]) {
  const roles = await tx.select({ id: s.roles.id }).from(s.roles).where(and(eq(s.roles.businessId, actor.businessId), inArray(s.roles.id, roleIds)));
  if (roles.length !== new Set(roleIds).size) throw invalid("Unknown role.");
  if (actor.kind !== "user" || actor.isOwner) return;
  const perms = await tx.selectDistinct({ p: s.rolePermissions.permission }).from(s.rolePermissions).where(inArray(s.rolePermissions.roleId, roleIds));
  const missing = perms.map((x) => x.p).filter((p) => !actor.permissions.has(p as Permission));
  if (missing.length) throw forbidden(`You can only assign roles whose permissions you already have (missing: ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? "…" : ""}).`);
}

/**
 * Single-use 24 h password reset link (for installs without email). A reset link is a takeover of
 * that account, so a non-owner may only issue one for a user whose permissions they already hold.
 */
export async function issueResetLink(db: Db, actor: Actor, userId: string) {
  assertCan(actor, "users.manage");
  return db.transaction(async (tx) => {
    const [u] = await tx.select().from(s.users).where(and(eq(s.users.id, userId), eq(s.users.businessId, actor.businessId)));
    if (!u) throw notFound("User");
    if (actor.kind === "user" && !actor.isOwner) {
      if (u.isOwner) throw forbidden("Only the owner can reset the owner account.");
      const target = await loadPermissions(tx, u.id, false);
      if ([...target].some((p) => !actor.permissions.has(p))) {
        throw forbidden("This user has permissions you don't. Ask the owner to issue their reset link.");
      }
    }
    const { link } = await issueAuthToken(tx, u.id, "password_reset", 24 * 60);
    await audit(tx, actor, { action: "auth.reset_link_issued", entityType: "user", entityId: u.id, summary: u.email });
    return { link };
  });
}

/**
 * Bulk activate/suspend. Mirrors saveUser: the owner account and the caller's own account are
 * skipped, and suspending ends that user's sessions.
 */
export async function bulkSetUserStatus(db: Db, actor: Actor, userIds: string[], status: "active" | "suspended") {
  assertCan(actor, "users.manage");
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(s.users).where(and(eq(s.users.businessId, actor.businessId), inArray(s.users.id, userIds)));
    const selfId = actor.kind === "user" ? actor.userId : null;
    const targets = rows.filter((u) => !u.isOwner && u.id !== selfId && u.status !== status);
    if (!targets.length) return { updated: 0, skipped: userIds.length };
    await tx.update(s.users).set({ status }).where(inArray(s.users.id, targets.map((u) => u.id)));
    if (status !== "active") for (const u of targets) await revokeAllSessions(tx, u.id);
    await audit(tx, actor, { action: `user.bulk_${status}`, entityType: "user", summary: `${targets.length} user(s) ${status}: ${targets.map((u) => u.email).join(", ").slice(0, 400)}` });
    return { updated: targets.length, skipped: userIds.length - targets.length };
  });
}

export async function saveUser(db: Db, actor: Actor, raw: z.input<typeof SaveUserInput>) {
  assertCan(actor, "users.manage");
  const input = SaveUserInput.parse(raw);

  return db.transaction(async (tx) => {
    let userId = input.id;

    if (userId) {
      const [existing] = await tx
        .select()
        .from(s.users)
        .where(and(eq(s.users.id, userId), eq(s.users.businessId, actor.businessId)));
      if (!existing) throw notFound("User");
      if (existing.isOwner && !(actor.kind === "user" && actor.isOwner)) throw forbidden("Only the owner can edit the owner account.");
      if (actor.kind === "user" && !actor.isOwner && existing.id === actor.userId) throw forbidden("Ask the owner to change your own roles or status.");

      const updateData: Partial<typeof s.users.$inferInsert> = {
        name: input.name,
        phone: input.phone ?? null,
        status: existing.isOwner ? "active" : input.status,
      };

      if (input.password) {
        const problem = validatePassword(input.password);
        if (problem) throw invalid(problem, { password: [problem] });
        updateData.passwordHash = await hashPassword(input.password);
      }

      await tx.update(s.users).set(updateData).where(eq(s.users.id, userId));
      // Password change or suspension ends every existing session for that user.
      if (input.password || (updateData.status && updateData.status !== "active")) await revokeAllSessions(tx, userId);
    } else {
      const [dup] = await tx
        .select({ id: s.users.id })
        .from(s.users)
        .where(sql`lower(${s.users.email}) = ${input.email}`);
      if (dup) throw conflict("A user with that email already exists.");

      if (!input.password) throw invalid("A password is required for new users.");
      const problem = validatePassword(input.password);
      if (problem) throw invalid(problem, { password: [problem] });
      const passwordHash = await hashPassword(input.password);

      const [created] = await tx
        .insert(s.users)
        .values({
          businessId: actor.businessId,
          name: input.name,
          email: input.email,
          phone: input.phone ?? null,
          passwordHash,
          status: input.status,
        })
        .returning();

      userId = created.id;
    }

    await assertCanGrantRoles(tx, actor, input.roleIds);
    // Sync Roles
    await tx.delete(s.userRoles).where(eq(s.userRoles.userId, userId!));
    if (input.roleIds.length > 0) {
      await tx.insert(s.userRoles).values(
        input.roleIds.map((rId) => ({
          userId: userId!,
          roleId: rId,
        })),
      );
    }

    await audit(tx, actor, {
      action: input.id ? "user.updated" : "user.created",
      entityType: "user",
      entityId: userId!,
      summary: `${input.name} (${input.email})`,
    });
    const { invalidateCache } = await import("../cache");
    invalidateCache(`perms:${userId!}`);

    return { id: userId };
  });
}

export const SaveRoleInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(200).nullish(),
  permissions: z.array(z.string()).min(1),
});

export async function listRolesWithPermissions(db: Db, businessId: string) {
  const roles = await db
    .select()
    .from(s.roles)
    .where(eq(s.roles.businessId, businessId))
    .orderBy(s.roles.name);

  const permissions = roles.length
    ? await db
        .select({ roleId: s.rolePermissions.roleId, permission: s.rolePermissions.permission })
        .from(s.rolePermissions)
        .where(inArray(s.rolePermissions.roleId, roles.map((r) => r.id)))
    : [];

  return roles.map((r) => ({
    ...r,
    permissions: permissions.filter((p) => p.roleId === r.id).map((p) => p.permission as Permission),
  }));
}

export async function saveRole(db: Db, actor: Actor, raw: z.input<typeof SaveRoleInput>) {
  assertCan(actor, "users.manage");
  const input = SaveRoleInput.parse(raw);

  // Validate permissions
  const validPerms = input.permissions.filter((p) => ALL_PERMISSIONS.includes(p as Permission));
  if (validPerms.length === 0) throw invalid("Select at least one valid permission.");
  if (actor.kind === "user" && !actor.isOwner) {
    const missing = validPerms.filter((p) => !actor.permissions.has(p as Permission));
    if (missing.length) throw forbidden("You can only include permissions you already have.");
  }

  return db.transaction(async (tx) => {
    let roleId = input.id;

    if (roleId) {
      const [existing] = await tx
        .select()
        .from(s.roles)
        .where(and(eq(s.roles.id, roleId), eq(s.roles.businessId, actor.businessId)));
      if (!existing) throw notFound("Role");

      await tx
        .update(s.roles)
        .set({
          name: input.name,
          description: input.description ?? null,
        })
        .where(eq(s.roles.id, roleId));
    } else {
      const [created] = await tx
        .insert(s.roles)
        .values({
          businessId: actor.businessId,
          name: input.name,
          description: input.description ?? null,
        })
        .returning();
      roleId = created.id;
    }

    // Sync Permissions
    await tx.delete(s.rolePermissions).where(eq(s.rolePermissions.roleId, roleId!));
    await tx.insert(s.rolePermissions).values(
      validPerms.map((p) => ({
        roleId: roleId!,
        permission: p,
      })),
    );

    await audit(tx, actor, {
      action: input.id ? "role.updated" : "role.created",
      entityType: "role",
      entityId: roleId!,
      summary: `${input.name} (${validPerms.length} permissions)`,
    });
    const { invalidateCachePrefix } = await import("../cache");
    invalidateCachePrefix("perms:");

    return { id: roleId };
  });
}
