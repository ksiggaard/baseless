import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  SUMMARY_AGGREGATIONS, isSummaryLang, defaultSummaryConfig, normalizeSummaryConfig,
  parseSummaryConfig, serializeSummaryConfig, buildSummaryData,
} from "../electron/renderer/summary-block-model.js";
import { readRendererSource } from "./renderer-source.ts";

const table = {
  id: "TBL-1",
  name: "Scores",
  column_defs: [
    { key: "title", label: "Name", field_type: "scalar" },
    { key: "score", label: "Score", field_type: "formula", config: { prop_type: "formula" } },
    { key: "cost", label: "Cost", field_type: "scalar", config: { prop_type: "number" } },
  ],
  rows: [
    { id: "R1", Name: "One", Score: 10, Cost: 100 },
    { id: "R2", Name: "Two", Score: "20%", Cost: 250 },
    { id: "R3", Name: "Three", Score: 30, Cost: 150 },
    { id: "R4", Name: "Four", Score: "", Cost: 0 },
  ],
};

test("summary config normalizes, serializes and parses", () => {
  assert.equal(isSummaryLang("summary"), true);
  assert.equal(isSummaryLang("formula-summary"), true);
  assert.equal(isSummaryLang("chart"), false);
  assert.deepEqual(SUMMARY_AGGREGATIONS.map((a: any) => a.id), ["sum", "avg", "min", "max", "count", "last", "first"]);
  const d = defaultSummaryConfig();
  assert.equal(d.kind, "metric");
  assert.equal(d.aggregation, "sum");
  const n = normalizeSummaryConfig({
    kind: "sparkline", tableId: " TBL-1 ", column: "score", aggregation: "avg",
    title: " Score trend ", prefix: "$", suffix: " pts", decimals: 1, color: "green", future: true,
  });
  assert.equal(n.kind, "sparkline");
  assert.equal(n.tableId, "TBL-1");
  assert.equal(n.column, "score");
  assert.equal(n.aggregation, "avg");
  assert.equal(n.title, "Score trend");
  assert.equal(n.prefix, "$");
  assert.equal(n.suffix, " pts");
  assert.equal(n.decimals, 1);
  assert.equal(n.color, "green");
  assert.equal(n.future, true);
  const parsed = parseSummaryConfig(serializeSummaryConfig(n));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.config.kind, "sparkline");
  assert.equal(parseSummaryConfig("{nope").ok, false);
});

test("buildSummaryData computes metrics and sparkline series from formula/number columns", () => {
  const sum = buildSummaryData({ tableId: "TBL-1", column: "score", aggregation: "sum", prefix: "", suffix: " pts" }, table);
  assert.equal(sum.ok, true);
  assert.equal(sum.value, 60);
  assert.equal(sum.display, "60 pts");
  assert.deepEqual(sum.series, [10, 20, 30]);
  assert.equal(sum.count, 3);
  assert.equal(sum.min, 10);
  assert.equal(sum.max, 30);

  const avg = buildSummaryData({ tableId: "TBL-1", column: "cost", aggregation: "avg", prefix: "$", decimals: 1 }, table);
  assert.equal(avg.ok, true);
  assert.equal(avg.value, 125);
  assert.equal(avg.display, "$125.0");
  const last = buildSummaryData({ tableId: "TBL-1", column: "score", aggregation: "last" }, table);
  assert.equal(last.value, 30);
  const first = buildSummaryData({ tableId: "TBL-1", column: "cost", aggregation: "first" }, table);
  assert.equal(first.value, 100);
  const count = buildSummaryData({ tableId: "TBL-1", column: "score", aggregation: "count" }, table);
  assert.equal(count.value, 3);
  const missing = buildSummaryData({ tableId: "TBL-2", column: "score", aggregation: "sum" }, table);
  assert.equal(missing.ok, false);
  assert.match(missing.error, /database/i);
  const noCol = buildSummaryData({ tableId: "TBL-1", column: "gone", aggregation: "sum" }, table);
  assert.equal(noCol.ok, false);
});

test("formula summary and sparkline block UI/docs are wired", () => {
  const app = readRendererSource();
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0080-summary-blocks-sparklines.md", import.meta.url), "utf8");
  for (const token of [
    "summary-block-model.js", "renderSummaryBlock", "openSummaryConfigDialog", "__summary",
    "summary-block", "summary-metric", "summary-sparkline", "summary-block-settings", "Formula summary",
  ]) {
    assert.ok(app.includes(token) || css.includes(token) || guide.includes(token), `wired ${token}`);
  }
  assert.match(css, /\.summary-block\s*\{/);
  assert.match(css, /\.summary-metric\s*\{/);
  assert.match(css, /\.summary-sparkline\s*\{/);
  assert.match(guide, /Formula summary/i);
  assert.match(guide, /sparkline/i);
  assert.match(adr, /sparkline/i);
  assert.match(readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8"), /0080-summary-blocks-sparklines\.md/);
  // Initial preview rendering happens before the block is attached to the DOM.
  assert.doesNotMatch(app, /async function renderSummaryPreview\(host, text\) \{\s*if \(!host \|\| !host\.isConnected\) return;/);
});
