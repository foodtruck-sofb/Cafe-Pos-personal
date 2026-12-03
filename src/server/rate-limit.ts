import { sql } from "drizzle-orm";
import type { DbOrTx } from "./db/create";
import { queryRows } from "./db/util";
import { AppError } from "./errors";

async function hitRateLimitWindow(
  db: DbOrTx,
  key: string,
  windowSeconds: number,
): Promise<{ count: number; retryAfterSeconds: number }> {
  const rows = await queryRows<{ count: number; retry_after: number }>(
    db,
    sql`
      insert into rate_limits (key, window_start, count) values (${key}, now(), 1)
      on conflict (key) do update set
        count = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then 1 else rate_limits.count + 1 end,
        window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then now() else rate_limits.window_start end
      returning
        count,
        greatest(1, ceil(extract(epoch from (window_start + make_interval(secs => ${windowSeconds}) - now()))))::int as retry_after`,
  );
  return {
    count: Number(rows[0]?.count ?? 1),
    retryAfterSeconds: Math.max(1, Number(rows[0]?.retry_after ?? windowSeconds)),
  };
}

/**
 * Fixed-window rate limiter stored in Postgres, so it works across server instances.
 * Returns the count within the current window.
 */
export async function hitRateLimit(db: DbOrTx, key: string, windowSeconds: number): Promise<number> {
  const { count } = await hitRateLimitWindow(db, key, windowSeconds);
  return count;
}

export async function enforceRateLimit(db: DbOrTx, key: string, limit: number, windowSeconds: number, message?: string) {
  const { count, retryAfterSeconds } = await hitRateLimitWindow(db, key, windowSeconds);
  if (count > limit) {
    throw new AppError(
      message ?? "Too many attempts. Please wait a moment and try again.",
      "rate_limited",
      undefined,
      retryAfterSeconds,
    );
  }
}

export async function clearRateLimit(db: DbOrTx, key: string) {
  await db.execute(sql`delete from rate_limits where key = ${key}`);
}
