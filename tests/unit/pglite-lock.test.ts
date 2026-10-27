import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lockDataDir } from "@/server/db/create";

describe("embedded database folder lock", () => {
  it("refuses a folder another live process holds, takes over stale or own locks", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "ft-lock-"));
    const lock = path.join(dir, ".ft-lock");

    lockDataDir(dir);
    expect(readFileSync(lock, "utf8")).toBe(String(process.pid));
    expect(() => lockDataDir(dir)).not.toThrow(); // same process (hot reload)

    writeFileSync(lock, String(process.ppid)); // the vitest parent is alive
    expect(() => lockDataDir(dir)).toThrow(/already open in another process/);

    writeFileSync(lock, "999999"); // dead process
    expect(() => lockDataDir(dir)).not.toThrow();
  });
});
