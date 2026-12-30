import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  DASHBOARD_WIDGET_KINDS, DASHBOARD_MAX_WIDGETS,
  defaultDashboardConfig, normalizeDashboardConfig, parseDashboardConfig, serializeDashboardConfig,
  createChartWidget, createMetricWidget, updateDashboardWidget, removeDashboardWidget,
  moveDashboardWidget, duplicateDashboardWidget, generateWidgetId,
  resolveDashboardWidgets, suggestDashboardWidgets, formatMetricValue, resolveWidgetSpan,
} from "../electron/renderer/dashboard-model.js";
import { normalizeViewLayout } from "../electron/renderer/filter-model.js";
import { normalizeInlineConfig, buildInlineTableData, updateInlineViewOptions, upsertInlineView } from "../electron/renderer/inline-database.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const dashboardView = readFileSync(new URL("../electron/renderer/features/dashboard-view.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0068-dashboard-view.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const defs = [
  { key: "title", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
  { key: "status", label: "Status", field_type: "scalar", config: { prop_type: "select" } },
  { key: "budget", label: "Budget", field_type: "scalar", config: { prop_type: "number" } },
  { key: "score", label: "Score", field_type: "scalar", config: { prop_type: "number" } },
  { key: "owner", label: "Owner", field_type: "scalar", config: { prop_type: "text" } },
  { key: "when", label: "When", field_type: "scalar", config: { prop_type: "date", date: { format: "date" } } },
];
const table = {
  id: "TBL-1",
  column_defs: defs,
  rows: [
    { id: "r1", Name: "Alpha", Status: "Active", Budget: 100, Score: 4, Owner: "Ada" },
    { id: "r2", Name: "Beta", Status: "Done", Budget: 250, Score: 8, Owner: "Ada" },
    { id: "r3", Name: "Gamma", Status: "Active", Budget: 50, Score: 6, Owner: "Grace" },
  ],
};

function renameRows(t: any, key: string, nextLabel: string) {
  const old = t.column_defs.find((d: any) => d.key === key);
  const oldLabel = old.label;
  return {
    ...t,
    column_defs: t.column_defs.map((d: any) => d.key === key ? { ...d, label: nextLabel } : d),
    rows: t.rows.map((r: any) => {
      const out: any = { ...r };
      if (oldLabel in out) { out[nextLabel] = out[oldLabel]; delete out[oldLabel]; }
      return out;
    }),
  };
}

test("dashboard config normalizes widgets, defaults and keeps unknown kinds", () => {
  assert.deepEqual(DASHBOARD_WIDGET_KINDS, ["chart", "metric"]);
  assert.equal(DASHBOARD_MAX_WIDGETS, 64);
  assert.deepEqual(defaultDashboardConfig(), { v: 1, columns: 3, widgets: [] });
  assert.deepEqual(normalizeDashboardConfig(null), { v: 1, columns: 3, widgets: [] });
  assert.equal(normalizeDashboardConfig({ columns: 2 }).columns, 2);
  assert.equal(normalizeDashboardConfig({ columns: 4 }).columns, 4);
  assert.equal(normalizeDashboardConfig({ columns: 1 }).columns, 3);
  assert.equal(normalizeDashboardConfig({ columns: 9 }).columns, 3);
  assert.equal(normalizeDashboardConfig({ columns: "3" }).columns, 3);

  const chart = createChartWidget({ title: "Spend", x: "status", y: "budget" });
  assert.match(chart.id, /^W-[0-9a-f]{8}$/);
  assert.equal(chart.kind, "chart");
  assert.equal(chart.type, "bar");
  assert.equal(chart.aggregation, "sum");
  assert.equal(chart.palette, "theme");
  assert.equal(chart.legend, true);
  assert.equal(chart.legendPosition, "bottom");
  assert.equal(chart.span, 2);
  assert.equal(chart.x, "status");
  assert.equal(chart.y, "budget");
  assert.equal(chart.title, "Spend");

  const metric = createMetricWidget({ title: "Total", field: "budget", aggregation: "sum" });
  assert.match(metric.id, /^W-[0-9a-f]{8}$/);
  assert.equal(metric.kind, "metric");
  assert.equal(metric.span, 1);
  assert.equal(createMetricWidget().aggregation, "count");

  const n = normalizeDashboardConfig({
    v: 7, columns: 4, extra_top: true,
    widgets: [
      chart, metric,
      { id: chart.id, kind: "future-kind", title: "Future", foo: { bar: 1 }, span: "full" },
      { kind: "metric", span: 5, filter: { combinator: "and", children: [] } },
      "junk",
      { id: "W-dup", kind: "metric", aggregation: "nope", span: 3 },
      { id: "W-dup", kind: "metric", aggregation: "sum" },
    ],
  });
  assert.equal(n.v, 1);
  assert.equal(n.columns, 4);
  assert.equal(n.extra_top, true);
  assert.equal(n.widgets.length, 6);
  const ids = n.widgets.map((w: any) => w.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate/missing ids are made unique");
  assert.ok(n.widgets.filter((w: any) => w.id !== "W-dup").every((w: any) => /^W-[0-9a-f]{8}$/.test(w.id)));
  const future = n.widgets[2];
  assert.equal(future.kind, "future-kind");
  assert.deepEqual(future.foo, { bar: 1 });
  assert.equal(future.span, "full");
  assert.equal(n.widgets[3].filter, null, "empty filters normalize to null");
  assert.equal(n.widgets[4].aggregation, "count", "invalid metric aggregation falls back to count");
  assert.equal(n.widgets[4].span, 3);

  const many = normalizeDashboardConfig({ widgets: Array.from({ length: 70 }, () => ({ kind: "metric" })) });
  assert.equal(many.widgets.length, 64);
  assert.equal(generateWidgetId(new Set(["W-00000000"])).startsWith("W-"), true);

  assert.equal(parseDashboardConfig("{bad").ok, false);
  assert.equal(parseDashboardConfig("[1]").ok, false);
  const parsed = parseDashboardConfig(serializeDashboardConfig({ columns: 2, widgets: [metric] }));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.config.columns, 2);
    assert.equal(parsed.config.widgets[0].field, "budget");
  }
});

test("dashboard widget operations update, move, duplicate and remove widgets", () => {
  const a = createMetricWidget({ id: "W-aaaaaaaa", title: "A", aggregation: "count" });
  const b = createMetricWidget({ id: "W-bbbbbbbb", title: "B", aggregation: "sum", field: "budget" });
  const c = createChartWidget({ id: "W-cccccccc", title: "C", x: "status", aggregation: "count" });
  let cfg = normalizeDashboardConfig({ widgets: [a, b, c] });

  cfg = updateDashboardWidget(cfg, "W-bbbbbbbb", { title: "B2", aggregation: "avg" });
  assert.equal(cfg.widgets[1].title, "B2");
  assert.equal(cfg.widgets[1].kind, "metric");
  assert.equal(cfg.widgets[1].aggregation, "avg");
  assert.equal(cfg.widgets[1].id, "W-bbbbbbbb");

  const moved = moveDashboardWidget(cfg, "W-cccccccc", -1);
  assert.deepEqual(moved.widgets.map((w: any) => w.id), ["W-aaaaaaaa", "W-cccccccc", "W-bbbbbbbb"]);
  const clamped = moveDashboardWidget(moved, "W-aaaaaaaa", -5);
  assert.deepEqual(clamped.widgets.map((w: any) => w.id), ["W-aaaaaaaa", "W-cccccccc", "W-bbbbbbbb"]);
  const later = moveDashboardWidget(clamped, "W-aaaaaaaa", 2);
  assert.deepEqual(later.widgets.map((w: any) => w.id), ["W-cccccccc", "W-bbbbbbbb", "W-aaaaaaaa"]);

  const dup = duplicateDashboardWidget(later, "W-bbbbbbbb");
  assert.equal(dup.widgets.length, 4);
  const dupId = dup.widgets[2].id;
  assert.ok(dupId !== "W-bbbbbbbb" && /^W-[0-9a-f]{8}$/.test(dupId));
  assert.equal(dup.widgets[2].field, "budget");
  assert.equal(dup.widgets[1].id, "W-bbbbbbbb");

  const removed = removeDashboardWidget(dup, "W-cccccccc");
  assert.equal(removed.widgets.length, 3);
  assert.ok(!removed.widgets.some((w: any) => w.id === "W-cccccccc"));
  assert.equal(resolveWidgetSpan({ span: "full" }, 3), 3);
  assert.equal(resolveWidgetSpan({ span: 4 }, 3), 3);
  assert.equal(resolveWidgetSpan({}), 2);
  assert.equal(resolveWidgetSpan({ kind: "metric" }, 3), 1);
});

test("dashboard metric widgets aggregate live rows and classify missing/empty/type-change states", () => {
  const total = { id: "W-1", kind: "metric", title: "Total", aggregation: "sum", field: "budget" };
  const count = { id: "W-2", kind: "metric", aggregation: "count" };
  const [r1, r2] = resolveDashboardWidgets({ widgets: [total, count] }, table);
  assert.equal(r1.status, "ok");
  assert.equal(r1.metric.value, 400);
  assert.equal(r1.metric.display, "400");
  assert.equal(r1.metric.subtitle, "Sum of Budget");
  assert.equal(r2.status, "ok");
  assert.equal(r2.metric.value, 3);
  assert.equal(r2.metric.subtitle, "Count of rows");
  assert.equal(formatMetricValue(1234.5), "1,234.5");
  assert.equal(formatMetricValue(1234.567), "1,234.57");
  assert.equal(formatMetricValue(0), "0");
  assert.equal(formatMetricValue(null), "—");

  const filtered = resolveDashboardWidgets({ widgets: [
    { ...total, filter: { combinator: "and", children: [{ field: "status", op: "=", value: "Active" }] } },
    { ...count, filter: { combinator: "and", children: [{ field: "status", op: "=", value: "Active" }] } },
  ] }, table);
  assert.equal(filtered[0].metric.value, 150);
  assert.equal(filtered[1].metric.value, 2);

  const avg = resolveDashboardWidgets({ widgets: [{ id: "W-a", kind: "metric", aggregation: "avg", field: "score" }] }, table)[0];
  assert.equal(avg.metric.value, 6);
  assert.equal(avg.metric.subtitle, "Average of Score");

  // Live label rename is reflected (projected rows carry the live label too).
  const renamed = renameRows(table, "budget", "Budget (EUR)");
  const renamedResult = resolveDashboardWidgets({ widgets: [total] }, renamed)[0];
  assert.equal(renamedResult.status, "ok");
  assert.equal(renamedResult.metric.subtitle, "Sum of Budget (EUR)");

  // Required field deleted → needs-attention with the missing key; config untouched.
  const missing = { ...table, column_defs: defs.filter((d: any) => d.key !== "budget") };
  const missingResult = resolveDashboardWidgets({ widgets: [total] }, missing)[0];
  assert.equal(missingResult.status, "needs-attention");
  assert.deepEqual(missingResult.missing, [{ role: "field", key: "budget" }]);
  assert.match(missingResult.message, /budget/i);
  assert.equal(total.field, "budget", "resolver does not mutate the stored config");
  const countStillOk = resolveDashboardWidgets({ widgets: [count] }, missing)[0];
  assert.equal(countStillOk.status, "ok");

  // Incomplete config → needs-setup.
  const setup = resolveDashboardWidgets({ widgets: [{ id: "W-s", kind: "metric", aggregation: "sum", field: "" }] }, table)[0];
  assert.equal(setup.status, "needs-setup");

  // Field type changed to text → no numeric values, config untouched.
  const asText = {
    ...table,
    column_defs: defs.map((d: any) => d.key === "budget" ? { ...d, config: { prop_type: "text" } } : d),
    rows: table.rows.map((r: any, i: number) => ({ ...r, Budget: ["high", "low", "mid"][i] })),
  };
  const textResult = resolveDashboardWidgets({ widgets: [total] }, asText)[0];
  assert.equal(textResult.status, "empty");
  assert.equal(textResult.metric.value, null);
  assert.equal(textResult.metric.display, "—");
  assert.match(textResult.metric.hint, /numeric/i);
  assert.equal(textResult.missing.length, 0);

  // Empty rows: count is 0/ok, other aggregations empty.
  const emptyTable = { ...table, rows: [] };
  const emptyResults = resolveDashboardWidgets({ widgets: [total, count] }, emptyTable);
  assert.equal(emptyResults[0].status, "empty");
  assert.equal(emptyResults[0].metric.display, "—");
  assert.equal(emptyResults[1].status, "ok");
  assert.equal(emptyResults[1].metric.value, 0);

  // Missing widget filter field is inert (matches all rows).
  const inert = resolveDashboardWidgets({ widgets: [
    { ...count, filter: { combinator: "and", children: [{ field: "gone", op: "=", value: "x" }] } },
  ] }, table);
  assert.equal(inert[0].status, "ok");
  assert.equal(inert[0].metric.value, 3);
});

test("dashboard chart widgets reuse chart data, live labels and classify drift", () => {
  const bar = {
    id: "W-bar", kind: "chart", title: "Budget by status", type: "bar",
    x: "status", y: "budget", aggregation: "sum", groupBy: "owner", palette: "theme",
  };
  const ok = resolveDashboardWidgets({ widgets: [bar] }, table)[0];
  assert.equal(ok.status, "ok");
  assert.equal(ok.chart.config.tableId, "TBL-1");
  assert.equal(ok.chart.config.title, "");
  assert.equal(ok.chart.model.categories.length, 2);
  assert.equal(ok.chart.model.series.length, 2);
  assert.deepEqual(ok.missing, []);

  const renamed = renameRows(table, "budget", "Budget (EUR)");
  const renamedResult = resolveDashboardWidgets({ widgets: [{ ...bar, groupBy: "" }] }, renamed)[0];
  assert.equal(renamedResult.chart.model.series[0].name, "Budget (EUR)");

  // Optional groupBy deleted → renders without grouping, warning recorded.
  const noOwner = { ...table, column_defs: defs.filter((d: any) => d.key !== "owner") };
  const degraded = resolveDashboardWidgets({ widgets: [bar] }, noOwner)[0];
  assert.equal(degraded.status, "ok");
  assert.equal(degraded.chart.model.series.length, 1);
  assert.deepEqual(degraded.warnings, [{ role: "groupBy", key: "owner" }]);

  // Required y deleted → needs-attention.
  const noBudget = { ...table, column_defs: defs.filter((d: any) => d.key !== "budget") };
  const missingY = resolveDashboardWidgets({ widgets: [bar] }, noBudget)[0];
  assert.equal(missingY.status, "needs-attention");
  assert.deepEqual(missingY.missing, [{ role: "y", key: "budget" }]);

  // Missing x falls back to the title column like chart blocks; without a title column it is missing.
  const noStatus = { ...table, column_defs: defs.filter((d: any) => d.key !== "status") };
  const fallback = resolveDashboardWidgets({ widgets: [{ ...bar, groupBy: "" }] }, noStatus)[0];
  assert.equal(fallback.status, "ok");
  assert.equal(fallback.chart.model.xLabel, "Name");
  const noTitle = { ...table, column_defs: defs.filter((d: any) => d.key !== "title" && d.key !== "status") };
  const missingX = resolveDashboardWidgets({ widgets: [{ ...bar, groupBy: "" }] }, noTitle)[0];
  assert.equal(missingX.status, "needs-attention");
  assert.deepEqual(missingX.missing, [{ role: "x", key: "status" }]);

  // Count charts need no y; incomplete chart → needs-setup.
  const countChart = resolveDashboardWidgets({ widgets: [{ id: "W-c", kind: "chart", type: "bar", x: "status", aggregation: "count" }] }, table)[0];
  assert.equal(countChart.status, "ok");
  const setup = resolveDashboardWidgets({ widgets: [{ id: "W-s", kind: "chart", type: "bar", x: "", aggregation: "sum" }] }, table)[0];
  assert.equal(setup.status, "needs-setup");

  // Scatter/bubble required roles.
  const scatter = resolveDashboardWidgets({ widgets: [{ id: "W-sc", kind: "chart", type: "scatter", x: "score", y: "budget" }] }, table)[0];
  assert.equal(scatter.status, "ok");
  assert.equal(scatter.chart.model.kind, "xy");
  const bubbleMissing = resolveDashboardWidgets({ widgets: [{ id: "W-b", kind: "chart", type: "bubble", x: "score", y: "budget", size: "gone" }] }, table)[0];
  assert.equal(bubbleMissing.status, "needs-attention");
  assert.deepEqual(bubbleMissing.missing, [{ role: "size", key: "gone" }]);

  // Widget filter applies live.
  const filtered = resolveDashboardWidgets({ widgets: [{ ...bar, groupBy: "", filter: { combinator: "and", children: [{ field: "status", op: "=", value: "Active" }] } }] }, table)[0];
  assert.equal(filtered.status, "ok");
  assert.deepEqual(filtered.chart.model.categories, ["Active"]);

  // Empty result.
  const empty = resolveDashboardWidgets({ widgets: [bar] }, { ...table, rows: [] })[0];
  assert.equal(empty.status, "empty");
  assert.match(empty.message, /No rows/i);

  // Unknown kind is unsupported and preserved untouched.
  const futureWidget = { id: "W-f", kind: "future-widget", title: "Future", foo: 1 };
  const unsupported = resolveDashboardWidgets({ widgets: [futureWidget] }, table)[0];
  assert.equal(unsupported.status, "unsupported");
  assert.deepEqual(unsupported.widget, futureWidget);
});

test("dashboard schema suggestions derive widgets from live columns", () => {
  const suggestions = suggestDashboardWidgets(table);
  assert.ok(suggestions.length >= 3 && suggestions.length <= 4);
  assert.ok(suggestions.every((w: any) => /^W-[0-9a-f]{8}$/.test(w.id)));
  assert.equal(new Set(suggestions.map((w: any) => w.id)).size, suggestions.length);
  assert.equal(suggestions[0].kind, "metric");
  assert.equal(suggestions[0].aggregation, "count");
  const sum = suggestions.find((w: any) => w.kind === "metric" && w.aggregation === "sum");
  assert.ok(sum, "suggests a sum metric for the first numeric column");
  assert.equal(sum.field, "budget");
  const byStatus = suggestions.find((w: any) => w.kind === "chart");
  assert.ok(byStatus, "suggests a chart using the first select column");
  assert.equal(byStatus.x, "status");
  assert.ok(byStatus.y === "" || byStatus.y === "budget");

  const noSelect = suggestDashboardWidgets({ ...table, column_defs: defs.filter((d: any) => d.key !== "status") });
  assert.equal(noSelect.some((w: any) => w.kind === "chart"), false);
  const noNumeric = suggestDashboardWidgets({ ...table, column_defs: defs.filter((d: any) => d.config?.prop_type !== "number") });
  assert.equal(noNumeric.some((w: any) => w.kind === "metric" && w.aggregation === "sum"), false);
  assert.equal(noNumeric.some((w: any) => w.kind === "chart" && w.aggregation === "count"), true);
  // Every suggested field exists in the current schema; none are saved automatically.
  for (const w of suggestions) {
    for (const role of ["x", "y", "field"]) {
      if (w[role]) assert.ok(defs.some((d: any) => d.key === w[role]), `${w.id}.${role} uses a live key`);
    }
  }
});

test("dashboard layout is first-class in view layout normalization and inline databases", () => {
  assert.equal(normalizeViewLayout("dashboard"), "dashboard");
  const dash = { v: 1, columns: 2, widgets: [{ id: "W-1", kind: "metric", aggregation: "count" }] };
  const cfg = normalizeInlineConfig({
    table_id: "TBL-1",
    layout: "dashboard",
    dashboard: dash,
    views: [{ id: "IV-1", name: "Overview", layout: "dashboard", dashboard: dash }],
    active_view_id: "IV-1",
  });
  assert.equal(cfg.layout, "dashboard");
  assert.deepEqual(cfg.dashboard, dash);
  assert.equal(cfg.views[0].layout, "dashboard");
  assert.deepEqual(cfg.views[0].dashboard, dash);
  const data = buildInlineTableData({ rows: [], column_defs: defs }, cfg);
  assert.equal(data.layout, "dashboard");
  assert.deepEqual(data.dashboard, dash);
  const u = updateInlineViewOptions({ ...cfg, active_view_id: null }, { dashboard: { v: 1, widgets: [] } });
  assert.deepEqual(u.dashboard, { v: 1, widgets: [] });
  const up = upsertInlineView({ ...cfg, views: [] }, { name: "New", layout: "dashboard", dashboard: dash });
  assert.equal(up.view.layout, "dashboard");
  assert.deepEqual(up.view.dashboard, dash);
});

test("dashboard UI, CSS, guide and ADR are wired", () => {
  for (const token of [
    "db-dashboard", "dashboard-widget", "dashboard-model.js", "resolveDashboardWidgets",
    "renderDashboard", "renderDashboardWidget", "openDashboardWidgetDialog",
    "suggestDashboardWidgets", "Edit dashboard", "Add chart", "Add metric",
    "Add suggested widgets", "Needs attention", "Unsupported widget",
    "dashboard-edit", "dashboard-widget-configure", "dashboard-add-widget",
    "Move earlier", "Move later", "Duplicate", "Remove",
    "openDashboardChartModal", "dashboard-widget-expand", "dashboard-chart-modal",
    "dashboard-chart-modal-panel", "View larger", "Close larger chart",
    "dashboard-chart-modal-host",
  ]) {
    assert.ok((app + dashboardView).includes(token), `renderer includes ${token}`);
  }
  for (const sel of [
    ".db-dashboard", ".dashboard-widget", ".dashboard-widget-head", ".dashboard-metric-value",
    ".dashboard-empty", ".dashboard-widget-warning", ".dashboard-widget-unsupported",
    ".dashboard-span-full", ".dashboard-edit-bar", ".dashboard-widget-expand",
    ".dashboard-chart-modal-overlay", ".dashboard-chart-modal-panel",
    ".dashboard-chart-modal-host",
  ]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /Dashboard/i);
  assert.match(guide, /dashboard/i);
  assert.match(guide, /metric/i);
  assert.match(guide, /widget/i);
  assert.match(guide, /larger|bigger|expand/i);
  assert.match(adr, /dashboard/i);
  assert.match(adr, /dashboard_json|query_json\.ast\.dashboard/);
  assert.match(adrIndex, /0068-dashboard-view\.md/);
});
