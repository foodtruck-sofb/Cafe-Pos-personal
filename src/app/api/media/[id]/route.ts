import { NextResponse } from "next/server";
import { db } from "@/server/db/client";
import { getMediaAssetBinary } from "@/server/services/media-assets";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const asset = await getMediaAssetBinary(db, id);
  if (!asset) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(asset.bytes, {
    status: 200,
    headers: {
      "Content-Type": asset.mimeType,
      "Content-Length": String(asset.bytes.byteLength),
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
