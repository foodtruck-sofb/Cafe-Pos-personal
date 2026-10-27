import type { Db } from "./db/create";
import { syncDueSheetBackups } from "./services/integrations/google-sheets";

/** Pushes the Google Sheets backup on a timer in this process (the cron sweep at /api/jobs/run does the same). */
export function startSheetsBackupTimer(db: Db) {
  const g = globalThis as { __ftSheetsTimer?: ReturnType<typeof setInterval> };
  if (g.__ftSheetsTimer || process.env.SHEETS_BACKUP_TIMER === "off") return;
  const tick = () => {
    syncDueSheetBackups(db)
      .then((r) => r.due && console.info(`[Sheets backup] automatic backup: ${r.synced}/${r.due} succeeded`))
      .catch((err) => console.warn("[Sheets backup] sync failed:", err instanceof Error ? err.message : String(err)));
  };
  // Check every 5 minutes whether a backup is due, so a restart never delays it by a whole interval.
  g.__ftSheetsTimer = setInterval(tick, 5 * 60_000);
  setTimeout(tick, 30_000); // catch up shortly after start
  console.info("[Sheets backup] automatic backup timer started");
}
