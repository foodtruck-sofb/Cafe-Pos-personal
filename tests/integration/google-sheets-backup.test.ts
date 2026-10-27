import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { saveConnection } from "@/server/services/integrations/service";
import { buildSheetsSnapshot, syncDueSheetBackups, syncSheetsBackup, toCell } from "@/server/services/integrations/google-sheets";

const URL_OK = "https://script.google.com/macros/s/abc123/exec";
let db: Db;
let owner: UserActor;
let posted: { action: string; secret: string; sheets?: { name: string; headers: string[]; rows: unknown[][] }[] }[] = [];

function stubSheet(reply: (body: (typeof posted)[number]) => unknown = (b) => ({ ok: true, spreadsheet: "Truck backup", written: {} , action: b.action })) {
  posted = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    posted.push(body);
    return new Response(JSON.stringify(reply(body)), { status: 200 });
  }));
}

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db, { importMenu: true })).owner;
});
afterEach(() => vi.unstubAllGlobals());

describe("google sheets backup", () => {
  it("escapes formula-looking text and flattens values", () => {
    expect(toCell("=IMPORTXML(1)")).toBe("'=IMPORTXML(1)");
    expect(toCell("+91 98765")).toBe("'+91 98765");
    expect(toCell(null)).toBe("");
    expect(toCell(42)).toBe(42);
    expect(toCell(new Date("2026-01-02T03:04:05Z"))).toBe("2026-01-02T03:04:05.000Z");
    expect(toCell({ a: 1 })).toBe('{"a":1}');
  });

  it("snapshots every module for this business only, without secrets", async () => {
    const tabs = await buildSheetsSnapshot(db, owner.businessId);
    const staff = tabs.find((t) => t.name === "Staff")!;
    expect(staff.rows.length).toBeGreaterThan(0);
    expect(staff.headers.some((h) => /hash|secret|token/i.test(h))).toBe(false);
    expect(tabs.find((t) => t.name === "Orders")!.headers).not.toContain("publicToken");
    expect(tabs.find((t) => t.name === "Products")!.rows.length).toBeGreaterThan(0);
    expect(tabs.find((t) => t.name === "Product variants")!.rows.length).toBeGreaterThan(0);
    expect(tabs[0].name).toBe("Backup info");
    expect(new Set(tabs.map((t) => t.name)).size).toBe(tabs.length);
  });

  it("rejects non-Apps-Script URLs and a wrong secret on connect", async () => {
    stubSheet();
    await expect(
      saveConnection(db, owner, { provider: "google_sheets", credentials: { webAppUrl: "https://evil.example/exec", secret: "long-enough-secret" } }),
    ).rejects.toThrow(/Apps Script Web app URL/);
    stubSheet(() => ({ ok: false, error: "Secret does not match the one in the Apps Script." }));
    await expect(
      saveConnection(db, owner, { provider: "google_sheets", credentials: { webAppUrl: URL_OK, secret: "long-enough-secret" } }),
    ).rejects.toThrow(/Secret does not match/);
  });

  it("connects, pushes a snapshot, and only re-syncs when due", async () => {
    stubSheet();
    const conn = await saveConnection(db, owner, { provider: "google_sheets", credentials: { webAppUrl: URL_OK, secret: "long-enough-secret" } });
    expect(conn.status).toBe("connected");
    expect(posted[0]).toMatchObject({ action: "ping", secret: "long-enough-secret" });

    const res = await syncSheetsBackup(db, owner.businessId);
    expect(res.ok).toBe(true);
    const backup = posted.find((p) => p.action === "backup")!;
    expect(backup.sheets!.map((t) => t.name)).toContain("Orders");

    posted = [];
    expect(await syncDueSheetBackups(db)).toEqual({ due: 0, synced: 0 });
    expect(posted).toHaveLength(0);
  });

  it("records failures on the connection and in the log", async () => {
    stubSheet(() => ({ ok: false, error: "Sheet is full" }));
    const res = await syncSheetsBackup(db, owner.businessId);
    expect(res).toEqual({ ok: false, detail: "Sheet is full" });
    const [conn] = await db.select().from(s.providerConnections).where(eq(s.providerConnections.provider, "google_sheets"));
    expect(conn).toMatchObject({ status: "error", lastError: "Sheet is full", consecutiveErrors: 1 });

    // Due by age, but the failure was just now: wait for the 15-minute retry window.
    await db.update(s.providerConnections).set({ lastSyncAt: new Date(Date.now() - 2 * 3600_000) }).where(eq(s.providerConnections.id, conn.id));
    expect(await syncDueSheetBackups(db)).toEqual({ due: 0, synced: 0 });
    await db.update(s.providerConnections).set({ lastErrorAt: new Date(Date.now() - 20 * 60_000) }).where(eq(s.providerConnections.id, conn.id));
    stubSheet();
    expect(await syncDueSheetBackups(db)).toEqual({ due: 1, synced: 1 });
  });
});
