/**
 * Client IP for rate limiting and audit logs. The leftmost X-Forwarded-For entry is whatever the
 * client sent, so it can be spoofed to dodge per-IP limits. Each trusted proxy appends the address it
 * saw, so the real client is the entry TRUST_PROXY_HOPS from the right (default 1: one proxy, e.g.
 * nginx or a hosting edge). Set TRUST_PROXY_HOPS to the number of proxies in front of the app.
 */
export function clientIp(get: (name: string) => string | null, hopsSetting = process.env.TRUST_PROXY_HOPS): string | null {
  const hops = Math.max(1, Number.parseInt(hopsSetting ?? "1", 10) || 1);
  const chain = (get("x-forwarded-for") ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (chain.length) return chain[Math.max(0, chain.length - hops)];
  return get("x-real-ip")?.trim() || null;
}
