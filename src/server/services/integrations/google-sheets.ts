import { and, eq, getTableColumns, isNull, lt, or } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Db } from "../../db/create";
import * as s from "../../db/schema";
import { decryptSecret } from "../../crypto";
import type { ProviderAdapter } from "./registry";

export const SHEETS_PROVIDER = "google_sheets";
/** How often the background sync pushes a fresh snapshot (override with SHEETS_BACKUP_MINUTES, min 15). */
export const SHEETS_SYNC_MINUTES = Math.max(15, Number(process.env.SHEETS_BACKUP_MINUTES) || 60);

type Creds = { webAppUrl?: string; secret?: string };
type Tab = { name: string; headers: string[]; rows: (string | number | boolean)[][] };

/** A module tab: rows of `table`, scoped to the business directly or through a parent's businessId. */
type Module = {
  name: string;
  table: PgTable;
  via?: { fk: PgColumn; parent: PgTable & { id: PgColumn; businessId: PgColumn } };
};

const viaOrder = (fk: PgColumn) => ({ fk, parent: s.orders });

export const SHEET_MODULES: Module[] = [
  { name: "Orders", table: s.orders },
  { name: "Order items", table: s.orderItems, via: viaOrder(s.orderItems.orderId) },
  { name: "Payments", table: s.payments },
  { name: "Refunds", table: s.refunds },
  { name: "Cash sessions", table: s.cashSessions },
  { name: "Cash movements", table: s.cashMovements, via: { fk: s.cashMovements.cashSessionId, parent: s.cashSessions } },
  { name: "Customers", table: s.customers },
  { name: "Loyalty ledger", table: s.loyaltyLedger, via: { fk: s.loyaltyLedger.customerId, parent: s.customers } },
  { name: "Feedback", table: s.feedback },
  { name: "Categories", table: s.categories },
  { name: "Products", table: s.products },
  { name: "Product variants", table: s.productVariants, via: { fk: s.productVariants.productId, parent: s.products } },
  { name: "Ingredients", table: s.ingredients },
  { name: "Stock levels", table: s.stockLevels, via: { fk: s.stockLevels.ingredientId, parent: s.ingredients } },
  { name: "Stock movements", table: s.stockMovements },
  { name: "Expenses", table: s.expenses },
  { name: "Expense categories", table: s.expenseCategories },
  { name: "Suppliers", table: s.suppliers },
  { name: "Purchase orders", table: s.purchaseOrders },
  { name: "Purchase order lines", table: s.purchaseOrderLines, via: { fk: s.purchaseOrderLines.purchaseOrderId, parent: s.purchaseOrders } },
  { name: "Goods receipts", table: s.goodsReceipts },
  { name: "Purchase invoices", table: s.purchaseInvoices },
  { name: "Supplier payments", table: s.supplierPayments },
  { name: "Settlements", table: s.settlements },
  { name: "Staff", table: s.users },
  { name: "Staff profiles", table: s.staffProfiles, via: { fk: s.staffProfiles.userId, parent: s.users } },
  { name: "Shifts", table: s.shiftSchedules },
  { name: "Attendance", table: s.attendance },
  { name: "Coupons", table: s.coupons },
  { name: "Events", table: s.events },
  { name: "Event bookings", table: s.eventBookings },
  { name: "Checklist runs", table: s.checklistRuns },
  { name: "Locations", table: s.locations },
  { name: "Trucks", table: s.trucks },
];

/** Password/PIN hashes, MFA secrets, public tracking tokens and encrypted blobs never leave the app. */
export const SENSITIVE = /hash|secret|token|encrypted/i;
const SHEETS_CELL_LIMIT = 50_000;

/** Spreadsheet-safe cell. Text starting with = + - @ is prefixed with ' so Sheets never runs it as a formula. */
export function toCell(v: unknown): string | number | boolean {
  if (v === null || v === undefined) return "";
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "bigint") return Number(v);
  const text = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return safe.length > SHEETS_CELL_LIMIT ? safe.slice(0, SHEETS_CELL_LIMIT) : safe;
}

async function moduleTab(db: Db, businessId: string, m: Module): Promise<Tab> {
  const cols = Object.fromEntries(Object.entries(getTableColumns(m.table)).filter(([k]) => !SENSITIVE.test(k)));
  const headers = Object.keys(cols);
  let rows: Record<string, unknown>[];
  if (m.via) {
    const joined = await db
      .select({ row: cols })
      .from(m.table)
      .innerJoin(m.via.parent, eq(m.via.fk, m.via.parent.id))
      .where(eq(m.via.parent.businessId, businessId));
    rows = joined.map((j) => j.row as Record<string, unknown>);
  } else {
    rows = await db
      .select(cols)
      .from(m.table)
      .where(eq((getTableColumns(m.table) as Record<string, PgColumn>).businessId, businessId));
  }
  return { name: m.name, headers, rows: rows.map((r) => headers.map((h) => toCell(r[h]))) };
}

/** Full snapshot of every module, one tab each. ponytail: full rewrite per sync; switch to incremental appends if a tab nears Sheets' 10M-cell cap. */
export async function buildSheetsSnapshot(db: Db, businessId: string): Promise<Tab[]> {
  const tabs: Tab[] = [];
  for (const m of SHEET_MODULES) tabs.push(await moduleTab(db, businessId, m));
  const syncedAt = new Date().toISOString();
  tabs.unshift({
    name: "Backup info",
    headers: ["Module", "Rows", "Synced at"],
    rows: tabs.map((t) => [t.name, t.rows.length, syncedAt]),
  });
  return tabs;
}

function checkCreds(creds: Creds): { url: URL; secret: string } {
  let url: URL;
  try {
    url = new URL(String(creds.webAppUrl ?? "").trim());
  } catch {
    throw new Error("Enter the Apps Script Web app URL (it ends in /exec).");
  }
  if (url.protocol !== "https:" || url.hostname !== "script.google.com" || !url.pathname.endsWith("/exec")) {
    throw new Error("The URL must be an Apps Script Web app URL: https://script.google.com/macros/s/…/exec");
  }
  const secret = String(creds.secret ?? "").trim();
  if (secret.length < 12) throw new Error("The shared secret must be at least 12 characters.");
  return { url, secret };
}

/** POSTs to the Apps Script Web app. Google answers with a redirect to the script output, which fetch follows. */
async function postToSheet(creds: Creds, body: Record<string, unknown>): Promise<{ spreadsheet?: string; written?: Record<string, number> }> {
  const { url, secret } = checkCreds(creds);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, secret }),
    signal: AbortSignal.timeout(120_000),
  });
  const text = await res.text();
  let data: { ok?: boolean; error?: string; spreadsheet?: string; written?: Record<string, number> };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      `Google returned HTTP ${res.status} without a script reply. Check the deployment is a Web app with access set to "Anyone".`,
    );
  }
  if (!res.ok || !data.ok) throw new Error(data.error ?? `Google returned HTTP ${res.status}.`);
  return data;
}

export const googleSheetsAdapter: ProviderAdapter = {
  id: SHEETS_PROVIDER,
  name: "Google Sheets Backup",
  kind: "backup",
  syncEveryMinutes: SHEETS_SYNC_MINUTES,
  implementedCapabilities: ["data_backup"],
  requirements: [
    "A Google Sheets file you own (create a blank one for the backup).",
    "In the sheet: Extensions → Apps Script, paste the script from “Copy Apps Script”, and change its SECRET.",
    "Deploy → New deployment → Web app, execute as Me, access Anyone. Copy the /exec URL here.",
    `Every module gets its own tab, rewritten automatically every ${SHEETS_SYNC_MINUTES === 60 ? "hour" : `${SHEETS_SYNC_MINUTES} minutes`} and on “Sync now”.`,
  ],
  credentialFields: [
    { key: "webAppUrl", label: "Apps Script Web app URL", secret: false, help: "https://script.google.com/macros/s/…/exec" },
    { key: "secret", label: "Shared secret", secret: true, help: "The same phrase you set as SECRET in the Apps Script (12+ characters)." },
  ],
  docsNote:
    "A one-way backup: the POS writes a full copy of orders, payments, customers, stock, expenses, purchasing and staff into your spreadsheet. Editing the sheet does not change the POS. Passwords, PINs and other secrets are never sent.",
  async verifyConnection(creds) {
    try {
      const r = await postToSheet(creds, { action: "ping" });
      return { ok: true, detail: `Connected to “${r.spreadsheet ?? "spreadsheet"}”.`, capabilities: ["data_backup"] };
    } catch (err) {
      return { ok: false, detail: err instanceof Error ? err.message : String(err), capabilities: [] };
    }
  },
  async publishPrices(_db, _b, items) {
    return items.map((i) => ({ batchItemId: i.batchItemId, status: "unsupported" as const, detail: "Google Sheets is a backup target, not a sales channel." }));
  },
};

/** Pushes one snapshot for a business and records the outcome on the connection and in the integration log. */
export async function syncSheetsBackup(db: Db, businessId: string) {
  const [conn] = await db
    .select()
    .from(s.providerConnections)
    .where(and(eq(s.providerConnections.businessId, businessId), eq(s.providerConnections.provider, SHEETS_PROVIDER)));
  if (!conn?.encryptedCredentials || conn.status === "disconnected") {
    throw new Error("Connect Google Sheets first.");
  }
  const start = Date.now();
  try {
    const creds = JSON.parse(decryptSecret(conn.encryptedCredentials)) as Creds;
    const sheets = await buildSheetsSnapshot(db, businessId);
    await postToSheet(creds, { action: "backup", sheets });
    const rows = sheets.slice(1).reduce((n, t) => n + t.rows.length, 0);
    const detail = `Wrote ${rows} rows across ${sheets.length - 1} module tabs.`;
    await db
      .update(s.providerConnections)
      .set({ status: "connected", lastSyncAt: new Date(), lastError: null, lastErrorAt: null, consecutiveErrors: 0 })
      .where(eq(s.providerConnections.id, conn.id));
    await db.insert(s.integrationLogs).values({ businessId, provider: SHEETS_PROVIDER, operation: "sheets_backup", outcome: "success", detail, durationMs: Date.now() - start });
    return { ok: true as const, detail };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    await db
      .update(s.providerConnections)
      .set({ status: "error", lastError: detail, lastErrorAt: new Date(), consecutiveErrors: conn.consecutiveErrors + 1 })
      .where(eq(s.providerConnections.id, conn.id));
    await db.insert(s.integrationLogs).values({ businessId, provider: SHEETS_PROVIDER, operation: "sheets_backup", outcome: "failure", detail, durationMs: Date.now() - start });
    return { ok: false as const, detail };
  }
}

let running = false;

/** Syncs every business whose sheet backup is connected and older than the sync interval. Overlapping calls are skipped. */
export async function syncDueSheetBackups(db: Db) {
  if (running) return { due: 0, synced: 0, skipped: true };
  running = true;
  try {
    return await syncDue(db);
  } finally {
    running = false;
  }
}

async function syncDue(db: Db) {
  const cutoff = new Date(Date.now() - SHEETS_SYNC_MINUTES * 60_000);
  const retryAfterError = new Date(Date.now() - 15 * 60_000);
  const due = await db
    .select({ businessId: s.providerConnections.businessId })
    .from(s.providerConnections)
    .where(
      and(
        eq(s.providerConnections.provider, SHEETS_PROVIDER),
        or(eq(s.providerConnections.status, "connected"), eq(s.providerConnections.status, "error")),
        or(isNull(s.providerConnections.lastSyncAt), lt(s.providerConnections.lastSyncAt, cutoff)),
        // A failing sheet is retried every 15 minutes, not on every 5-minute check.
        or(isNull(s.providerConnections.lastErrorAt), lt(s.providerConnections.lastErrorAt, retryAfterError)),
      ),
    );
  let synced = 0;
  for (const d of due) if ((await syncSheetsBackup(db, d.businessId)).ok) synced++;
  return { due: due.length, synced };
}
