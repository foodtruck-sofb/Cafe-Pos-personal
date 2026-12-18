import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db/client";
import { requestIp } from "@/server/auth/context";
import { readAuthenticatedCustomerCookie } from "@/server/services/customer-auth";
import { upsertPushSubscription } from "@/server/services/push";
import { getPrimaryBusinessId } from "@/server/services/website";

const SubscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({
    p256dh: z.string().min(10).max(500),
    auth: z.string().min(8).max(200),
  }),
  prefs: z
    .object({
      offers: z.boolean().optional(),
      orders: z.boolean().optional(),
      newDishes: z.boolean().optional(),
      reminders: z.boolean().optional(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return NextResponse.json({ ok: false, error: "Store not configured" }, { status: 400 });

    const body = await req.json().catch(() => null);
    const parsed = SubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid push subscription payload" }, { status: 400 });
    }

    const session = await readAuthenticatedCustomerCookie(businessId).catch(() => null);
    const ip = (await requestIp()) ?? "unknown";
    const ua = req.headers.get("user-agent") ?? null;

    const sub = await upsertPushSubscription(db, businessId, ip, {
      customerId: session?.customerId ?? null,
      endpoint: parsed.data.endpoint,
      keys: parsed.data.keys,
      userAgent: ua,
      prefs: parsed.data.prefs,
    });

    return NextResponse.json({ ok: true, id: sub.id, prefs: sub.prefs });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save subscription";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
