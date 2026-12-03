type Entry<T> = { value: T; expiresAt: number };

const g = globalThis as unknown as {
  __ftCache?: Map<string, Entry<unknown>>;
  __ftInflight?: Map<string, Promise<unknown>>;
};

function store() {
  return (g.__ftCache ??= new Map());
}

function inflight() {
  return (g.__ftInflight ??= new Map());
}

/**
 * Lightweight tenant-isolated TTL cache for semi-static per-business config.
 * Bypassed under Vitest so integration tests always read their isolated PGlite DB.
 */
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  if (process.env.VITEST) return load();
  const s = store();
  const now = Date.now();
  const hit = s.get(key);
  if (hit && hit.expiresAt > now) return hit.value as T;

  const pending = inflight();
  const existing = pending.get(key);
  if (existing) return existing as Promise<T>;

  const promise = load()
    .then((value) => {
      if (s.size > 500) s.clear();
      s.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      pending.delete(key);
    });
  pending.set(key, promise);
  return promise;
}

export function invalidateCache(key: string) {
  store().delete(key);
}

export function invalidateCachePrefix(prefix: string) {
  const s = store();
  for (const k of s.keys()) {
    if (k.startsWith(prefix)) s.delete(k);
  }
}
