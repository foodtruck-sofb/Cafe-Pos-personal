import { describe, expect, it } from "vitest";
import { buildCspHeader } from "@/lib/csp";

describe("SEC-04: Content-Security-Policy builder", () => {
  it("builds a strict nonce-based CSP for production without unsafe-eval", () => {
    const csp = buildCspHeader({ nonce: "abc123==", isDev: false, allowSameOriginFrame: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc123==' 'strict-dynamic' https://checkout.razorpay.com");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("allows same-origin framing for kiosk preview and omits upgrade-insecure-requests in dev", () => {
    const csp = buildCspHeader({ nonce: "devnonce", isDev: true, allowSameOriginFrame: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });
});
