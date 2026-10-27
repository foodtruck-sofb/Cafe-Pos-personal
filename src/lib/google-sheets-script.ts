/**
 * Google Apps Script the owner pastes into their spreadsheet (Extensions → Apps Script) and deploys
 * as a Web app. The POS posts a full snapshot; the script rewrites one tab per module.
 */
export const GOOGLE_SHEETS_APPS_SCRIPT = `// Food truck POS → Google Sheets backup receiver
// 1. Change SECRET below to a long random phrase. Enter the same phrase in the POS.
// 2. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.
// 3. Copy the Web app URL (ends in /exec) into the POS.
const SECRET = "CHANGE-ME-TO-A-LONG-RANDOM-PHRASE";

function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  if (SECRET.trim() === "CHANGE-ME-TO-A-LONG-RANDOM-PHRASE") {
    return reply({ ok: false, error: "The live Apps Script still has the placeholder SECRET. Change it, save, then Deploy → Manage deployments → edit → Version: New version → Deploy." });
  }
  if (String(body.secret || "").trim() !== SECRET.trim()) {
    return reply({ ok: false, error: "Secret does not match the one in the Apps Script (" + SECRET.trim().length + " characters there, " + String(body.secret || "").trim().length + " sent)." });
  }
  const book = SpreadsheetApp.getActive();
  if (body.action === "ping") return reply({ ok: true, spreadsheet: book.getName() });

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const written = {};
    body.sheets.forEach(function (tab) {
      const sheet = book.getSheetByName(tab.name) || book.insertSheet(tab.name);
      sheet.clearContents();
      const values = [tab.headers].concat(tab.rows);
      if (tab.headers.length) sheet.getRange(1, 1, values.length, tab.headers.length).setValues(values);
      sheet.setFrozenRows(1);
      written[tab.name] = tab.rows.length;
    });
    return reply({ ok: true, spreadsheet: book.getName(), written: written });
  } finally {
    lock.releaseLock();
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
`;
