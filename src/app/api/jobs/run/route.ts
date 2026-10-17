import { NextRequest, NextResponse } from "next/server";
import { db } from "@/server/db/client";
import { runDueJobs } from "@/server/jobs/runner";
import { safeEqual } from "@/server/crypto";

export async function GET(req: NextRequest) {
  return handleJobExecution(req);
}

export async function POST(req: NextRequest) {
  return handleJobExecution(req);
}

async function handleJobExecution(req: NextRequest) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.trim() === "") {
      return NextResponse.json(
        { ok: false, error: "CRON_SECRET is not configured on the server" },
        { status: 500 },
      );
    }

    const authHeader = req.headers.get("authorization");
    const expected = `Bearer ${secret}`;
    if (!authHeader || !safeEqual(authHeader, expected)) {
      return NextResponse.json({ ok: false, error: "Unauthorized cron request" }, { status: 401 });
    }

    const start = Date.now();
    const result = await runDueJobs(db);
    const durationMs = Date.now() - start;

    return NextResponse.json({
      ok: true,
      durationMs,
      timestamp: new Date().toISOString(),
      ...result,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error("Job runner error:", err);
    return NextResponse.json(
      { ok: false, error: errMsg },
      { status: 500 },
    );
  }
}
