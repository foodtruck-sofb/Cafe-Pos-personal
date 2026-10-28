import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const TSX = path.resolve("node_modules/tsx/dist/cli.mjs");

/** Runs a db script against a temp PGlite folder whose lock is held by this (live) test process. */
function runLocked(script: string, args: string[] = []) {
  const root = mkdtempSync(path.join(tmpdir(), "ft-script-"));
  const dataDir = path.join(root, "pglite");
  mkdirSync(dataDir);
  writeFileSync(path.join(dataDir, ".ft-lock"), String(process.pid));
  writeFileSync(path.join(dataDir, "PG_VERSION"), "marker");
  const r = spawnSync(process.execPath, [TSX, path.resolve("scripts", script), ...args], {
    cwd: root,
    env: { ...process.env, PGLITE_DIR: dataDir, DATABASE_URL: "", NODE_ENV: "development" },
    encoding: "utf8",
    timeout: 60_000,
  });
  return { r, root, dataDir };
}

describe("db:backup / db:restore refuse a PGlite folder that is in use", () => {
  it("restore leaves a locked folder untouched", () => {
    const src = mkdtempSync(path.join(tmpdir(), "ft-restore-src-"));
    writeFileSync(path.join(src, "PG_VERSION"), "from-backup");
    const { r, dataDir } = runLocked("restore.ts", [src]);
    expect(r.status).toBe(1);
    expect(`${r.stdout}${r.stderr}`).toMatch(/already open in another process/);
    expect(existsSync(path.join(dataDir, "PG_VERSION"))).toBe(true);
    expect(existsSync(path.join(dataDir, ".ft-lock"))).toBe(true);
  });

  it("backup refuses before writing anything", () => {
    const { r, root } = runLocked("backup.ts");
    expect(r.status).toBe(1);
    expect(`${r.stdout}${r.stderr}`).toMatch(/already open in another process/);
    expect(existsSync(path.join(root, "backups"))).toBe(false);
  });
});
