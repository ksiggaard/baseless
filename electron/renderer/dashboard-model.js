// Pure helpers for the Dashboard database layout: widget config
// normalization, widget list operations, live schema resolution and schema
// suggestions. Widgets store only column keys / aggregation ids / filters;
// every render resolves bindings against the current column_defs and rows.
import {
  CHART_AGGREGATION_IDS, CHART_AGGREGATIONS,
  normalizeChartConfig, buildChartData, aggregateChartValues,
} from "./chart-model.js";
import { applyFilter, filterIsEmpty, normalizeFilter, isTitleColumnDef } from "./filter-model.js";
import { propTypeForColumn } from "./properties-model.js";

export const DASHBOARD_WIDGET_KINDS = ["chart", "metric"];
export const DASHBOARD_MAX_WIDGETS = 64;

export const DASHBOARD_COLUMNS = [2, 3, 4];

function clone(v) {
  if (v === undefined) return undefined;
  try { return structuredClone(v); } catch { return JSON.parse(JSON.stringify(v)); }
}

function randHex(bytes = 4) {
  let out = "";
  try {
    if (globalThis.crypto?.getRandomValues) {
      const arr = new Uint8Array(bytes);
      globalThis.crypto.getRandomValues(arr);
      for (const b of arr) out += b.toString(16).padStart(2, "0");
      if (out) return out;
    }
  } catch { /* fall through */ }
  for (let i = 0; i < bytes; i++) out += Math.floor(Math.random() * 256).toString(16).padStart(2, "0");
  return out;
}

/** A fresh unique widget id (`W-<8 hex>`) not in `existingIds`. */
export function generateWidgetId(existingIds = new Set()) {
  const taken = existingIds instanceof Set
    ? existingIds
    : new Set(Array.isArray(existingIds) ? existingIds : []);
  for (let i = 0; i < 32; i++) {
    const id = `W-${randHex(4)}`;
    if (!taken.has(id)) return id;
  }
  return `W-${randHex(4)}`;
}

function normalizeSpan(rawSpan, kind) {
  if (rawSpan === "full") return "full";
  const n = Number(rawSpan);
  if (Number.isInteger(n) && n >= 1 && n <= 4) return n;
  return kind === "chart" ? 2 : 1;
}

function normalizeWidget(raw, existingIds) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const base = clone(raw) || {};
  const kind = typeof raw.kind === "string" && raw.kind.trim() ? raw.kind.trim() : "unknown";
  let id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id || existingIds.has(id)) id = generateWidgetId(existingIds);
  existingIds.add(id);

  if (kind !== "chart" && kind !== "metric") {
    // Unknown future kinds are preserved as-is; only ensure identity fields.
    const out = { ...base, id, kind };
    if (typeof raw.title === "string") out.title = raw.title.trim();
    return out;
  }

  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const span = normalizeSpan(raw.span, kind);
  const nf = normalizeFilter(raw.filter);
  const filter = filterIsEmpty(nf) ? null : nf;

  if (kind === "chart") {
    const cc = normalizeChartConfig({
      ...raw,
      palette: raw.palette == null || raw.palette === "" ? "theme" : raw.palette,
      tableId: "",
      title: "",
    });
    return {
      ...base,
      id,
      kind: "chart",
      title,
      span,
      filter,
      type: cc.type,
      x: cc.x,
      y: cc.y,
      value2: cc.value2,
      size: cc.size,
      aggregation: cc.aggregation,
      groupBy: cc.groupBy,
      palette: cc.palette,
      legend: cc.legend,
      legendPosition: cc.legendPosition,
      stacked: cc.stacked,
    };
  }

  const aggregation = CHART_AGGREGATION_IDS.includes(raw.aggregation) ? raw.aggregation : "count";
  const field = typeof raw.field === "string" ? raw.field.trim() : "";
  return {
    ...base,
    id,
    kind: "metric",
    title,
    span,
    filter,
    aggregation,
    field,
  };
}

export function normalizeDashboardConfig(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = clone(r) || {};
  out.v = 1;
  const cols = Number(r.columns);
  out.columns = Number.isInteger(cols) && cols >= 2 && cols <= 4 ? cols : 3;
  const ids = new Set();
  const widgets = Array.isArray(r.widgets)
    ? r.widgets.slice(0, DASHBOARD_MAX_WIDGETS).map((w) => normalizeWidget(w, ids)).filter(Boolean)
    : [];
  out.widgets = widgets;
  return out;
}

export function defaultDashboardConfig(patch = {}) {
  return normalizeDashboardConfig({ v: 1, columns: 3, widgets: [], ...(patch && typeof patch === "object" ? patch : {}) });
}

export function parseDashboardConfig(text) {
  const src = String(text ?? "").trim();
  if (!src) return { ok: true, config: defaultDashboardConfig() };
  let obj;
  try { obj = JSON.parse(src); } catch { return { ok: false, error: "Dashboard settings are not valid JSON." }; }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return { ok: false, error: "Dashboard settings must be a JSON object." };
  return { ok: true, config: normalizeDashboardConfig(obj) };
}

export function serializeDashboardConfig(config) {
  return JSON.stringify(normalizeDashboardConfig(config), null, 2);
}

export function createChartWidget(patch = {}) {
  const p = patch && typeof patch === "object" && !Array.isArray(patch) ? patch : {};
  return normalizeWidget({
    type: "bar",
    aggregation: "sum",
    palette: "theme",
    legend: true,
    legendPosition: "bottom",
    ...p,
    kind: "chart",
  }, new Set());
}

export function createMetricWidget(patch = {}) {
  const p = patch && typeof patch === "object" && !Array.isArray(patch) ? patch : {};
  return normalizeWidget({
    aggregation: "count",
    field: "",
    ...p,
    kind: "metric",
  }, new Set());
}

export function updateDashboardWidget(config, id, patch = {}) {
  const base = normalizeDashboardConfig(config);
  const idx = base.widgets.findIndex((w) => w.id === id);
  if (idx < 0) return base;
  const others = new Set(base.widgets.filter((_, i) => i !== idx).map((w) => w.id));
  const current = base.widgets[idx];
  const p = patch && typeof patch === "object" && !Array.isArray(patch) ? patch : {};
  const merged = {
    ...current,
    ...p,
    id: current.id,
    kind: p.kind && typeof p.kind === "string" ? p.kind : current.kind,
  };
  const widgets = base.widgets.slice();
  widgets[idx] = normalizeWidget(merged, others);
  return { ...base, widgets };
}

export function removeDashboardWidget(config, id) {
  const base = normalizeDashboardConfig(config);
  return { ...base, widgets: base.widgets.filter((w) => w.id !== id) };
}

export function moveDashboardWidget(config, id, delta) {
  const base = normalizeDashboardConfig(config);
  const from = base.widgets.findIndex((w) => w.id === id);
  if (from < 0) return base;
  const widgets = base.widgets.slice();
  const to = Math.max(0, Math.min(widgets.length - 1, from + Math.trunc(Number(delta) || 0)));
  if (to === from) return { ...base, widgets };
  const [moved] = widgets.splice(from, 1);
  widgets.splice(to, 0, moved);
  return { ...base, widgets };
}

export function duplicateDashboardWidget(config, id) {
  const base = normalizeDashboardConfig(config);
  const idx = base.widgets.findIndex((w) => w.id === id);
  if (idx < 0) return base;
  const original = base.widgets[idx];
  const taken = new Set(base.widgets.map((w) => w.id));
  const copy = clone(original);
  copy.id = generateWidgetId(taken);
  if (typeof copy.title === "string" && copy.title) copy.title = `${copy.title} copy`;
  const widgets = base.widgets.slice();
  widgets.splice(idx + 1, 0, normalizeWidget(copy, new Set(taken)));
  return { ...base, widgets };
}

/** Effective numeric span for a widget in a dashboard with `columns` columns. */
export function resolveWidgetSpan(widget, columns = 3) {
  const cols = Number.isInteger(Number(columns)) && Number(columns) >= 1 && Number(columns) <= 4 ? Number(columns) : 3;
  const kind = widget && widget.kind === "metric" ? "metric" : "chart";
  const raw = widget ? widget.span : undefined;
  if (raw === "full") return cols;
  const n = Number(raw);
  const span = Number.isInteger(n) && n >= 1 && n <= 4 ? n : (kind === "chart" ? 2 : 1);
  return Math.max(1, Math.min(cols, span));
}

function columnLabel(def) {
  return def ? String(def.label || def.key || "") : "";
}

function rowValue(row, def) {
  if (!row || !def) return null;
  const label = def.label || def.key;
  if (Object.prototype.hasOwnProperty.call(row, label)) return row[label];
  if (def.key && Object.prototype.hasOwnProperty.call(row, def.key)) return row[def.key];
  return null;
}

function toNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value == null || value === "") return null;
  const cleaned = String(value).trim().replace(/,/g, ".").replace(/[^0-9eE+.-]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function aggregateLabel(agg) {
  const hit = CHART_AGGREGATIONS.find((a) => a.id === agg);
  return hit ? hit.label : String(agg || "");
}

export function formatMetricValue(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(rounded);
}

function applyWidgetFilter(rows, filter, defs) {
  if (!filter || filterIsEmpty(filter)) return rows;
  return applyFilter(rows, filter, defs);
}

function resolveMetric(widget, table, defs, rows) {
  const defsByKey = new Map(defs.filter((d) => d && d.key).map((d) => [d.key, d]));
  const agg = CHART_AGGREGATION_IDS.includes(widget.aggregation) ? widget.aggregation : "count";
  if (agg === "count") {
    const filtered = applyWidgetFilter(rows, widget.filter, defs);
    const value = filtered.length;
    return {
      widget, status: "ok", missing: [], warnings: [],
      metric: { value, display: formatMetricValue(value), subtitle: "Count of rows", hint: "", rows: value },
    };
  }
  const key = typeof widget.field === "string" ? widget.field.trim() : "";
  if (!key) {
    return { widget, status: "needs-setup", missing: [], warnings: [], message: "Choose a value property." };
  }
  const def = defsByKey.get(key);
  if (!def) {
    return {
      widget, status: "needs-attention", missing: [{ role: "field", key }], warnings: [],
      message: `Missing field: ${key}`,
    };
  }
  const filtered = applyWidgetFilter(rows, widget.filter, defs);
  const subtitle = `${aggregateLabel(agg)} of ${columnLabel(def)}`;
  const nums = filtered.map((r) => toNumber(rowValue(r, def))).filter((v) => v != null);
  if (!filtered.length) {
    const message = "No rows match this view";
    return {
      widget, status: "empty", missing: [], warnings: [], message,
      metric: { value: null, display: "—", subtitle, hint: message, rows: 0 },
    };
  }
  if (!nums.length) {
    const message = "No numeric values";
    return {
      widget, status: "empty", missing: [], warnings: [], message,
      metric: { value: null, display: "—", subtitle, hint: message, rows: filtered.length },
    };
  }
  const value = aggregateChartValues(nums, agg);
  return {
    widget, status: "ok", missing: [], warnings: [],
    metric: { value, display: formatMetricValue(value), subtitle, hint: "", rows: filtered.length },
  };
}

function resolveChart(widget, table, defs, rows) {
  const tableId = table.id || table.table_id || "implicit";
  const cc = normalizeChartConfig({ ...widget, tableId, title: "" });
  const defsByKey = new Map(defs.filter((d) => d && d.key).map((d) => [d.key, d]));
  const titleDef = defs.find((d) => d && (d.key === "title" || d.key === "name"))
    || defs.find((d) => d && d.label === "Name") || null;
  const has = (key) => !!(key && defsByKey.has(key));
  const missing = [];
  const warnings = [];
  let setup = "";
  const xy = cc.type === "scatter" || cc.type === "bubble";

  if (xy) {
    if (!cc.x) setup = "Choose an X property.";
    else if (!has(cc.x)) missing.push({ role: "x", key: cc.x });
    if (!cc.y) setup = setup || "Choose a Y property.";
    else if (!has(cc.y)) missing.push({ role: "y", key: cc.y });
    if (cc.type === "bubble") {
      if (!cc.size) setup = setup || "Choose a Size property.";
      else if (!has(cc.size)) missing.push({ role: "size", key: cc.size });
    }
  } else {
    if (!cc.x) setup = "Choose a category property.";
    else if (!has(cc.x) && !titleDef) missing.push({ role: "x", key: cc.x });
    if (cc.type === "mixed") {
      const yOk = cc.y && has(cc.y);
      const v2Ok = cc.value2 && has(cc.value2);
      if (!cc.y && !cc.value2) setup = setup || "Choose a value property.";
      else {
        if (cc.y && !has(cc.y)) {
          if (v2Ok) warnings.push({ role: "y", key: cc.y });
          else missing.push({ role: "y", key: cc.y });
        }
        if (cc.value2 && !has(cc.value2)) {
          if (yOk) warnings.push({ role: "value2", key: cc.value2 });
          else missing.push({ role: "value2", key: cc.value2 });
        }
      }
    } else if (cc.aggregation !== "count") {
      if (!cc.y) setup = setup || "Choose a value property.";
      else if (!has(cc.y)) missing.push({ role: "y", key: cc.y });
    } else if (cc.y && !has(cc.y)) {
      warnings.push({ role: "y", key: cc.y });
    }
  }
  if (cc.groupBy && !has(cc.groupBy)) warnings.push({ role: "groupBy", key: cc.groupBy });
  if (!xy && cc.size && !has(cc.size)) warnings.push({ role: "size", key: cc.size });

  if (setup) {
    return { widget, status: "needs-setup", missing: [], warnings, message: setup };
  }
  if (missing.length) {
    const label = `Missing field${missing.length > 1 ? "s" : ""}: ${missing.map((m) => m.key).join(", ")}`;
    return { widget, status: "needs-attention", missing, warnings, message: label };
  }
  const data = buildChartData(cc, table);
  if (!data || !data.ok) {
    const message = (data && data.error) || "Could not build this chart.";
    const empty = /no rows|no numeric points/i.test(message);
    return { widget, status: empty ? "empty" : "needs-setup", missing: [], warnings, message };
  }
  return { widget, status: "ok", missing: [], warnings, chart: { model: data, config: cc } };
}

/** Resolve every widget of a dashboard against live column_defs and rows.
 *  Pure: never mutates the stored config. */
export function resolveDashboardWidgets(configInput, tableInput) {
  const config = normalizeDashboardConfig(configInput);
  const table = tableInput && typeof tableInput === "object" && !Array.isArray(tableInput) ? tableInput : {};
  const defs = Array.isArray(table.column_defs) ? table.column_defs : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  return config.widgets.map((widget) => {
    if (widget.kind === "chart") return resolveChart(widget, table, defs, rows);
    if (widget.kind === "metric") return resolveMetric(widget, table, defs, rows);
    return {
      widget, status: "unsupported", missing: [], warnings: [],
      message: `Unsupported widget type "${widget.kind}".`,
    };
  });
}

/** Derive a starter set of widgets from the current schema. Never mutates or
 *  saves anything; returned widgets are ordinary editable config objects. */
export function suggestDashboardWidgets(tableInput) {
  const table = tableInput && typeof tableInput === "object" && !Array.isArray(tableInput) ? tableInput : {};
  const defs = (Array.isArray(table.column_defs) ? table.column_defs : []).filter((d) => d && d.key);
  const used = new Set();
  const nextId = () => { const id = generateWidgetId(used); used.add(id); return id; };
  const label = (d) => columnLabel(d);
  const numeric = defs.filter((d) => propTypeForColumn(d) === "number");
  const select = defs.find((d) => !isTitleColumnDef(d) && ["select", "multi_select"].includes(propTypeForColumn(d)));
  const out = [];
  out.push(createMetricWidget({ id: nextId(), title: "Rows", aggregation: "count" }));
  if (numeric[0]) {
    out.push(createMetricWidget({
      id: nextId(), title: `Total ${label(numeric[0])}`, aggregation: "sum", field: numeric[0].key,
    }));
  }
  if (select) {
    out.push(createChartWidget({
      id: nextId(), title: `Rows by ${label(select)}`, type: "bar", x: select.key, aggregation: "count", groupBy: "",
    }));
  }
  if (numeric[0] && select) {
    out.push(createChartWidget({
      id: nextId(), title: `${label(numeric[0])} by ${label(select)}`, type: "bar",
      x: select.key, y: numeric[0].key, aggregation: "sum", groupBy: "",
    }));
  }
  return out;
}
