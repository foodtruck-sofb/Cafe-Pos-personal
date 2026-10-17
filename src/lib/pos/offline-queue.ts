/**
 * Durable client-side queue for POS checkouts made while offline.
 * - Stored in localStorage (survives refresh and device restart).
 * - Each entry carries the order's idempotency key, so re-sending can never create duplicates.
 * - Offline orders are recorded with "offline_unverified" payments and flagged for review if
 *   prices changed — they are never treated as provider-verified payments.
 */
export type QueuedCheckout<T = unknown> = {
  id: string;
  createdAt: string;
  label: string;
  totalPaise: number;
  payload: T;
  attempts: number;
  lastError?: string;
  /** Server rejected it (validation) — needs a human decision, not blind retries. */
  rejected?: boolean;
};

const KEY = "ft:pos:queue:v1";

function read<T>(): QueuedCheckout<T>[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as QueuedCheckout<T>[]) : [];
  } catch {
    return [];
  }
}

function write<T>(items: QueuedCheckout<T>[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // Storage full or blocked: surfaced by the caller via the returned list length.
  }
  window.dispatchEvent(new Event("ft-queue-changed"));
}

export const offlineQueue = {
  list: read,
  add<T>(item: Omit<QueuedCheckout<T>, "attempts">) {
    const items = read<T>();
    if (!items.some((x) => x.id === item.id)) write([...items, { ...item, attempts: 0 }]);
  },
  remove(id: string) {
    write(read().filter((x) => x.id !== id));
  },
  update<T>(id: string, patch: Partial<QueuedCheckout<T>>) {
    write(read<T>().map((x) => (x.id === id ? { ...x, ...patch } : x)));
  },
};

/** Exponential backoff in ms for a given attempt count (max 5 min). */
export function backoffMs(attempts: number): number {
  return Math.min(300_000, 2_000 * 2 ** Math.min(attempts, 8));
}

const MENU_KEY = (channelId: string) => `ft:pos:menu:${channelId}`;

export function cacheMenu(channelId: string, menu: unknown) {
  try {
    localStorage.setItem(MENU_KEY(channelId), JSON.stringify(menu));
  } catch {
    /* ignore quota errors; live menu still works */
  }
}

export function cachedMenu<T>(channelId: string): T | null {
  try {
    const raw = localStorage.getItem(MENU_KEY(channelId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function newKey(prefix = "pos"): string {
  return `${prefix}-${crypto.randomUUID()}`;
}
