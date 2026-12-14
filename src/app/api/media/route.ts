import { NextResponse } from "next/server";
import { db } from "@/server/db/client";
import { can } from "@/server/actor";
import { requireActor } from "@/server/auth/context";
import {
  listMediaAssets,
  replaceMediaAsset,
  uploadMediaAsset,
  type AssetCategory,
} from "@/server/services/media-assets";
import { AppError } from "@/server/errors";

export const dynamic = "force-dynamic";

function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor, "website.manage") && !can(actor, "menu.manage")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const url = new URL(req.url);
    const cat = url.searchParams.get("category") as AssetCategory | null;
    const assets = await listMediaAssets(db, actor.businessId, cat ?? undefined);
    return NextResponse.json({ assets });
  } catch (err) {
    if (err instanceof AppError) return NextResponse.json({ error: err.message }, { status: 400 });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function POST(req: Request) {
  try {
    if (!isSameOrigin(req)) {
      return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
    }
    const actor = await requireActor();
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Select an image file." }, { status: 400 });
    }
    const replaceId = typeof form.get("replaceId") === "string" ? String(form.get("replaceId")).trim() : "";
    const category = (typeof form.get("category") === "string" ? String(form.get("category")) : "general") as AssetCategory;
    const altText = typeof form.get("altText") === "string" ? String(form.get("altText")) : "";

    const asset = replaceId
      ? await replaceMediaAsset(db, actor, replaceId, file, { altText: altText || undefined })
      : await uploadMediaAsset(db, actor, file, { category, altText });

    return NextResponse.json({ asset });
  } catch (err) {
    if (err instanceof AppError) return NextResponse.json({ error: err.message }, { status: 400 });
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
