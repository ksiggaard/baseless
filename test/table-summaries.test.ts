import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  SUMMARY_AGGREGATIONS,
  normalizeSummaries,
  summaryOptionsForColumn,
  summaryAggregation,
  computeColumnSummary,
} from "../electron/renderer/table-summary-model.js";
import {
  normalizeInlineConfig,
  buildInlineTableData,
  updateInlineViewOptions,
  upsertInlineView,
} from "../electron/renderer/inline-database.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const columnDialogs = readFileSync(new URL("../electron/renderer/features/column-dialogs.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0092-table-column-summaries.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const defs = {
  points: { id: "c-points", key: "points", label: "Points", field_type: "scalar", config: { prop_type: "number" } },
  name: { id: "c-name", key: "name", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
  status: { id: "c-status", key: "status", label: "Status", field_type: "scalar", config: { prop_type: "select", options: [{ name: "Done", color: "green" }, { name: "Open", color: "blue" }] } },
  tags: { id: "c-tags", key: "tags", label: "Tags", field_type: "set", config: { prop_type: "multi_select" } },
  done: { id: "c-done", key: "done", label: "Done", field_type: "scalar", config: { prop_type: "checkbox" } },
  due: { id: "c-due", key: "due", label: "Due", field_type: "scalar", config: { prop_type: "date", date: { format: "date" } } },
  button: { id: "c-button", key: "button", label: "Go", field_type: "scalar", config: { prop_type: "button" } },
  formula: { id: "c-formula", key: "formula", label: "Calc", field_type: "formula", config: { prop_type: "formula", formula: { expr: "1" } } },
};
const rows = [
  { id: "r1", Points: 10, Name: "Alpha", Status: "Done", Tags: ["a", "b"], Done: true, Due: "2026-12-10" },
  { id: "r2", Points: 20, Name: "", Status: "Open", Tags: ["b"], Done: false, Due: "2026-12-05" },
  { id: "r3", Points: null, Name: "Alpha", Status: "Done", Tags: [], Done: true, Due: null },
  { id: "r4", Points: 30, Name: "Beta", Status: null, Tags: ["c", "b"], Done: false, Due: "2026-12-20" },
];

test("summary config normalizes and picks type-appropriate calculations", () => {
  assert.ok(SUMMARY_AGGREGATIONS.some((a: any) => a.id === "sum" && /Sum/i.test(a.label)));
  assert.deepEqual(normalizeSummaries(null), {});
  assert.deepEqual(normalizeSummaries({ " points ": "sum", status: "unique", bogus: "nope", empty: "", 3: "avg", arr: [] }), { points: "sum", status: "unique" });
  assert.deepEqual(normalizeSummaries(["sum"]), {});

  const ids = (def: any) => summaryOptionsForColumn(def).map((o: any) => o.id);
  for (const id of ["sum", "avg", "median", "min", "max", "filled", "empty", "unique"]) {
    assert.ok(ids(defs.points).includes(id), `numbers offer ${id}`);
  }
  assert.deepEqual(ids(defs.name), ["filled", "empty", "unique"]);
  assert.ok(ids(defs.status).includes("most_common"));
  assert.deepEqual(ids(defs.done), ["checked", "unchecked", "percent_checked"]);
  assert.ok(ids(defs.due).includes("earliest") && ids(defs.due).includes("latest"));
  assert.ok(ids(defs.tags).includes("total_items") && ids(defs.tags).includes("unique_items"));
  assert.ok(ids(defs.formula).includes("sum"));
  assert.deepEqual(ids(defs.button), []);
  assert.equal(summaryAggregation("sum")?.label, "Sum");
  assert.equal(summaryAggregation("nope"), null);
});

test("column summaries compute sums, counts, unique values, dates and checkbox stats", () => {
  const val = (def: any, agg: string) => computeColumnSummary(rows, def, agg)?.value;
  assert.equal(val(defs.points, "sum"), 60);
  assert.equal(val(defs.points, "avg"), 20);
  assert.equal(val(defs.points, "median"), 20);
  assert.equal(val(defs.points, "min"), 10);
  assert.equal(val(defs.points, "max"), 30);
  assert.equal(val(defs.points, "filled"), 3);
  assert.equal(val(defs.points, "empty"), 1);
  assert.equal(val(defs.points, "unique"), 3);
  assert.equal(computeColumnSummary(rows, defs.points, "sum")?.rows, 4);

  assert.equal(val(defs.name, "filled"), 3);
  assert.equal(val(defs.name, "empty"), 1);
  assert.equal(val(defs.name, "unique"), 2);
  assert.equal(val(defs.status, "filled"), 3);
  assert.equal(val(defs.status, "empty"), 1);
  assert.equal(val(defs.status, "unique"), 2);
  const common = computeColumnSummary(rows, defs.status, "most_common");
  assert.equal(common?.value, "Done");
  assert.equal(common?.count, 2);

  assert.equal(val(defs.tags, "filled"), 3);
  assert.equal(val(defs.tags, "empty"), 1);
  assert.equal(val(defs.tags, "unique"), 3);
  assert.equal(val(defs.tags, "total_items"), 5);
  assert.equal(val(defs.tags, "unique_items"), 3);
  assert.equal(computeColumnSummary(rows, defs.tags, "most_common")?.value, "b");
  assert.equal(computeColumnSummary(rows, defs.tags, "most_common")?.count, 3);

  assert.equal(val(defs.done, "checked"), 2);
  assert.equal(val(defs.done, "unchecked"), 2);
  assert.equal(val(defs.done, "percent_checked"), 50);

  assert.equal(val(defs.due, "earliest"), "2026-12-05");
  assert.equal(val(defs.due, "latest"), "2026-12-20");
  assert.equal(val(defs.due, "filled"), 3);
  assert.equal(val(defs.due, "empty"), 1);

  // Unsupported/missing calculations are inert; empty row sets yield empty numeric results.
  assert.equal(computeColumnSummary(rows, defs.name, "sum"), null);
  assert.equal(computeColumnSummary(rows, defs.points, "nope"), null);
  assert.equal(computeColumnSummary([], defs.points, "sum")?.value, null);
  assert.equal(computeColumnSummary([], defs.name, "empty")?.value, 0);
});

test("inline databases carry summaries on views and All rows", () => {
  const cfg = normalizeInlineConfig({
    table_id: "TBL-1",
    layout: "table",
    summaries: { points: "sum" },
    views: [{ id: "IV-1", name: "Table", layout: "table", summaries: { status: "unique" } }],
  });
  assert.deepEqual(cfg.summaries, { points: "sum" });
  assert.deepEqual(cfg.views[0].summaries, { status: "unique" });
  const active = buildInlineTableData({ rows: [], column_defs: [] }, { ...cfg, active_view_id: "IV-1" });
  assert.deepEqual(active.summaries, { status: "unique" });
  const all = buildInlineTableData({ rows: [], column_defs: [] }, { ...cfg, active_view_id: null });
  assert.deepEqual(all.summaries, { points: "sum" });
  const u = updateInlineViewOptions({ ...cfg, active_view_id: null }, { summaries: { points: "avg" } });
  assert.deepEqual(u.summaries, { points: "avg" });
  const up = upsertInlineView({ ...cfg, views: [] }, { name: "New", layout: "table", summaries: { points: "avg" } });
  assert.deepEqual(up.view.summaries, { points: "avg" });
});

test("renderer table footer, menus, CSS, guide and ADR wire column summaries", () => {
  for (const token of [
    "table-summary-model.js", "normalizeSummaries", "summaryOptionsForColumn", "computeColumnSummary",
    "summaryValueNode", "openColumnSummaryMenu", "saveColumnSummary", "db-summary-foot",
    "db-summary-row", "db-summary-cell", "db-summary-btn", "db-summary-label", "db-summary-value",
    "db-summary-add", "column-summary-menu", "Summary below table", "Column summary",
  ]) {
    assert.ok((app + columnDialogs).includes(token), `app includes ${token}`);
  }
  const grid = app.slice(app.indexOf("function renderEditableTable("), app.indexOf("\n// ---- Block controls"));
  assert.match(grid, /normalizeSummaries\(data\.summaries\)/);
  assert.match(grid, /computeColumnSummary\(gridRows, def, /);
  assert.match(grid, /el\("tfoot"/);
  assert.match(grid, /class: "db-summary-row"/);
  // View save and All pages save both send summaries.
  assert.match(app, /dbRequest\("upsert_view",\s*\{\s*id:\s*active\.id,\s*name:\s*active\.name,\s*summaries/);
  assert.match(app, /setTableViewOptions\("database",\s*tableId,\s*\{\s*summaries/);
  for (const sel of [".db-summary-row", ".db-summary-cell", ".db-summary-btn", ".db-summary-label", ".db-summary-value", ".db-summary-add", ".column-summary-menu"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /Column summaries/i);
  assert.match(guide, /Count filled/i);
  assert.match(guide, /Count empty/i);
  assert.match(guide, /Count unique/i);
  assert.match(guide, /Sum/);
  assert.match(guide, /Average/);
  assert.match(guide, /each group/i);
  assert.match(guide, /filter/i);
  assert.match(adr, /summary|summaries/i);
  assert.match(adr, /group/i);
  assert.match(adr, /filter/i);
  assert.match(adrIndex, /0092-table-column-summaries\.md/);
});
