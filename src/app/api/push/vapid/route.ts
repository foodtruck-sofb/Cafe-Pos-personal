import { NextResponse } from "next/server";
import { getVapidConfig } from "@/server/services/push";

export const dynamic = "force-dynamic";

export async function GET() {
  const { configured, publicKey } = getVapidConfig();
  return NextResponse.json({
    configured,
    publicKey,
  });
}
