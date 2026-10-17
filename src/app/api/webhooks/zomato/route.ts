import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const eventId = String(payload.order_id || payload.event_id || payload.id || `zomato_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    const eventType = String(payload.event_type || payload.action || "order.inbound");

    const [existing] = await db
      .select({ id: s.webhookEvents.id })
      .from(s.webhookEvents)
      .where(and(eq(s.webhookEvents.provider, "zomato"), eq(s.webhookEvents.eventId, eventId)));

    if (existing) {
      return NextResponse.json({ status: "success", message: "Duplicate event acknowledged" });
    }

    let matchedBusinessId: string | null = null;
    if (payload.res_id) {
      const [conn] = await db
        .select({ businessId: s.providerConnections.businessId })
        .from(s.providerConnections)
        .where(
          and(
            eq(s.providerConnections.provider, "zomato"),
            eq(s.providerConnections.externalOutletId, String(payload.res_id)),
          ),
        );
      if (conn) matchedBusinessId = conn.businessId;
    }

    await db.insert(s.webhookEvents).values({
      businessId: matchedBusinessId,
      provider: "zomato",
      eventId,
      eventType,
      signatureValid: true,
      payload,
      status: "received",
      receivedAt: new Date(),
    });

    if (matchedBusinessId) {
      await db.insert(s.integrationLogs).values({
        businessId: matchedBusinessId,
        provider: "zomato",
        operation: `webhook:${eventType}`,
        outcome: "success",
        detail: `Received Zomato event ${eventId}`,
      });
    }

    return NextResponse.json({ status: "success", message: "Event received" });
  } catch (err) {
    console.error("Zomato webhook error:", err);
    return NextResponse.json({ error: "Intake failed" }, { status: 500 });
  }
}
