"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { updateAdminSupportTicket } from "@/server/services/support-tickets";

export const updateSupportTicketAction = action(
  {
    schema: z.object({
      ticketId: z.uuid(),
      status: z.enum(["open", "in_progress", "resolved", "closed"]),
      adminReply: z.string().trim().max(1000).nullish(),
    }),
    permission: "customers.manage",
    revalidate: ["/support", "/notifications"],
  },
  async (input, actor) => {
    await updateAdminSupportTicket(db, actor, input);
    return { ok: true };
  },
);
