// Pure helpers for database-backed chart blocks stored as fenced `chart` code
// blocks. Builds normalized config, aggregates table rows and prepares series.
import { applyFilter, filterIsEmpty, normalizeFilter } from "./filter-model.js";

export const CHART_TYPES = [
  { id: "bar", label: "Bar" },
  { id: "line", label: "Line" },
  { id: "stacked", label: "Stacked bar" },
  { id: "pie", label: "Pie" },
  { id: "donut", label: "Donut" },
  { id: "radar", label: "Radar" },
  { id: "scatter", label: "Scatter" },
  { id: "bubble", label: "Bubble" },
  { id: "mixed", label: "Mixed (bar + line)" },
];
export const CHART_TYPE_IDS = CHART_TYPES.map((t) => t.id);

export const CHART_AGGREGATIONS = [
  { id: "sum", label: "Sum" },
  { id: "avg", label: "Average" },
  { id: "median", label: "Median" },
  { id: "count", label: "Count" },
  { id: "min", label: "Minimum" },
  { id: "max", label: "Maximum" },
];
export const CHART_AGGREGATION_IDS = CHART_AGGREGATIONS.map((a) => a.id);

export const CHART_LEGEND_POSITIONS = ["top", "right", "bottom", "left"];

export const CHART_PALETTES = {
  default: { name: "Default", colors: ["#5b8def", "#4fb286", "#e6a23c", "#c07be0", "#e05d6f", "#3fb7c8", "#d9c04b", "#9d7b5b"] },
  warm: { name: "Warm", colors: ["#e4572e", "#f2a541", "#f6d55c", "#c44536", "#9d4edd", "#ff7b9c", "#b5651d", "#f28482"] },
  cool: { name: "Cool", colors: ["#1b6ca8", "#2a9d8f", "#6c5ce7", "#00b4d8", "#457b9d", "#48cae4", "#5e60ce", "#52b788"] },
  pastel: { name: "Pastel", colors: ["#8fb8ff", "#9be0c1", "#ffd08a", "#dfb7f2", "#f6a7b7", "#9ee1e6", "#f2e394", "#cbb8a9"] },
  colorblind: { name: "Color-blind friendly", colors: ["#0072b2", "#009e73", "#e69f00", "#cc79a7", "#56b4e9", "#d55e00", "#f0e442", "#999999"] },
  mono: { name: "Monochrome", colors: ["#4d5666", "#6b7588", "#8c96a8", "#b0b8c6", "#374151", "#596579", "#7e8a9c", "#a2acbb"] },
  theme: { name: "Theme-based", colors: ["#6f8cff", "#8fe39a", "#ffb86b", "#c9a3ff", "#ff7b7b", "#7fe3ef", "#ffe57a", "#c3c7d3"] },
};

export function isChartLang(lang) {
  return String(lang || "").trim().toLowerCase() === "chart";
}

export function defaultChartConfig(patch = {}) {
  return normalizeChartConfig({
    v: 1,
    type: "bar",
    tableId: "",
    x: "",
    y: "",
    value2: "",
    size: "",
    aggregation: "sum",
    groupBy: "",
    filter: null,
    palette: "default",
    legend: true,
    legendPosition: "bottom",
    stacked: false,
    title: "",
    ...patch,
  });
}

export function normalizeChartConfig(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const type = CHART_TYPE_IDS.includes(r.type) ? r.type : "bar";
  const aggregation = CHART_AGGREGATION_IDS.includes(r.aggregation) ? r.aggregation : "sum";
  const palette = Object.prototype.hasOwnProperty.call(CHART_PALETTES, r.palette) ? r.palette : "default";
  const legendPosition = CHART_LEGEND_POSITIONS.includes(r.legendPosition) ? r.legendPosition : "bottom";
  let filter = null;
  if (r.filter && typeof r.filter === "object") {
    const nf = normalizeFilter(r.filter);
    if (nf && !filterIsEmpty(nf)) filter = nf;
  }
  return {
    v: 1,
    type,
    tableId: typeof r.tableId === "string" ? r.tableId.trim() : "",
    x: typeof r.x === "string" ? r.x.trim() : "",
    y: typeof r.y === "string" ? r.y.trim() : "",
    value2: typeof r.value2 === "string" ? r.value2.trim() : "",
    size: typeof r.size === "string" ? r.size.trim() : "",
    aggregation,
    groupBy: typeof r.groupBy === "string" ? r.groupBy.trim() : "",
    filter,
    palette,
    legend: r.legend !== false,
    legendPosition,
    stacked: r.stacked === true || type === "stacked",
    title: typeof r.title === "string" ? r.title.trim() : "",
  };
}

export function parseChartConfig(text) {
  const src = String(text ?? "").trim();
  if (!src) return { ok: true, config: defaultChartConfig() };
  let obj;
  try { obj = JSON.parse(src); } catch { return { ok: false, error: "Chart settings are not valid JSON." }; }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return { ok: false, error: "Chart settings must be a JSON object." };
  return { ok: true, config: normalizeChartConfig(obj) };
}

export function serializeChartConfig(config) {
  return JSON.stringify(normalizeChartConfig(config), null, 2);
}

export function chartPaletteColors(name, themeColors = null) {
  if (name === "theme" && Array.isArray(themeColors) && themeColors.length) return themeColors;
  const colors = CHART_PALETTES[name]?.colors || CHART_PALETTES.default.colors;
  return colors.slice();
}

function toNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value == null || value === "") return null;
  const cleaned = String(value).trim().replace(/,/g, ".").replace(/[^0-9eE+.-]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function aggregateChartValues(values, aggregation = "sum") {
  const list = Array.isArray(values) ? values : [];
  if (aggregation === "count") return list.length;
  const nums = list.map(toNumber).filter((v) => v != null);
  if (!nums.length) return 0;
  if (aggregation === "avg") return nums.reduce((a, b) => a + b, 0) / nums.length;
  if (aggregation === "median") {
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }
  if (aggregation === "min") return Math.min(...nums);
  if (aggregation === "max") return Math.max(...nums);
  return nums.reduce((a, b) => a + b, 0);
}

function labelOf(def) {
  return def ? String(def.label || def.key || "") : "";
}

function rowValue(row, def) {
  if (!row || !def) return null;
  const label = def.label || def.key;
  if (Object.prototype.hasOwnProperty.call(row, label)) return row[label];
  if (def.key && Object.prototype.hasOwnProperty.call(row, def.key)) return row[def.key];
  return null;
}

function categoryOf(value) {
  if (Array.isArray(value)) return value.length ? value.map(String).join(", ") : "No value";
  if (value == null || value === "") return "No value";
  return String(value);
}

/** Build chart-ready series from a table (column_defs + rows). */
export function buildChartData(configInput, table) {
  const config = normalizeChartConfig(configInput);
  if (!config.tableId) return { ok: false, error: "Choose a database in Chart settings." };
  if (!table || typeof table !== "object") return { ok: false, error: "Database not found." };
  const defs = Array.isArray(table.column_defs) ? table.column_defs : [];
  const byKey = new Map(defs.map((d) => [d && d.key, d]));
  const titleDef = defs.find((d) => d && (d.key === "title" || d.key === "name")) || defs.find((d) => d && d.label === "Name") || null;
  const xDef = byKey.get(config.x) || titleDef || null;
  const yDef = byKey.get(config.y) || null;
  const value2Def = byKey.get(config.value2) || null;
  const sizeDef = byKey.get(config.size) || null;
  const groupDef = byKey.get(config.groupBy) || null;
  let rows = Array.isArray(table.rows) ? table.rows.slice() : [];
  if (config.filter && !filterIsEmpty(config.filter)) rows = applyFilter(rows, config.filter, defs);

  if (config.type === "scatter" || config.type === "bubble") {
    if (!xDef || !yDef) return { ok: false, error: "Scatter and bubble charts need X and Y properties." };
    if (config.type === "bubble" && !sizeDef) return { ok: false, error: "Bubble charts need a Size property." };
    const groups = new Map();
    for (const row of rows) {
      const x = toNumber(rowValue(row, xDef));
      const y = toNumber(rowValue(row, yDef));
      if (x == null || y == null) continue;
      const gkey = groupDef ? categoryOf(rowValue(row, groupDef)) : (yDef.label || yDef.key || "Points");
      if (!groups.has(gkey)) groups.set(gkey, []);
      groups.get(gkey).push({
        x, y,
        size: sizeDef ? Math.max(0, toNumber(rowValue(row, sizeDef)) || 0) : 1,
        label: xDef ? categoryOf(rowValue(row, xDef)) : "",
      });
    }
    if (!groups.size) return { ok: false, error: "No numeric points match this chart." };
    const series = [...groups.entries()].map(([name, points]) => ({ name, points }));
    return { ok: true, kind: "xy", type: config.type, categories: [], series, config, xLabel: xDef.label || xDef.key, yLabel: yDef.label || yDef.key };
  }

  if (!xDef) return { ok: false, error: "Choose a category property." };
  if (!yDef && config.aggregation !== "count" && config.type !== "mixed") return { ok: false, error: "Choose a value property." };
  if (config.type === "mixed" && !value2Def && !yDef) return { ok: false, error: "Choose a value property." };

  const categories = [];
  const catIndex = new Map();
  const catRows = new Map();
  for (const row of rows) {
    const cat = categoryOf(rowValue(row, xDef));
    if (!catIndex.has(cat)) { catIndex.set(cat, categories.length); categories.push(cat); }
    if (!catRows.has(cat)) catRows.set(cat, []);
    catRows.get(cat).push(row);
  }
  if (!categories.length) return { ok: false, error: "No rows match this chart." };

  let series = [];
  if (config.type === "mixed") {
    if (yDef) {
      series.push({
        name: labelOf(yDef), type: "bar",
        values: categories.map((cat) => aggregateChartValues(catRows.get(cat).map((row) => rowValue(row, yDef)), config.aggregation)),
      });
    }
    if (value2Def) {
      series.push({
        name: labelOf(value2Def), type: "line",
        values: categories.map((cat) => aggregateChartValues(catRows.get(cat).map((row) => rowValue(row, value2Def)), config.aggregation)),
      });
    }
  } else if (groupDef) {
    const groupNames = [];
    for (const row of rows) {
      const g = categoryOf(rowValue(row, groupDef));
      if (!groupNames.includes(g)) groupNames.push(g);
    }
    series = groupNames.map((name) => ({
      name,
      values: categories.map((cat) => aggregateChartValues(
        catRows.get(cat).filter((row) => categoryOf(rowValue(row, groupDef)) === name).map((row) => (yDef ? rowValue(row, yDef) : 1)),
        yDef ? config.aggregation : "count",
      )),
    }));
  } else {
    series = [{
      name: yDef ? labelOf(yDef) : "Count",
      values: categories.map((cat) => aggregateChartValues(
        yDef ? catRows.get(cat).map((row) => rowValue(row, yDef)) : catRows.get(cat),
        yDef ? config.aggregation : "count",
      )),
    }];
  }
  return { ok: true, kind: "category", type: config.type, categories, series, config, xLabel: labelOf(xDef), yLabel: series[0]?.name || "Value" };
}
