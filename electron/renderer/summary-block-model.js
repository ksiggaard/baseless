// Pure model for page summary blocks and sparklines driven by database numeric
// or formula columns. Stored as a fenced ```summary code block (JSON config).
import { formatNumber } from "./number-format.js";

export const SUMMARY_AGGREGATIONS = [
  { id: "sum", label: "Sum" },
  { id: "avg", label: "Average" },
  { id: "min", label: "Minimum" },
  { id: "max", label: "Maximum" },
  { id: "count", label: "Count" },
  { id: "last", label: "Last value" },
  { id: "first", label: "First value" },
];
const AGG_IDS = new Set(SUMMARY_AGGREGATIONS.map((a) => a.id));
const KINDS = new Set(["metric", "sparkline"]);

function clone(v) {
  if (v === undefined) return undefined;
  try { return structuredClone(v); } catch { return JSON.parse(JSON.stringify(v)); }
}

export function isSummaryLang(lang) {
  const s = String(lang || "").trim().toLowerCase();
  return s === "summary" || s === "formula-summary";
}

export function defaultSummaryConfig(patch = {}) {
  return normalizeSummaryConfig({
    v: 1, kind: "metric", tableId: "", column: "", aggregation: "sum",
    title: "", prefix: "", suffix: "", decimals: null, color: "accent",
    ...patch,
  });
}

export function normalizeSummaryConfig(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = clone(r) || {};
  out.v = 1;
  out.kind = KINDS.has(r.kind) ? r.kind : "metric";
  out.tableId = typeof r.tableId === "string" ? r.tableId.trim() : "";
  out.column = typeof r.column === "string" ? r.column.trim() : "";
  out.aggregation = AGG_IDS.has(r.aggregation) ? r.aggregation : "sum";
  out.title = typeof r.title === "string" ? r.title.trim() : "";
  out.prefix = typeof r.prefix === "string" ? r.prefix : "";
  out.suffix = typeof r.suffix === "string" ? r.suffix : "";
  let decimals = null;
  if (r.decimals !== null && r.decimals !== undefined && r.decimals !== "") {
    const d = Number(r.decimals);
    if (Number.isInteger(d) && d >= 0 && d <= 6) decimals = d;
  }
  out.decimals = decimals;
  out.color = typeof r.color === "string" && r.color.trim() ? r.color.trim() : "accent";
  return out;
}

export function parseSummaryConfig(text) {
  const src = String(text ?? "").trim();
  if (!src) return { ok: true, config: defaultSummaryConfig() };
  let obj;
  try { obj = JSON.parse(src); } catch { return { ok: false, error: "Summary settings are not valid JSON." }; }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return { ok: false, error: "Summary settings must be a JSON object." };
  return { ok: true, config: normalizeSummaryConfig(obj) };
}

export function serializeSummaryConfig(config) {
  return JSON.stringify(normalizeSummaryConfig(config), null, 2);
}

function toNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value == null || value === "") return null;
  if (typeof value === "object") {
    if (value.text != null) return toNumber(value.text);
    if (value.value != null) return toNumber(value.value);
    return null;
  }
  const s = String(value).trim();
  if (!s) return null;
  const m = /^-?\d+(?:[.,]\d+)?/.exec(s.replace(/[\s,](?=\d{3}\b)/g, ".").replace(/^\$/, ""));
  if (!m) return null;
  const n = Number(m[0].replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function rowValue(row, def) {
  if (!row || !def) return null;
  const label = def.label || def.key;
  if (Object.prototype.hasOwnProperty.call(row, label)) return row[label];
  if (def.key && Object.prototype.hasOwnProperty.call(row, def.key)) return row[def.key];
  return null;
}

function aggregateNumbers(values, aggregation) {
  const list = Array.isArray(values) ? values : [];
  if (aggregation === "count") return list.length;
  if (!list.length) return null;
  if (aggregation === "sum") return list.reduce((a, b) => a + b, 0);
  if (aggregation === "avg") return list.reduce((a, b) => a + b, 0) / list.length;
  if (aggregation === "min") return Math.min(...list);
  if (aggregation === "max") return Math.max(...list);
  if (aggregation === "first") return list[0];
  if (aggregation === "last") return list[list.length - 1];
  return list.reduce((a, b) => a + b, 0);
}

export function buildSummaryData(configInput, table) {
  const cfg = normalizeSummaryConfig(configInput);
  if (!cfg.tableId) return { ok: false, error: "Choose a database in Formula summary settings." };
  if (!table || (table.id && table.id !== cfg.tableId)) return { ok: false, error: "Database not found." };
  const defs = Array.isArray(table.column_defs) ? table.column_defs : [];
  const def = defs.find((d) => d && d.key === cfg.column);
  if (!def) return { ok: false, error: "Choose a numeric or formula property in Formula summary settings." };
  const raw = (Array.isArray(table.rows) ? table.rows : []).map((r) => toNumber(rowValue(r, def))).filter((v) => v != null);
  const value = aggregateNumbers(raw, cfg.aggregation);
  const fmt = {
    decimals: cfg.decimals,
    thousands: true,
    style: "plain",
    prefix: cfg.prefix,
    suffix: cfg.suffix,
    max: null,
    rules: [],
  };
  const display = value == null ? "—" : formatNumber(value, fmt);
  return {
    ok: true,
    config: cfg,
    value,
    display,
    series: raw,
    min: raw.length ? Math.min(...raw) : null,
    max: raw.length ? Math.max(...raw) : null,
    count: raw.length,
    columnLabel: def.label || def.key,
    tableName: table.name || table.title || cfg.tableId,
  };
}
