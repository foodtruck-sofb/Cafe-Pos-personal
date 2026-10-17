"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  dismissAllNotifications,
  markNotificationRead,
  resolveNotificationById,
} from "@/server/services/notifications";

export const markNotificationReadAction = action(
  {
    schema: z.object({
      notificationId: z.string().uuid(),
    }),
    revalidate: ["/notifications"],
  },
  async ({ notificationId }, actor) => {
    await markNotificationRead(db, actor.businessId, notificationId);
    return { ok: true };
  },
);

export const resolveNotificationAction = action(
  {
    schema: z.object({
      notificationId: z.string().uuid(),
    }),
    revalidate: ["/notifications"],
  },
  async ({ notificationId }, actor) => {
    await resolveNotificationById(db, actor.businessId, notificationId);
    return { ok: true };
  },
);

export const dismissAllNotificationsAction = action(
  {
    schema: z.object({}),
    revalidate: ["/notifications"],
  },
  async (_, actor) => {
    await dismissAllNotifications(db, actor.businessId);
    return { ok: true };
  },
);
