import { NextResponse } from "next/server";
import { LOCATION_DIRECTORY, type PincodeEntry } from "@/lib/pincode-directory";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const country = url.searchParams.get("country") || "India";
  const state = url.searchParams.get("state") || "";
  const city = url.searchParams.get("city") || "";

  const cEntry = LOCATION_DIRECTORY.find((c) => c.name.toLowerCase() === country.toLowerCase());
  const sEntry = cEntry?.states.find((s) => s.name.toLowerCase() === state.toLowerCase());
  const cityEntry = sEntry?.cities.find((ct) => ct.name.toLowerCase() === city.toLowerCase());
  const localList: PincodeEntry[] = cityEntry?.pincodes ?? [];

  if (!city.trim()) {
    return NextResponse.json(
    { pincodes: localList },
    { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } },
  );
  }

  // Try live India Post lookup and merge with built-in list
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://api.postalpincode.in/postoffice/${encodeURIComponent(city.trim())}`, {
      signal: controller.signal,
      next: { revalidate: 86400 },
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        Status?: string;
        PostOffice?: { Name: string; Pincode: string; State?: string }[] | null;
      }[];
      const offices = json?.[0]?.PostOffice ?? [];
      if (offices.length > 0) {
        const byPin = new Map<string, PincodeEntry>();
        for (const item of localList) byPin.set(item.pincode, item);
        for (const po of offices) {
          if (state && po.State && po.State.toLowerCase() !== state.toLowerCase()) continue;
          if (!byPin.has(po.Pincode)) {
            byPin.set(po.Pincode, { pincode: po.Pincode, area: po.Name });
          }
        }
        return NextResponse.json(
          {
            pincodes: [...byPin.values()].sort((a, b) => a.pincode.localeCompare(b.pincode)),
          },
          { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } },
        );
      }
    }
  } catch {
    // Fall back gracefully to local directory
  }

  return NextResponse.json(
    { pincodes: localList },
    { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } },
  );
}
