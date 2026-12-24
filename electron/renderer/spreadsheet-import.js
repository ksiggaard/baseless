// Pure spreadsheet import planning / export matrix model. No DOM or IPC.
import { columnKeyFor, columnSpecFor, propTypeForColumn, OPTION_COLORS } from "./properties-model.js";

export const SPREADSHEET_IMPORT_TYPES = [
  "text", "long_text", "number", "checkbox", "date", "select", "multi_select",
  "url", "email", "phone", "person",
];

export function cellString(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(cellString).join(", ");
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function isBlankCell(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function normalizeRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => (Array.isArray(row) ? row : []));
}

export function inferImportType(values) {
  const vals = (values || []).filter((v) => !isBlankCell(v));
  if (!vals.length) return "text";
  if (vals.every((v) => typeof v === "boolean")) return "checkbox";
  if (vals.every((v) => typeof v === "number" && Number.isFinite(v))) return "number";
  const strings = vals.every((v) => typeof v === "string") ? vals.map((v) => v.trim()) : [];
  if (strings.length && strings.every((s) => s !== "" && Number.isFinite(Number(s.replace(/,/g, ""))))) return "number";
  if (strings.length && strings.every((s) => /^(true|false|yes|no|y|n|1|0)$/i.test(s))) return "checkbox";
  if (strings.length && strings.every((s) => /^https?:\/\//i.test(s))) return "url";
  if (strings.length && strings.every((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))) return "email";
  if (strings.length && strings.every((s) => /^\d{4}-\d{2}-\d{2}/.test(s) && !Number.isNaN(Date.parse(s)))) return "date";
  if (vals.some((v) => String(v).includes("\n")) || (vals.every((v) => typeof v === "string") && vals.every((v) => v.length > 80))) return "long_text";
  return "text";
}

function matchExistingColumn(header, defs) {
  const wanted = String(header || "").trim().toLowerCase();
  if (!wanted) return null;
  return (defs || []).find((d) => {
    if (!d) return false;
    return String(d.label || "").trim().toLowerCase() === wanted || String(d.key || "").trim().toLowerCase() === wanted;
  }) || null;
}

function isTitleDef(def) {
  return !!def && (def.key === "title" || String(def.key || "").toLowerCase() === "title");
}

export function buildImportConfig(sheet, existingDefs = [], opts = {}) {
  const rows = normalizeRows(sheet?.rows);
  const defs = Array.isArray(existingDefs) ? existingDefs : [];
  const headerRow = Math.max(1, Number(opts.headerRow) || 1);
  const headerIdx = Math.min(Math.max(0, headerRow - 1), Math.max(0, rows.length - 1));
  const headerCells = rows[headerIdx] || [];
  const width = Math.max(1, ...rows.map((r) => r.length), headerCells.length);
  const dataRows = rows.slice(headerIdx + 1);
  const firstDataRow = Math.min(rows.length + 1, headerRow + 1);
  const lastDataRow = Math.max(headerRow, rows.length);
  const columns = [];
  for (let index = 0; index < width; index++) {
    const header = cellString(headerCells[index]).trim() || `Column ${index + 1}`;
    const values = dataRows.map((r) => r[index]);
    const existing = matchExistingColumn(header, defs);
    const hasData = rows.some((r) => !isBlankCell(r[index]));
    const include = !isBlankCell(headerCells[index]) || hasData;
    columns.push({
      index, header, include,
      type: existing ? propTypeForColumn(existing) : inferImportType(values),
      existingKey: existing ? existing.key : null,
      existingId: existing ? (existing.id || null) : null,
    });
  }
  let titleColumn = columns.findIndex((c) => {
    const def = defs.find((d) => d.key === c.existingKey);
    return isTitleDef(def) && c.include;
  });
  if (titleColumn < 0) titleColumn = columns.findIndex((c) => c.include && /^(title|name)$/i.test(c.header));
  const titleMode = titleColumn >= 0 ? "column" : "unique";
  const first = columns.find((c) => c.include) || columns[0];
  const second = columns.filter((c) => c.include)[1];
  const titlePattern = second ? `{${first?.header || "Column 1"}} {${second.header}}` : first ? `{${first.header}}` : "";
  return {
    headerRow, firstDataRow, lastDataRow,
    columns,
    titleMode,
    titleColumn: titleColumn >= 0 ? titleColumn : (first ? first.index : 0),
    titlePattern,
    idPrefix: "Page",
  };
}

function cleanHeader(raw, fallback) {
  const s = cellString(raw).trim();
  return s || fallback;
}

function makeDateValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 16);
  }
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    // Excel/serial date fallback (1899-12-30 epoch).
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(value * 86400000));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(value ?? "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
  if (m) return m[4] ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : `${m[1]}-${m[2]}-${m[3]}`;
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    const iso = new Date(parsed).toISOString();
    return /T00:00:00/.test(iso) ? iso.slice(0, 10) : iso.slice(0, 16);
  }
  return null;
}

/** Convert a raw spreadsheet cell to the stored value for a property type. */
export function convertCellValue(raw, type) {
  if (isBlankCell(raw)) return { value: type === "multi_select" || type === "person" ? [] : null, problem: null };
  if (type === "number") {
    if (typeof raw === "number" && Number.isFinite(raw)) return { value: raw, problem: null };
    if (typeof raw === "boolean") return { value: raw ? 1 : 0, problem: null };
    const cleaned = String(raw).replace(/,/g, "").trim();
    const n = Number(cleaned);
    if (cleaned !== "" && Number.isFinite(n)) return { value: n, problem: null };
    return { value: null, problem: `Not a number: ${cellString(raw)}` };
  }
  if (type === "checkbox") {
    if (typeof raw === "boolean") return { value: raw, problem: null };
    if (typeof raw === "number") {
      if (raw === 1 || raw === 0) return { value: raw === 1, problem: null };
      return { value: null, problem: `Not a checkbox value: ${raw}` };
    }
    const s = String(raw).trim().toLowerCase();
    if (["true", "yes", "y", "1", "x", "checked", "done"].includes(s)) return { value: true, problem: null };
    if (["false", "no", "n", "0", "unchecked", "open", "done?"].includes(s)) return { value: false, problem: null };
    return { value: null, problem: `Not a checkbox value: ${cellString(raw)}` };
  }
  if (type === "date") {
    const d = makeDateValue(raw);
    if (d) return { value: d, problem: null };
    return { value: null, problem: `Invalid date: ${cellString(raw)}` };
  }
  if (type === "multi_select" || type === "person") {
    const list = Array.isArray(raw) ? raw : String(raw).split(/[;,]/);
    const vals = list.map((x) => String(x).trim()).filter(Boolean);
    return { value: [...new Set(vals)], problem: null };
  }
  if (type === "select") return { value: String(raw instanceof Date ? cellString(raw) : raw).trim(), problem: null };
  return { value: String(raw), problem: null };
}

function titleValueFor(row, config, columns, titleCol, rowNumber) {
  const mode = config.titleMode || "unique";
  if (mode === "column") {
    const col = columns.find((c) => c.index === titleCol) || titleCol;
    const raw = col ? row[col.index] : null;
    const s = cellString(raw).trim();
    if (s) return s;
  } else if (mode === "concat") {
    const pattern = String(config.titlePattern ?? "");
    const byHeader = new Map(columns.map((c) => [String(c.header || "").trim().toLowerCase(), c]));
    const out = pattern.replace(/\{([^{}]+)\}/g, (_, name) => {
      const col = byHeader.get(String(name).trim().toLowerCase()) || columns[Number(name)];
      return col ? cellString(row[col.index]).trim() : "";
    }).replace(/\s+/g, " ").trim();
    if (out) return out;
  }
  const prefix = String(config.idPrefix || "Page").trim() || "Page";
  return `${prefix} ${rowNumber}`;
}

export function buildImportPlan(sheet, config, existingDefs = [], existingRows = []) {
  const rows = normalizeRows(sheet?.rows);
  const defs = Array.isArray(existingDefs) ? existingDefs : [];
  const headerRow = Math.max(1, Number(config?.headerRow) || 1);
  const headerIdx = Math.min(Math.max(0, headerRow - 1), Math.max(0, rows.length - 1));
  const headerCells = rows[headerIdx] || [];
  const firstDataRow = Math.max(1, Number(config?.firstDataRow) || headerRow + 1);
  const lastDataRow = Math.max(firstDataRow - 1, Math.min(rows.length, Number(config?.lastDataRow) || rows.length));
  const firstIdx = Math.max(0, firstDataRow - 1);
  const lastIdx = Math.min(rows.length - 1, lastDataRow - 1);
  const titleDef = defs.find(isTitleDef);
  const titleKey = titleDef?.key || "title";
  const warnings = [];
  const usedKeys = defs.map((d) => String(d.key || "")).filter(Boolean);
  const selected = (config?.columns || []).filter((c) => c && c.include !== false);
  const titleCol = selected.find((c) => Number(c.index) === Number(config?.titleColumn));
  const mapped = [];
  const seenHeaders = new Map();

  for (const c of selected) {
    const index = Number(c.index) || 0;
    const header = cleanHeader(c.header, cleanHeader(headerCells[index], `Column ${index + 1}`));
    const lower = header.toLowerCase();
    if (seenHeaders.has(lower)) {
      warnings.push({ row: null, column: header, message: `Duplicate column header "${header}"` });
    } else seenHeaders.set(lower, index);
    const existing = matchExistingColumn(header, defs);
    if ((config?.titleMode || "unique") === "column" && titleCol && index === Number(titleCol.index)) {
      mapped.push({ index, header, action: "title", targetKey: titleKey, targetLabel: titleDef?.label || "Title", type: "text", label: titleDef?.label || header });
      continue;
    }
    if (existing && isTitleDef(existing)) {
      mapped.push({ index, header, action: "title", targetKey: existing.key, targetLabel: existing.label || "Title", type: "text", label: existing.label || header });
      continue;
    }
    if (existing) {
      const effectiveType = propTypeForColumn(existing);
      if (c.type && c.type !== effectiveType) {
        warnings.push({
          row: null, column: header,
          message: `Column "${header}" already exists as ${effectiveType}; importing with the existing type (requested ${c.type}).`,
        });
      }
      mapped.push({
        index, header, action: "existing", targetKey: existing.key,
        targetLabel: existing.label || existing.key, label: existing.label || header,
        field_type: existing.field_type || "scalar", type: effectiveType,
        existingId: existing.id || null, config: existing.config || null,
      });
    } else {
      const key = columnKeyFor(header, usedKeys);
      usedKeys.push(key);
      const type = SPREADSHEET_IMPORT_TYPES.includes(c.type) ? c.type : "text";
      const spec = columnSpecFor(type);
      const cfg = spec.config ? JSON.parse(JSON.stringify(spec.config)) : null;
      mapped.push({
        index, header, action: "new", targetKey: key, targetLabel: header,
        key, label: header, field_type: spec.field_type, type, config: cfg,
      });
    }
  }

  const titleByKey = new Map();
  for (const d of defs) {
    if (!d) continue;
    titleByKey.set(d.label || d.key, d.key);
  }
  const existingTitleSet = new Set();
  for (const r of Array.isArray(existingRows) ? existingRows : []) {
    if (!r || typeof r !== "object") continue;
    const raw = titleByKey.has(titleDef?.label) ? r[titleDef.label] : r[titleKey];
    const s = cellString(raw).trim();
    if (s) existingTitleSet.add(s);
  }

  const outRows = [];
  const titleCounts = new Map();
  for (let i = firstIdx; i <= lastIdx && i < rows.length; i++) {
    const row = rows[i] || [];
    const selectedCols = mapped.map((m) => selected.find((c) => Number(c.index) === m.index) || m);
    if (!selectedCols.some((c) => !isBlankCell(row[Number(c.index)]))) continue;
    const rowNumber = outRows.length + 1;
    const sheetRow = i + 1;
    let title = titleValueFor(row, config || {}, selected, titleCol?.index, rowNumber);
    if (!title) title = `${String(config?.idPrefix || "Page").trim() || "Page"} ${rowNumber}`;
    const fields = {};
    for (const m of mapped) {
      if (m.action === "title") continue;
      const raw = row[m.index];
      if (isBlankCell(raw)) continue;
      const conv = convertCellValue(raw, m.type);
      if (conv.problem) {
        warnings.push({ row: sheetRow, column: m.header, message: conv.problem });
        continue;
      }
      if (conv.value !== null && conv.value !== undefined) fields[m.targetKey] = conv.value;
    }
    fields[titleKey] = title;
    const count = (titleCounts.get(title) || 0) + 1;
    titleCounts.set(title, count);
    if (count > 1) warnings.push({ row: sheetRow, column: titleDef?.label || "Title", message: `Duplicate title "${title}" in the imported pages` });
    if (existingTitleSet.has(title)) warnings.push({ row: sheetRow, column: titleDef?.label || "Title", message: `Title "${title}" already exists in this database` });
    outRows.push({ rowNumber, sheetRow, title, fields });
  }

  // Select/multi-select columns get their options from the imported values.
  for (const m of mapped) {
    if (m.action !== "new") continue;
    if (m.type !== "select" && m.type !== "multi_select") continue;
    const names = [];
    const seen = new Set();
    for (const r of outRows) {
      const v = r.fields[m.targetKey];
      const list = Array.isArray(v) ? v : (v == null || v === "" ? [] : [String(v)]);
      for (const x of list) {
        const s = String(x);
        if (s && !seen.has(s)) { seen.add(s); names.push(s); }
      }
    }
    m.config = { ...(m.config || {}), options: names.map((name, i) => ({ name, color: OPTION_COLORS[i % OPTION_COLORS.length] })) };
  }

  return {
    sheetName: sheet?.name || "Sheet",
    columns: mapped,
    rows: outRows,
    warnings,
    summary: {
      newColumns: mapped.filter((c) => c.action === "new").length,
      existingColumns: mapped.filter((c) => c.action === "existing").length,
      titleColumn: mapped.find((c) => c.action === "title")?.header || null,
      rowCount: outRows.length,
      warningCount: warnings.length,
    },
  };
}

function exportCell(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map((x) => (x === null || x === undefined ? "" : typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return value;
}

/** Header + data rows for exporting a database table (from the full `table` response). */
export function buildExportMatrix(tableData) {
  const defs = Array.isArray(tableData?.column_defs) ? tableData.column_defs : [];
  const header = defs.map((d) => d.label || d.key || "");
  const body = (Array.isArray(tableData?.rows) ? tableData.rows : []).map((row) => defs.map((d) => {
    const label = d.label || d.key;
    const v = row && Object.prototype.hasOwnProperty.call(row, label) ? row[label] : row?.[d.key];
    return exportCell(v);
  }));
  return [header, ...body];
}
