"use server";

import { db } from "@/server/db/client";
import { requestIp } from "@/server/auth/context";
import { toActionError } from "@/server/actions/safe-action";
import { readAuthenticatedCustomerCookie } from "@/server/services/customer-auth";
import { createPublicSupportTicket, listCustomerSupportTickets } from "@/server/services/support-tickets";
import { getPrimaryBusinessId } from "@/server/services/website";

export async function submitSupportTicketAction(input: {
  customerName: string;
  customerPhone: string;
  orderNumber?: string;
  category: string;
  subject: string;
  description: string;
  priority?: "normal" | "urgent";
}) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const ip = (await requestIp()) ?? "unknown";
    const session = await readAuthenticatedCustomerCookie(businessId);
    const ticket = await createPublicSupportTicket(db, businessId, ip, {
      customerId: session?.customerId ?? null,
      ...input,
    });
    return {
      ok: true as const,
      data: {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        status: ticket.status,
      },
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function listMySupportTicketsAction() {
  const businessId = await getPrimaryBusinessId(db);
  if (!businessId) return { authenticated: false as const, tickets: [] };
  const session = await readAuthenticatedCustomerCookie(businessId);
  if (!session) return { authenticated: false as const, tickets: [] };

  const rows = await listCustomerSupportTickets(db, businessId, session.customerId);
  return {
    authenticated: true as const,
    tickets: rows.map((r) => ({
      id: r.id,
      ticketNumber: r.ticketNumber,
      orderNumber: r.orderNumber,
      category: r.category,
      subject: r.subject,
      description: r.description,
      priority: r.priority,
      status: r.status,
      adminReply: r.adminReply,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
