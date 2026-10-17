"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  clockIn,
  clockOut,
  decideAttendance,
  saveShift,
  saveStaffProfile,
  ShiftInput,
  StaffProfileInput,
} from "@/server/services/staff";

export const saveStaffProfileAction = action(
  { schema: StaffProfileInput, permission: "staff.manage", revalidate: ["/staff"] },
  async (i, actor) => saveStaffProfile(db, actor, i),
);

export const saveShiftAction = action(
  { schema: ShiftInput, permission: "staff.manage", revalidate: ["/staff"] },
  async (i, actor) => saveShift(db, actor, i),
);

export const clockInAction = action(
  {
    schema: z.object({ targetUserId: z.uuid().optional() }),
    permission: ["attendance.self"],
    revalidate: ["/staff"],
  },
  async (i, actor) => clockIn(db, actor, i.targetUserId),
);

export const clockOutAction = action(
  {
    schema: z.object({
      attendanceId: z.uuid(),
      breakMinutes: z.number().int().nonnegative().default(0),
      notes: z.string().trim().max(500).nullish(),
    }),
    revalidate: ["/staff"],
  },
  async (i, actor) => clockOut(db, actor, i.attendanceId, i.breakMinutes, i.notes ?? undefined),
);

export const decideAttendanceAction = action(
  {
    schema: z.object({
      attendanceId: z.uuid(),
      decision: z.enum(["approved", "rejected"]),
      notes: z.string().trim().max(500).nullish(),
    }),
    permission: "staff.manage",
    revalidate: ["/staff"],
  },
  async (i, actor) => decideAttendance(db, actor, i.attendanceId, i.decision, i.notes ?? undefined),
);
