// Pure model for database table column summaries (the footer row under table
// views). Config shape: `summaries: { [columnKey]: aggregationId }`.
import { propTypeForColumn } from "./properties-model.js";

export const SUMMARY_AGGREGATIONS = [
  { id: "filled", label: "Count filled", shortLabel: "Filled" },
  { id: "empty", label: "Count empty", shortLabel: "Empty" },
  { id: "unique", label: "Count unique", shortLabel: "Unique" },
  { id: "sum", label: "Sum", shortLabel: "Sum" },
  { id: "avg", label: "Average", shortLabel: "Avg" },
  { id: "median", label: "Median", shortLabel: "Median" },
  { id: "min", label: "Min", shortLabel: "Min" },
  { id: "max", label: "Max", shortLabel: "Max" },
  { id: "most_common", label: "Most common", shortLabel: "Common" },
  { id: "checked", label: "Checked", shortLabel: "Checked" },
  { id: "unchecked", label: "Unchecked", shortLabel: "Unchecked" },
  { id: "percent_checked", label: "Percent checked", shortLabel: "% checked" },
  { id: "earliest", label: "Earliest", shortLabel: "Earliest" },
  { id: "latest", label: "Latest", shortLabel: "Latest" },
  { id: "total_items", label: "Total items", shortLabel: "Items" },
  { id: "unique_items", label: "Unique items", shortLabel: "Unique items" },
];
const BY_ID = new Map(SUMMARY_AGGREGATIONS.map((a) => [a.id, a]));
const VALID_IDS = new Set(BY_ID.keys());
const NUMERIC_IDS = ["sum", "avg", "median", "min", "max"];
const DATE_TYPES = new Set(["date", "created_time", "last_edited_time"]);

/** Look up an aggregation definition by id, or null. */
export function summaryAggregation(id) {
  return BY_ID.get(String(id || "")) || null;
}

/** Normalize a stored summaries map ({columnKey: aggId}); invalid entries dropped. */
export function normalizeSummaries(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [rawKey, agg] of Object.entries(raw)) {
    if (typeof rawKey !== "string") continue;
    const key = rawKey.trim();
    if (!key || /^\d+$/.test(key)) continue;
    if (typeof agg !== "string" || !VALID_IDS.has(agg)) continue;
    out[key] = agg;
  }
  return out;
}

/** Aggregations offered for a column, in menu order; empty for buttons. */
export function summaryOptionsForColumn(def) {
  if (!def) return [];
  const ptype = propTypeForColumn(def);
  if (ptype === "button") return [];
  const pick = (ids) => ids.map((id) => BY_ID.get(id)).filter(Boolean);
  const general = ["filled", "empty", "unique"];
  if (ptype === "number") return pick([...NUMERIC_IDS, ...general]);
  if (ptype === "formula" || ptype === "rollup") return pick([...NUMERIC_IDS, ...general]);
  if (ptype === "checkbox") return pick(["checked", "unchecked", "percent_checked"]);
  if (DATE_TYPES.has(ptype)) return pick(["earliest", "latest", ...general]);
  if (ptype === "select") return pick([...general, "most_common"]);
  if (ptype === "multi_select") return pick([...general, "total_items", "unique_items", "most_common"]);
  if (ptype === "files" || ptype === "relation") return pick([...general, "total_items"]);
  if (ptype === "title") return pick(general);
  return pick(general);
}

function cellValue(row, def) {
  if (!row || !def) return undefined;
  const label = def.label || def.key;
  return Object.prototype.hasOwnProperty.call(row, label) ? row[label] : row[def.key];
}

function isEmptyCell(value) {
  if (value === null || value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "string") return value.trim() === "";
  return false;
}

function canonical(value) {
  if (Array.isArray(value)) return JSON.stringify(value.map((x) => String(x)).sort());
  if (typeof value === "object" && value !== null) return JSON.stringify(value);
  return String(value);
}

function numericValues(rows, def) {
  const out = [];
  for (const row of rows) {
    const v = cellValue(row, def);
    if (isEmptyCell(v) || Array.isArray(v) || typeof v === "boolean") continue;
    const n = Number(v);
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

function dateKey(value) {
  const s = String(value ?? "");
  const slash = s.indexOf("/");
  return slash > 0 ? s.slice(0, slash) : s;
}

/** Compute one summary over rows for a column, or null when unsupported. */
export function computeColumnSummary(rows, def, aggId) {
  if (!def) return null;
  const agg = summaryAggregation(aggId);
  if (!agg) return null;
  const allowed = summaryOptionsForColumn(def);
  if (!allowed.some((o) => o.id === agg.id)) return null;
  const list = Array.isArray(rows) ? rows : [];
  const values = list.map((row) => cellValue(row, def));
  const nonEmpty = values.filter((v) => !isEmptyCell(v));
  const base = { agg: agg.id, label: agg.label, shortLabel: agg.shortLabel, rows: list.length, count: null };

  if (agg.id === "filled") return { ...base, value: nonEmpty.length };
  if (agg.id === "empty") return { ...base, value: list.length - nonEmpty.length };
  if (agg.id === "unique") {
    const set = new Set(nonEmpty.map(canonical));
    return { ...base, value: set.size };
  }
  if (NUMERIC_IDS.includes(agg.id)) {
    const nums = numericValues(list, def);
    if (!nums.length) return { ...base, value: null };
    if (agg.id === "sum") return { ...base, value: nums.reduce((a, b) => a + b, 0) };
    if (agg.id === "avg") return { ...base, value: nums.reduce((a, b) => a + b, 0) / nums.length };
    if (agg.id === "min") return { ...base, value: Math.min(...nums) };
    if (agg.id === "max") return { ...base, value: Math.max(...nums) };
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    return { ...base, value: median };
  }
  if (agg.id === "most_common") {
    const counts = new Map();
    for (const v of values) {
      if (isEmptyCell(v)) continue;
      const items = Array.isArray(v) ? v.filter((x) => !isEmptyCell(x)).map(String) : [canonical(v)];
      for (const item of items) counts.set(item, (counts.get(item) || 0) + 1);
    }
    let best = null;
    let bestCount = 0;
    for (const [item, n] of counts) {
      if (n > bestCount) { best = item; bestCount = n; }
    }
    return { ...base, value: best, count: best ? bestCount : null };
  }
  if (agg.id === "checked" || agg.id === "unchecked" || agg.id === "percent_checked") {
    const checked = values.filter((v) => v === true).length;
    if (agg.id === "checked") return { ...base, value: checked, count: checked };
    if (agg.id === "unchecked") return { ...base, value: list.length - checked, count: list.length - checked };
    return { ...base, value: list.length ? (checked / list.length) * 100 : null, count: checked };
  }
  if (agg.id === "earliest" || agg.id === "latest") {
    const dates = nonEmpty.map((v) => String(v));
    if (!dates.length) return { ...base, value: null };
    dates.sort((a, b) => dateKey(a).localeCompare(dateKey(b)));
    return { ...base, value: agg.id === "earliest" ? dates[0] : dates[dates.length - 1] };
  }
  if (agg.id === "total_items") {
    let total = 0;
    for (const v of values) {
      if (isEmptyCell(v)) continue;
      total += Array.isArray(v) ? v.filter((x) => !isEmptyCell(x)).length : 1;
    }
    return { ...base, value: total };
  }
  if (agg.id === "unique_items") {
    const set = new Set();
    for (const v of values) {
      if (isEmptyCell(v)) continue;
      if (Array.isArray(v)) for (const x of v) { if (!isEmptyCell(x)) set.add(String(x)); }
      else set.add(canonical(v));
    }
    return { ...base, value: set.size };
  }
  return null;
}
