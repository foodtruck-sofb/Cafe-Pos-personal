import { describe, expect, it } from "vitest";
import { productionEnvProblems } from "@/server/env-check";

const good = {
  APP_ENCRYPTION_KEY: "ab".repeat(32),
  CRON_SECRET: "x".repeat(32),
  APP_URL: "https://pos.example.test",
  SETUP_TOKEN: "s".repeat(20),
};

describe("productionEnvProblems", () => {
  it("accepts a complete config", () => {
    expect(productionEnvProblems(good)).toEqual([]);
  });

  it("flags missing, placeholder and weak values", () => {
    const problems = productionEnvProblems({
      CRON_SECRET: "food-truck-cron-secret-change-in-production",
      APP_URL: "http://localhost:3000",
    });
    expect(problems).toHaveLength(4);
  });
});
