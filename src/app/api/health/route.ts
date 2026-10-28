import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { logError } from "@/server/errors";

export const dynamic = "force-dynamic";

/** Liveness + database reachability for uptime monitors and load balancers. */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return NextResponse.json({ ok: true, db: "up", at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    logError("health", err);
    return NextResponse.json({ ok: false, db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
