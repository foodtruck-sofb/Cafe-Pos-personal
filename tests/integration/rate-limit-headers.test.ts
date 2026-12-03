import { describe, expect, it } from "vitest";
import { AppError, errorHeaders, httpStatus } from "@/server/errors";
import { enforceRateLimit } from "@/server/rate-limit";
import { freshDb } from "../helpers/db";

describe("SEC-05: Rate limiting Retry-After headers", () => {
  it("attaches Retry-After seconds when rate limit is exceeded", async () => {
    const db = await freshDb();
    const key = `test-rl-${Date.now()}`;

    await expect(enforceRateLimit(db, key, 2, 60)).resolves.toBeUndefined();
    await expect(enforceRateLimit(db, key, 2, 60)).resolves.toBeUndefined();

    let caught: AppError | null = null;
    try {
      await enforceRateLimit(db, key, 2, 60);
    } catch (err) {
      caught = err as AppError;
    }

    expect(caught).toBeInstanceOf(AppError);
    expect(caught?.code).toBe("rate_limited");
    expect(httpStatus(caught!)).toBe(429);
    expect(caught?.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(caught?.retryAfterSeconds).toBeLessThanOrEqual(60);

    const headers = errorHeaders(caught!);
    expect(headers).toBeDefined();
    expect(Number(headers!["Retry-After"])).toBeGreaterThanOrEqual(1);
    expect(Number(headers!["Retry-After"])).toBeLessThanOrEqual(60);
  });

  it("omits Retry-After header for non-rate-limited errors", () => {
    const err = new AppError("Bad input", "validation");
    expect(httpStatus(err)).toBe(400);
    expect(errorHeaders(err)).toBeUndefined();
  });
});
