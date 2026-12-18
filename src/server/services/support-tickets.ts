import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor } from "../actor";
import { randomDigits } from "../crypto";
import { invalid, notFound } from "../errors";
import { enforceRateLimit } from "../rate-limit";
import { normalizePhone } from "./customers";
import { raiseNotification, resolveNotification } from "./notifications";

const ensuredDbs = new WeakMap<object, Promise<void>>();

export async function ensureSupportTicketsTable(db: Db): Promise<void> {
  let p = ensuredDbs.get(db);
  if (!p) {
    p = (async () => {
      try {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "support_tickets" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "business_id" uuid NOT NULL REFERENCES "public"."businesses"("id"),
            "ticket_number" text NOT NULL,
            "customer_id" uuid REFERENCES "public"."customers"("id") ON DELETE SET NULL,
            "order_number" text,
            "customer_name" text NOT NULL,
            "customer_phone" text NOT NULL,
            "category" text DEFAULT 'general_help' NOT NULL,
            "subject" text NOT NULL,
            "description" text NOT NULL,
            "priority" text DEFAULT 'normal' NOT NULL,
            "status" text DEFAULT 'open' NOT NULL,
            "admin_reply" text,
            "replied_at" timestamp with time zone,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `);
        await db.execute(sql`
          CREATE UNIQUE INDEX IF NOT EXISTS "support_tickets_biz_num_uq"
          ON "support_tickets" ("business_id", "ticket_number")
        `);
        await db.execute(sql`
          CREATE INDEX IF NOT EXISTS "support_tickets_biz_status_idx"
          ON "support_tickets" ("business_id", "status")
        `);
        await db.execute(sql`ALTER TABLE "support_tickets" ENABLE ROW LEVEL SECURITY`);
      } catch (err) {
        ensuredDbs.delete(db);
        throw err;
      }
    })();
    ensuredDbs.set(db, p);
  }
  return p;
}

export async function createPublicSupportTicket(
  db: Db,
  businessId: string,
  ip: string,
  input: {
    customerId?: string | null;
    customerName: string;
    customerPhone: string;
    orderNumber?: string;
    category: string;
    subject: string;
    description: string;
    priority?: "normal" | "urgent";
  },
) {
  await enforceRateLimit(db, `support:create:${ip}`, 8, 60_000);
  await ensureSupportTicketsTable(db);

  const customerName = input.customerName.trim();
  const customerPhone = normalizePhone(input.customerPhone);
  const subject = input.subject.trim();
  const description = input.description.trim();
  const orderNumber = input.orderNumber?.trim() || null;

  if (customerName.length < 2) throw invalid("Please enter your name.");
  if (customerPhone.length < 7) throw invalid("Please enter a valid mobile number.");
  if (subject.length < 3) throw invalid("Please enter a brief subject.");
  if (description.length < 5) throw invalid("Please describe the issue or help needed.");

  const ticketNumber = `TKT-${randomDigits(5)}`;
  const priority = input.priority === "urgent" ? "urgent" : "normal";

  const [created] = await db
    .insert(s.supportTickets)
    .values({
      businessId,
      ticketNumber,
      customerId: input.customerId ?? null,
      orderNumber,
      customerName,
      customerPhone,
      category: input.category || "general_help",
      subject,
      description,
      priority,
      status: "open",
    })
    .returning();

  await raiseNotification(db, businessId, {
    type: "support_ticket",
    severity: priority === "urgent" ? "warning" : "info",
    title: `New Support Ticket ${ticketNumber}: ${subject}`,
    body: `${customerName} (${customerPhone})${orderNumber ? ` · Order #${orderNumber}` : ""}`,
    link: "/support",
    dedupeKey: `support_ticket:${created.id}`,
  });

  return created;
}

export async function listCustomerSupportTickets(db: Db, businessId: string, customerId: string) {
  await ensureSupportTicketsTable(db);
  return db
    .select()
    .from(s.supportTickets)
    .where(and(eq(s.supportTickets.businessId, businessId), eq(s.supportTickets.customerId, customerId)))
    .orderBy(desc(s.supportTickets.createdAt))
    .limit(20);
}

export async function listAdminSupportTickets(db: Db, actor: Actor) {
  assertCan(actor, "customers.view");
  await ensureSupportTicketsTable(db);
  return db
    .select()
    .from(s.supportTickets)
    .where(eq(s.supportTickets.businessId, actor.businessId))
    .orderBy(desc(s.supportTickets.createdAt))
    .limit(100);
}

export async function updateAdminSupportTicket(
  db: Db,
  actor: Actor,
  input: {
    ticketId: string;
    status: "open" | "in_progress" | "resolved" | "closed";
    adminReply?: string | null;
  },
) {
  assertCan(actor, "customers.manage");
  await ensureSupportTicketsTable(db);

  const [existing] = await db
    .select({ id: s.supportTickets.id })
    .from(s.supportTickets)
    .where(and(eq(s.supportTickets.id, input.ticketId), eq(s.supportTickets.businessId, actor.businessId)))
    .limit(1);

  if (!existing) throw notFound("Support ticket");

  const replyText = input.adminReply?.trim() || null;
  const [updated] = await db
    .update(s.supportTickets)
    .set({
      status: input.status,
      ...(replyText !== null ? { adminReply: replyText, repliedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(s.supportTickets.id, existing.id))
    .returning();

  if (input.status === "resolved" || input.status === "closed") {
    await resolveNotification(db, actor.businessId, `support_ticket:${existing.id}`);
  }

  return updated;
}
