import { describe, expect, it } from "vitest";
import { assertDemoSeedAllowed } from "../../scripts/demo-guard";

describe("demo seed guard", () => {
  it("allows local PGlite", () => {
    expect(() => assertDemoSeedAllowed({ kind: "pglite" }, {})).not.toThrow();
  });
  it("refuses when NODE_ENV is production, even on PGlite or with the override", () => {
    expect(() => assertDemoSeedAllowed({ kind: "pglite" }, { NODE_ENV: "production" })).toThrow(/production/);
    expect(() => assertDemoSeedAllowed({ kind: "postgres" }, { NODE_ENV: "production", ALLOW_DEMO_SEED: "1" })).toThrow(/production/);
  });
  it("refuses Postgres unless ALLOW_DEMO_SEED=1", () => {
    expect(() => assertDemoSeedAllowed({ kind: "postgres" }, {})).toThrow(/ALLOW_DEMO_SEED/);
    expect(() => assertDemoSeedAllowed({ kind: "postgres" }, { ALLOW_DEMO_SEED: "1" })).not.toThrow();
  });
});
