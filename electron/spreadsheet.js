// Spreadsheet import/export for databases (.xlsx and .ods) via SheetJS.
// Node-only module (Electron main process + tests); no Electron imports.
import { readFileSync, writeFileSync } from "node:fs";
import { extname } from "node:path";
import XLSX from "xlsx";

function cleanCell(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const iso = value.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso.slice(0, 16).replace("T", " ");
  }
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "object") {
    if (typeof value.text === "string") return value.text;
    if (typeof value.result !== "undefined") return cleanCell(value.result);
    return JSON.stringify(value);
  }
  return String(value);
}

function sheetRows(wb, name) {
  const ws = wb.Sheets[name];
  if (!ws) return [];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
  return rows.map((row) => (Array.isArray(row) ? row.map(cleanCell) : []));
}

/** Parse a workbook buffer (xlsx/xls/ods) into plain, JSON-safe sheet rows. */
export function parseSpreadsheetBuffer(buffer) {
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sheets = (wb.SheetNames || []).map((name) => ({ name: String(name), rows: sheetRows(wb, name) }));
  return { sheets };
}

export function readSpreadsheetFile(filePath) {
  const format = extname(String(filePath || "")).toLowerCase().replace(/^\./, "");
  const parsed = parseSpreadsheetBuffer(readFileSync(filePath));
  return { format, ...parsed };
}

function safeSheetName(name, used) {
  let base = String(name || "Sheet").replace(/[\[\]:*?/\\]/g, " ").trim().slice(0, 31) || "Sheet";
  let candidate = base;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${n++})`;
    candidate = `${base.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

/** Write a workbook with one or more sheets to an .xlsx or .ods file. */
export function writeSpreadsheetFile(filePath, { format = "", sheets = [] } = {}) {
  const ext = extname(String(filePath || "")).toLowerCase().replace(/^\./, "");
  const wanted = String(format || "").toLowerCase();
  const bookType = wanted === "ods" || ext === "ods" ? "ods" : "xlsx";
  const wb = XLSX.utils.book_new();
  const used = new Set();
  const list = Array.isArray(sheets) && sheets.length ? sheets : [{ name: "Sheet1", rows: [] }];
  for (const sheet of list) {
    const ws = XLSX.utils.aoa_to_sheet(Array.isArray(sheet.rows) ? sheet.rows : []);
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName(sheet.name, used));
  }
  const out = XLSX.write(wb, { type: "buffer", bookType });
  writeFileSync(filePath, out);
  return { ok: true, path: filePath, format: bookType };
}
