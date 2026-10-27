import { describe, expect, it } from "vitest";
import { clientIp } from "@/server/auth/client-ip";

const headers = (h: Record<string, string>) => (name: string) => h[name] ?? null;

describe("clientIp", () => {
  it("ignores spoofed leftmost X-Forwarded-For entries and uses the one the proxy appended", () => {
    expect(clientIp(headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" }), undefined)).toBe("203.0.113.7");
  });
  it("honours TRUST_PROXY_HOPS for chains of proxies", () => {
    expect(clientIp(headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.7, 10.0.0.2" }), "2")).toBe("203.0.113.7");
    expect(clientIp(headers({ "x-forwarded-for": "203.0.113.7" }), "3")).toBe("203.0.113.7");
  });
  it("falls back to X-Real-IP, then null", () => {
    expect(clientIp(headers({ "x-real-ip": "198.51.100.4" }))).toBe("198.51.100.4");
    expect(clientIp(headers({}))).toBeNull();
  });
});
