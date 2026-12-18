import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db/client";
import { updatePushPreferences } from "@/server/services/push";
import { getPrimaryBusinessId } from "@/server/services/website";

const PrefsSchema = z.object({
  endpoint: z.string().url().max(1000),
  prefs: z.object({
    offers: z.boolean().optional(),
    orders: z.boolean().optional(),
    newDishes: z.boolean().optional(),
    reminders: z.boolean().optional(),
  }),
});

export async function PATCH(req: NextRequest) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return NextResponse.json({ ok: false }, { status: 400 });

    const body = await req.json().catch(() => null);
    const parsed = PrefsSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

    const updated = await updatePushPreferences(db, businessId, parsed.data.endpoint, parsed.data.prefs);
    return NextResponse.json({ ok: true, prefs: updated.prefs });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update preferences";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
