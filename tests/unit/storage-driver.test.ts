import { afterEach, describe, expect, it, vi } from "vitest";
import { getStorageDriver } from "@/server/uploads";

afterEach(() => vi.unstubAllEnvs());

describe("upload storage driver", () => {
  it("defaults to local disk", () => {
    vi.stubEnv("S3_BUCKET", "");
    expect(getStorageDriver()).toBe("local");
  });

  it("refuses the unsigned S3 driver without an explicit public-bucket opt-in", () => {
    vi.stubEnv("S3_BUCKET", "b");
    vi.stubEnv("S3_ACCESS_KEY_ID", "k");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "s");
    vi.stubEnv("S3_UNSIGNED_PUBLIC_BUCKET", "");
    expect(() => getStorageDriver()).toThrow(/S3_UNSIGNED_PUBLIC_BUCKET.*persistent disk/s);
  });

  it("allows it once the operator acknowledges it is unsigned", () => {
    vi.stubEnv("S3_BUCKET", "b");
    vi.stubEnv("S3_UNSIGNED_PUBLIC_BUCKET", "1");
    expect(getStorageDriver()).toBe("s3");
  });
});
