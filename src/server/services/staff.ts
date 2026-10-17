import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { invalid, notFound } from "../errors";

/* ---------------- Staff Directory ---------------- */

export const StaffProfileInput = z.object({
  userId: z.uuid(),
  jobTitle: z.string().trim().max(100).nullish(),
  payType: z.enum(["hourly", "daily", "monthly"]).default("hourly"),
  payRatePaise: z.number().int().nonnegative().default(0),
  overtimeAfterMinutes: z.number().int().positive().nullish(),
  overtimeMultiplierBps: z.number().int().positive().default(10000),
  emergencyContact: z.string().trim().max(100).nullish(),
  joinedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  notes: z.string().trim().max(500).nullish(),
});

export async function listStaff(db: DbOrTx, businessId: string) {
  const staffUsers = await db
    .select({
      id: s.users.id,
      name: s.users.name,
      email: s.users.email,
      phone: s.users.phone,
      status: s.users.status,
      isOwner: s.users.isOwner,
      jobTitle: s.staffProfiles.jobTitle,
      payType: s.staffProfiles.payType,
      payRatePaise: s.staffProfiles.payRatePaise,
      overtimeAfterMinutes: s.staffProfiles.overtimeAfterMinutes,
      overtimeMultiplierBps: s.staffProfiles.overtimeMultiplierBps,
      emergencyContact: s.staffProfiles.emergencyContact,
      joinedOn: s.staffProfiles.joinedOn,
      notes: s.staffProfiles.notes,
      createdAt: s.users.createdAt,
    })
    .from(s.users)
    .leftJoin(s.staffProfiles, eq(s.staffProfiles.userId, s.users.id))
    .where(eq(s.users.businessId, businessId))
    .orderBy(asc(s.users.name));

  // Fetch roles for each user
  const userRoleRows = await db
    .select({
      userId: s.userRoles.userId,
      roleId: s.roles.id,
      roleName: s.roles.name,
    })
    .from(s.userRoles)
    .innerJoin(s.roles, eq(s.roles.id, s.userRoles.roleId))
    .where(eq(s.roles.businessId, businessId));

  const rolesMap = new Map<string, string[]>();
  for (const ur of userRoleRows) {
    const list = rolesMap.get(ur.userId) ?? [];
    list.push(ur.roleName);
    rolesMap.set(ur.userId, list);
  }

  return staffUsers.map((u) => ({
    ...u,
    roles: rolesMap.get(u.id) ?? (u.isOwner ? ["Owner"] : []),
  }));
}

export async function saveStaffProfile(db: Db, actor: Actor, raw: z.input<typeof StaffProfileInput>) {
  assertCan(actor, "staff.manage");
  const input = StaffProfileInput.parse(raw);

  return db.transaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(s.users)
      .where(and(eq(s.users.id, input.userId), eq(s.users.businessId, actor.businessId)));
    if (!user) throw notFound("Staff member not found");

    const [existing] = await tx
      .select()
      .from(s.staffProfiles)
      .where(eq(s.staffProfiles.userId, input.userId));

    if (existing) {
      const [updated] = await tx
        .update(s.staffProfiles)
        .set({
          jobTitle: input.jobTitle ?? null,
          payType: input.payType,
          payRatePaise: input.payRatePaise,
          overtimeAfterMinutes: input.overtimeAfterMinutes ?? null,
          overtimeMultiplierBps: input.overtimeMultiplierBps,
          emergencyContact: input.emergencyContact ?? null,
          joinedOn: input.joinedOn ?? null,
          notes: input.notes ?? null,
        })
        .where(eq(s.staffProfiles.userId, input.userId))
        .returning();

      await audit(tx, actor, {
        action: "staff.profile_updated",
        entityType: "staff_profile",
        entityId: input.userId,
        before: existing,
        after: updated,
      });
      return updated;
    }

    const [created] = await tx
      .insert(s.staffProfiles)
      .values({
        userId: input.userId,
        jobTitle: input.jobTitle ?? null,
        payType: input.payType,
        payRatePaise: input.payRatePaise,
        overtimeAfterMinutes: input.overtimeAfterMinutes ?? null,
        overtimeMultiplierBps: input.overtimeMultiplierBps,
        emergencyContact: input.emergencyContact ?? null,
        joinedOn: input.joinedOn ?? null,
        notes: input.notes ?? null,
      })
      .returning();

    await audit(tx, actor, {
      action: "staff.profile_created",
      entityType: "staff_profile",
      entityId: input.userId,
      after: created,
    });
    return created;
  });
}

/* ---------------- Shift Scheduling ---------------- */

export const ShiftInput = z.object({
  id: z.uuid().optional(),
  userId: z.uuid(),
  truckId: z.uuid().nullish(),
  locationId: z.uuid().nullish(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  role: z.string().trim().max(50).nullish(),
  notes: z.string().trim().max(500).nullish(),
  status: z.enum(["scheduled", "cancelled"]).default("scheduled"),
});

export async function listShifts(
  db: DbOrTx,
  businessId: string,
  filter?: { userId?: string; from?: Date; to?: Date },
) {
  return db
    .select({
      id: s.shiftSchedules.id,
      userId: s.shiftSchedules.userId,
      userName: s.users.name,
      userEmail: s.users.email,
      truckId: s.shiftSchedules.truckId,
      truckName: s.trucks.name,
      locationId: s.shiftSchedules.locationId,
      locationName: s.locations.name,
      startsAt: s.shiftSchedules.startsAt,
      endsAt: s.shiftSchedules.endsAt,
      role: s.shiftSchedules.role,
      notes: s.shiftSchedules.notes,
      status: s.shiftSchedules.status,
      createdAt: s.shiftSchedules.createdAt,
    })
    .from(s.shiftSchedules)
    .innerJoin(s.users, eq(s.users.id, s.shiftSchedules.userId))
    .leftJoin(s.trucks, eq(s.trucks.id, s.shiftSchedules.truckId))
    .leftJoin(s.locations, eq(s.locations.id, s.shiftSchedules.locationId))
    .where(
      and(
        eq(s.shiftSchedules.businessId, businessId),
        filter?.userId ? eq(s.shiftSchedules.userId, filter.userId) : undefined,
        filter?.from ? sql`${s.shiftSchedules.startsAt} >= ${filter.from}` : undefined,
        filter?.to ? sql`${s.shiftSchedules.endsAt} <= ${filter.to}` : undefined,
      ),
    )
    .orderBy(desc(s.shiftSchedules.startsAt));
}

export async function saveShift(db: Db, actor: Actor, raw: z.input<typeof ShiftInput>) {
  assertCan(actor, "staff.manage");
  const input = ShiftInput.parse(raw);

  if (input.endsAt <= input.startsAt) {
    throw invalid("Shift end time must be after start time");
  }

  return db.transaction(async (tx) => {
    if (input.id) {
      const [existing] = await tx
        .select()
        .from(s.shiftSchedules)
        .where(and(eq(s.shiftSchedules.id, input.id), eq(s.shiftSchedules.businessId, actor.businessId)));
      if (!existing) throw notFound("Shift not found");

      const [updated] = await tx
        .update(s.shiftSchedules)
        .set({
          userId: input.userId,
          truckId: input.truckId ?? null,
          locationId: input.locationId ?? null,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          role: input.role ?? null,
          notes: input.notes ?? null,
          status: input.status,
        })
        .where(eq(s.shiftSchedules.id, input.id))
        .returning();

      await audit(tx, actor, {
        action: "shift.updated",
        entityType: "shift_schedule",
        entityId: updated.id,
        before: existing,
        after: updated,
      });
      return updated;
    }

    const [created] = await tx
      .insert(s.shiftSchedules)
      .values({
        businessId: actor.businessId,
        userId: input.userId,
        truckId: input.truckId ?? null,
        locationId: input.locationId ?? null,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        role: input.role ?? null,
        notes: input.notes ?? null,
        status: input.status,
        createdBy: actorUserId(actor),
      })
      .returning();

    await audit(tx, actor, {
      action: "shift.created",
      entityType: "shift_schedule",
      entityId: created.id,
      after: created,
    });
    return created;
  });
}

/* ---------------- Attendance & Timecards ---------------- */

export async function listAttendance(
  db: DbOrTx,
  businessId: string,
  filter?: { userId?: string; status?: "open" | "submitted" | "approved" | "rejected" },
) {
  return db
    .select({
      id: s.attendance.id,
      userId: s.attendance.userId,
      userName: s.users.name,
      userEmail: s.users.email,
      shiftId: s.attendance.shiftId,
      clockInAt: s.attendance.clockInAt,
      clockOutAt: s.attendance.clockOutAt,
      breakMinutes: s.attendance.breakMinutes,
      source: s.attendance.source,
      status: s.attendance.status,
      approvedById: s.attendance.approvedBy,
      notes: s.attendance.notes,
      createdAt: s.attendance.createdAt,
    })
    .from(s.attendance)
    .innerJoin(s.users, eq(s.users.id, s.attendance.userId))
    .where(
      and(
        eq(s.attendance.businessId, businessId),
        filter?.userId ? eq(s.attendance.userId, filter.userId) : undefined,
        filter?.status ? eq(s.attendance.status, filter.status) : undefined,
      ),
    )
    .orderBy(desc(s.attendance.clockInAt));
}

export async function clockIn(db: Db, actor: Actor, targetUserId?: string) {
  // If targetUserId specified and different from actor, requires staff.manage
  const uid = targetUserId || actorUserId(actor);
  if (!uid) throw invalid("User identity missing");
  if (targetUserId && targetUserId !== actorUserId(actor)) {
    assertCan(actor, "staff.manage");
  } else {
    assertCan(actor, "attendance.self");
  }

  return db.transaction(async (tx) => {
    // Check if open attendance exists
    const [open] = await tx
      .select()
      .from(s.attendance)
      .where(and(eq(s.attendance.userId, uid), sql`${s.attendance.clockOutAt} is null`));

    if (open) throw invalid("Employee already has an open clock-in session");

    const [created] = await tx
      .insert(s.attendance)
      .values({
        businessId: actor.businessId,
        userId: uid,
        clockInAt: new Date(),
        source: targetUserId ? "manager" : "self",
        status: "open",
      })
      .returning();

    await audit(tx, actor, {
      action: "attendance.clock_in",
      entityType: "attendance",
      entityId: created.id,
      after: created,
    });
    return created;
  });
}

export async function clockOut(db: Db, actor: Actor, attendanceId: string, breakMinutes = 0, notes?: string) {
  return db.transaction(async (tx) => {
    const [att] = await tx
      .select()
      .from(s.attendance)
      .where(and(eq(s.attendance.id, attendanceId), eq(s.attendance.businessId, actor.businessId)));

    if (!att) throw notFound("Attendance record not found");
    if (att.clockOutAt) throw invalid("Already clocked out");

    const isSelf = att.userId === actorUserId(actor);
    if (!isSelf) {
      assertCan(actor, "staff.manage");
    }

    const [updated] = await tx
      .update(s.attendance)
      .set({
        clockOutAt: new Date(),
        breakMinutes: Math.max(0, breakMinutes),
        status: "submitted",
        notes: notes ?? att.notes,
      })
      .where(eq(s.attendance.id, attendanceId))
      .returning();

    await audit(tx, actor, {
      action: "attendance.clock_out",
      entityType: "attendance",
      entityId: updated.id,
      before: att,
      after: updated,
    });
    return updated;
  });
}

export async function decideAttendance(
  db: Db,
  actor: Actor,
  attendanceId: string,
  decision: "approved" | "rejected",
  notes?: string,
) {
  assertCan(actor, "staff.manage");

  return db.transaction(async (tx) => {
    const [att] = await tx
      .select()
      .from(s.attendance)
      .where(and(eq(s.attendance.id, attendanceId), eq(s.attendance.businessId, actor.businessId)));

    if (!att) throw notFound("Attendance record not found");

    const [updated] = await tx
      .update(s.attendance)
      .set({
        status: decision,
        approvedBy: actorUserId(actor),
        notes: notes ? (att.notes ? `${att.notes}\n${notes}` : notes) : att.notes,
      })
      .where(eq(s.attendance.id, attendanceId))
      .returning();

    await audit(tx, actor, {
      action: `attendance.${decision}`,
      entityType: "attendance",
      entityId: updated.id,
      before: att,
      after: updated,
    });
    return updated;
  });
}
