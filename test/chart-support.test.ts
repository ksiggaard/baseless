import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  CHART_TYPES, CHART_AGGREGATIONS, CHART_PALETTES, isChartLang,
  defaultChartConfig, normalizeChartConfig, parseChartConfig, serializeChartConfig,
  chartPaletteColors, aggregateChartValues, buildChartData,
} from "../electron/renderer/chart-model.js";
import { renderChartSvg } from "../electron/renderer/chart-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const chartView = readFileSync(new URL("../electron/renderer/features/chart-view.ts", import.meta.url), "utf8");
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const renderer = app + chartView + blockControls;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0067-chart-blocks.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const table = {
  column_defs: [
    { key: "title", label: "Name", field_type: "scalar" },
    { key: "cat", label: "Category", field_type: "scalar" },
    { key: "amount", label: "Amount", field_type: "scalar", config: { prop_type: "number" } },
    { key: "region", label: "Region", field_type: "scalar" },
    { key: "size", label: "Size", field_type: "scalar", config: { prop_type: "number" } },
    { key: "compare", label: "Compare", field_type: "scalar", config: { prop_type: "number" } },
  ],
  rows: [
    { id: "r1", Name: "One", Category: "A", Amount: 10, Region: "North", Size: 2, Compare: 4 },
    { id: "r2", Name: "Two", Category: "A", Amount: 30, Region: "South", Size: 4, Compare: 8 },
    { id: "r3", Name: "Three", Category: "B", Amount: 20, Region: "North", Size: 6, Compare: 6 },
    { id: "r4", Name: "Four", Category: "B", Amount: 40, Region: "South", Size: 8, Compare: 2 },
    { id: "r5", Name: "Five", Category: "C", Amount: 15, Region: "North", Size: 3, Compare: 5 },
  ],
};

test("chart config normalizes types, aggregations, palettes, legend and filters", () => {
  const d = defaultChartConfig();
  assert.equal(d.type, "bar");
  assert.equal(d.aggregation, "sum");
  assert.equal(d.palette, "default");
  assert.equal(d.legend, true);
  assert.equal(d.legendPosition, "bottom");
  assert.ok(CHART_TYPES.length >= 9);
  assert.ok(CHART_AGGREGATIONS.some((a: any) => a.id === "median"));
  assert.ok(Object.keys(CHART_PALETTES).length >= 6);
  assert.equal(isChartLang("Chart"), true);
  assert.equal(isChartLang("json"), false);
  const n = normalizeChartConfig({ type: "nope", aggregation: "nope", palette: "nope", legendPosition: "nope", legend: false, stacked: true });
  assert.equal(n.type, "bar");
  assert.equal(n.aggregation, "sum");
  assert.equal(n.palette, "default");
  assert.equal(n.legendPosition, "bottom");
  assert.equal(n.legend, false);
  assert.equal(parseChartConfig("{bad").ok, false);
  assert.equal(parseChartConfig("[1,2]").ok, false);
  const parsed = parseChartConfig(serializeChartConfig({ ...d, type: "line", title: "Trend" }));
  assert.equal(parsed.ok, true);
  if (parsed.ok) { assert.equal(parsed.config.type, "line"); assert.equal(parsed.config.title, "Trend"); }
  assert.notDeepEqual(chartPaletteColors("warm"), chartPaletteColors("cool"));
  assert.deepEqual(chartPaletteColors("theme", ["#111111", "#222222"]), ["#111111", "#222222"]);
});

test("chart data aggregates groups and supports filters and mixed XY/bubble datasets", () => {
  assert.equal(aggregateChartValues([10, 20, 40], "sum"), 70);
  assert.equal(aggregateChartValues([10, 20, 40], "avg"), 70 / 3);
  assert.equal(aggregateChartValues([10, 20, 40], "median"), 20);
  assert.equal(aggregateChartValues([10, 20, 40], "count"), 3);
  assert.equal(aggregateChartValues([10, 20, 40], "min"), 10);
  assert.equal(aggregateChartValues([10, 20, 40], "max"), 40);
  const cfg = { ...defaultChartConfig(), tableId: "T1", type: "bar", x: "cat", y: "amount", groupBy: "region", aggregation: "sum" };
  const data = buildChartData(cfg, table);
  assert.equal(data.ok, true);
  assert.deepEqual(data.categories, ["A", "B", "C"]);
  assert.deepEqual(data.series.map((s: any) => s.name), ["North", "South"]);
  assert.deepEqual(data.series[0].values, [10, 20, 15]);
  assert.deepEqual(data.series[1].values, [30, 40, 0]);
  const filtered = buildChartData({ ...cfg, filter: { combinator: "and", children: [{ field: "cat", op: "=", value: "A" }] } }, table);
  assert.deepEqual(filtered.categories, ["A"]);
  assert.deepEqual(filtered.series[1].values, [30]);
  const mixed = buildChartData({ ...cfg, type: "mixed", groupBy: "", y: "amount", value2: "compare" }, table);
  assert.equal(mixed.series.length, 2);
  assert.deepEqual(mixed.series.map((s: any) => s.type), ["bar", "line"]);
  assert.deepEqual(mixed.series[1].values, [12, 8, 5]);
  const scatter = buildChartData({ ...cfg, type: "scatter", x: "amount", y: "compare", groupBy: "" }, table);
  assert.equal(scatter.kind, "xy");
  assert.equal(scatter.series[0].points.length, 5);
  const bubble = buildChartData({ ...cfg, type: "bubble", x: "amount", y: "compare", size: "size", groupBy: "" }, table);
  assert.equal(bubble.series[0].points[0].size, 2);
  assert.match(buildChartData({ ...cfg, tableId: "" }, table).error, /database/i);
});

test("chart SVG renderer produces all supported chart types, legends and palettes", () => {
  const base = { ...defaultChartConfig(), tableId: "T1", x: "cat", y: "amount", groupBy: "region" };
  const opts = { colors: chartPaletteColors("default"), text: "#eee", muted: "#999", grid: "#333", axis: "#555", panel: "#111" };
  const expect = (type: string, extra: any = {}) => {
    const cfg = { ...base, ...extra, type };
    const data = buildChartData(cfg, table);
    assert.equal(data.ok, true, `${type} data`);
    return renderChartSvg(data, cfg, opts);
  };
  const bar = expect("bar");
  assert.match(bar, /class="chart-svg"/);
  assert.match(bar, /class="chart-bar/);
  assert.match(bar, /class="chart-legend" data-position="bottom"/);
  assert.match(bar, /data-chart-tip="[^"]*A[^"]*North[^"]*10/);
  assert.match(bar, /data-chart-series="0"/);
  assert.doesNotMatch(bar, /<title>/);
  assert.match(bar, /class="chart-legend-item" data-chart-series="0"/);
  const line = expect("line");
  assert.match(line, /class="chart-line/);
  assert.match(line, /class="chart-point/);
  const stacked = expect("stacked");
  assert.match(stacked, /class="chart-bar/);
  const pie = expect("pie");
  assert.match(pie, /class="chart-slice/);
  const donut = expect("donut");
  assert.match(donut, /class="chart-slice/);
  assert.match(donut, /<circle[^>]*fill="#111"/);
  const radar = expect("radar");
  assert.match(radar, /class="chart-radar-ring/);
  assert.match(radar, /class="chart-radar-area/);
  const mixed = expect("mixed", { groupBy: "", y: "amount", value2: "compare" });
  assert.match(mixed, /class="chart-bar/);
  assert.match(mixed, /class="chart-line/);
  const scatter = expect("scatter", { groupBy: "", x: "amount", y: "compare" });
  assert.match(scatter, /class="chart-point/);
  const bubble = expect("bubble", { groupBy: "", x: "amount", y: "compare", size: "size" });
  assert.match(bubble, /class="chart-point/);
  const legendOff = renderChartSvg(buildChartData({ ...base, legend: false }, table), { ...base, legend: false }, opts);
  assert.doesNotMatch(legendOff, /class="chart-legend"/);
  const legendRight = renderChartSvg(buildChartData({ ...base, legendPosition: "right" }, table), { ...base, legendPosition: "right" }, opts);
  assert.match(legendRight, /class="chart-legend" data-position="right"/);
});

test("chart zoom narrows category and XY views with plot metadata for drag selection", () => {
  const opts = { colors: chartPaletteColors("default"), text: "#eee", muted: "#999", grid: "#333", axis: "#555", panel: "#111" };
  const base = { ...defaultChartConfig(), tableId: "T1", x: "cat", y: "amount", groupBy: "region" };
  const barModel = buildChartData({ ...base, type: "bar" }, table);
  const zoomed = renderChartSvg(barModel, { ...base, type: "bar" }, { ...opts, zoom: { kind: "category", i0: 1, i1: 2, yMin: 0, yMax: 60 } });
  assert.match(zoomed, /class="chart-zoom-meta" data-zoom-kind="category"/);
  assert.match(zoomed, /data-zoom-cat-start="1"/);
  assert.match(zoomed, /data-zoom-cat-count="2"/);
  assert.match(zoomed, /data-zoom-y-max="60"/);
  assert.doesNotMatch(zoomed, /data-category="A"/);
  assert.match(zoomed, /data-category="B"/);
  assert.match(zoomed, /data-category="C"/);
  assert.match(zoomed, /clip-path="url\(#chart-clip-/);
  const scatterModel = buildChartData({ ...base, type: "scatter", groupBy: "", x: "amount", y: "compare" }, table);
  const xyZoom = renderChartSvg(scatterModel, { ...base, type: "scatter", groupBy: "", x: "amount", y: "compare" }, {
    ...opts, zoom: { kind: "xy", xMin: 15, xMax: 30, yMin: 4, yMax: 8 },
  });
  assert.match(xyZoom, /class="chart-zoom-meta" data-zoom-kind="xy"/);
  assert.match(xyZoom, /data-zoom-x-min="15"/);
  assert.match(xyZoom, /data-zoom-y-max="8"/);
  assert.equal((xyZoom.match(/class="chart-point/g) || []).length, 3);
  assert.doesNotMatch(xyZoom, /\(40, 2\)/);
  const empty = renderChartSvg(scatterModel, { ...base, type: "scatter", groupBy: "", x: "amount", y: "compare" }, {
    ...opts, zoom: { kind: "xy", xMin: 100, xMax: 110, yMin: 100, yMax: 110 },
  });
  assert.match(empty, /No points in this region/);
});

test("chart block UI, /chart command, settings dialog, preview, guide and ADR are wired", () => {
  for (const token of [
    "__chart", '"chart"', "isChartLang", "parseChartConfig", "serializeChartConfig", "buildChartData",
    "renderChartSvg", "scheduleChartRender", "renderChartPreview", "openChartConfigDialog",
    "chart-preview", "data-chart-preview", "Configure chart", "Chart settings",
    "__chartShowCode", "chart-code-visible", "Show JSON", "Hide JSON",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.match(renderer, /chartJsonBtn|chartJson|code-chart-json/, "chart toolbar has a show/hide JSON toggle");
  assert.match(css, /\.code-block\.is-chart\s+\.chart-preview\s*\{[^}]*padding-top:/);
  assert.match(css, /\.chart-code-visible/);
  for (const label of ["Chart type", "Database", "Category", "Value", "Aggregation", "Group by", "Palette", "Legend", "Legend position", "Add filter"]) {
    assert.ok(chartView.includes(label), `chart settings UI includes ${label}`);
  }
  for (const token of [
    "chart-tooltip", "showChartTooltip", "hideChartTooltip", "setChartSeriesHover",
    "installChartInteractivity", "pointermove", "data-chart-tip", "data-chart-series",
    "chart-zoom-controls", "chart-zoom-meta", "chart-zoom-selection", "paintChartHost",
    "startChartZoomDrag", "__chartZoom", "Reset zoom", "Drag over the plot to zoom",
  ]) {
    assert.ok(renderer.includes(token) || token === "data-chart-tip" || token === "data-chart-series", `chart interactivity includes ${token}`);
  }
  assert.ok(readFileSync(new URL("../electron/renderer/chart-svg.js", import.meta.url), "utf8").includes("chart-zoom-meta"));
  assert.ok(readFileSync(new URL("../electron/renderer/chart-svg.js", import.meta.url), "utf8").includes("data-chart-tip"));
  assert.match(css, /\.chart-preview\s*\{/);
  assert.match(css, /\.chart-svg\s*\{/);
  assert.match(css, /\.chart-config-dialog\s*\{/);
  assert.match(css, /\.chart-tooltip\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /\.chart-tooltip\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /\.chart-tooltip-swatch\s*\{/);
  assert.match(css, /\.chart-tooltip-row\s*\{/);
  assert.match(css, /\.chart-series-dim\s*\{/);
  assert.match(css, /\.chart-bar:hover/);
  assert.match(css, /\.chart-zoom-controls\s*\{/);
  assert.match(css, /\.chart-zoom-selection\s*\{/);
  const syncChart = /function syncChartControls\(\)[\s\S]*?\n    \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(syncChart, "found syncChartControls");
  assert.match(syncChart, /scheduleCodeAutoSize\(codeInput\)/, "showing chart JSON resizes the code editor to show the full config");
  assert.match(guide, /\/chart/);
  assert.match(guide, /Chart/);
  assert.match(guide, /hover|tooltip/i);
  assert.match(guide, /bar\W+line|line,?\s+bar/i);
  assert.match(adr, /chart/i);
  assert.match(adrIndex, /0067/);
});
