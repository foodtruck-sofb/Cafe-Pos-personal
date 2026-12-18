import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db/client";
import { deactivatePushSubscription } from "@/server/services/push";
import { getPrimaryBusinessId } from "@/server/services/website";

const UnsubSchema = z.object({
  endpoint: z.string().url().max(1000),
});

export async function POST(req: NextRequest) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return NextResponse.json({ ok: false }, { status: 400 });

    const body = await req.json().catch(() => null);
    const parsed = UnsubSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

    await deactivatePushSubscription(db, businessId, parsed.data.endpoint);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
