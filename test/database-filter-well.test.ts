import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("active filters stand out in a well that owns the clear-filter button", () => {
  const viewBar = /function renderDbViewBar\(tableId, data, addRow = null\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(viewBar, "found renderDbViewBar");
  assert.match(viewBar, /class: "db-filter-well"/);
  assert.match(viewBar, /class: "db-filter-well-main"/);
  assert.match(viewBar, /db-filter-well-clear/);
  assert.match(viewBar, /db-filter-clear/);
  assert.match(viewBar, /"filter_alt_off"/);
  assert.match(viewBar, /Clear temporary filter/);
  assert.match(viewBar, /Clear filter from view/);
  assert.match(viewBar, /class: "db-filter-well-text"/);
  assert.match(viewBar, /\{ class: "db-filter-well", role: "group", "aria-label": "Active filter" \}/);
  const toolsAt = viewBar.indexOf('el("div", { class: "db-view-tools" }');
  assert.ok(toolsAt >= 0, "found db-view-tools");
  const tools = viewBar.slice(toolsAt);
  assert.doesNotMatch(tools, /clearBtn/, "clear filter lives in the well, not a separate toolbar button");
  assert.doesNotMatch(viewBar, /summaryParts\.push\(describeFilter/, "filter description is no longer merged into the sort/group summary");
  for (const rule of [/\.db-filter-well\s*\{[^}]*border:/, /\.db-filter-well\s*\{[^}]*background:/, /\.db-filter-well-clear\s*\{/, /\.db-filter-well-main\s*\{/]) {
    assert.match(css, rule);
  }
});

test("clearing a temporary filter is immediate, while clearing a saved view filter asks for confirmation", () => {
  const viewBar = /function renderDbViewBar\(tableId, data, addRow = null\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(viewBar, "found renderDbViewBar");
  const clear = /const clearFilter = async \(\) => \{[\s\S]*?\n  \};/.exec(viewBar)?.[0] ?? "";
  assert.ok(clear, "found clearFilter");
  assert.match(clear, /if \(st\.tempFilter\) \{[\s\S]*?st\.tempFilter = null/);
  assert.match(clear, /await confirmDialog\(\{/);
  assert.match(clear, /confirmLabel: "Clear filter"/);
  assert.match(clear, /Remove the filter from/);
  assert.match(clear, /dbRequest\("upsert_view", \{ id: active\.id, name: active\.name, filter: emptyGroup\(\) \}\)/);
  assert.match(guide, /filter well/i);
  assert.match(guide, /clear.*filter/i);
  assert.match(guide, /confirm/i);
  assert.match(adrIndex, /0050/);
});
