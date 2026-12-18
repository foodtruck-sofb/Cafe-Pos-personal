import { NextResponse, type NextRequest } from "next/server";
import { buildCspHeader } from "@/lib/csp";

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const pathname = request.nextUrl.pathname;
  const allowSameOriginFrame = pathname === "/kiosk" || pathname.startsWith("/kiosk/");

  const csp = buildCspHeader({ nonce, isDev, allowSameOriginFrame });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|icons|pwa-icons|brand|sw\\.js|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|onlineorders/manifest\\.webmanifest).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
