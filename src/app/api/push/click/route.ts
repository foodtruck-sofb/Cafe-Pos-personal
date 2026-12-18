import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db/client";
import { recordPushClick } from "@/server/services/push";

const ClickSchema = z.object({
  campaignId: z.string().uuid().nullish(),
  logId: z.string().uuid().nullish(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = ClickSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

    await recordPushClick(db, {
      campaignId: parsed.data.campaignId ?? null,
      logId: parsed.data.logId ?? null,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
