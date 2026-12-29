import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { rowValue } from "../electron/renderer/row-value.js";

test("rowValue prefers the label even when a key collides with row metadata", () => {
  const idDef = { key: "id", label: "ID" };
  const row = { id: "ROW-abc", page: "DOC-1", private: false, ID: "ABC", Page: "mine" };
  assert.equal(rowValue(row, idDef), "ABC", "ID column value beats row metadata id");
  assert.equal(rowValue(row, { key: "page_2", label: "Page" }), "mine");
  assert.equal(rowValue(row, { key: "private_note", label: "Private" }), null, "missing label returns null");
  // A null label value must not fall through to the metadata key.
  assert.equal(rowValue({ id: "ROW-abc", ID: null }, idDef), null);
  // Key fallback only applies when the label property is absent (keyed rows).
  assert.equal(rowValue({ id: "ROW-abc" }, idDef), "ROW-abc");
  // String property names read that exact own property.
  assert.equal(rowValue(row, "ID"), "ABC");
  assert.equal(rowValue(row, "missing"), null);
  assert.equal(rowValue(null, idDef), null);
});

test("renderer models share the rowValue helper instead of duplicating key/label lookups", () => {
  const files = [
    "chart-model.js",
    "dashboard-model.js",
    "summary-block-model.js",
    "timeline-model.js",
    "calendar-model.js",
    "relation-model.js",
    "spreadsheet-import.js",
    "filter-model.js",
    "database-search.js",
    "properties-model.js",
    "table-summary-model.js",
    "home-model.js",
    "table-sort.js",
    "app.js",
  ];
  for (const file of files) {
    const src = readFileSync(new URL(`../electron/renderer/${file}`, import.meta.url), "utf8");
    assert.match(src, /import \{ rowValue \} from "\.\/row-value\.js";/, `${file} imports shared rowValue`);
    assert.doesNotMatch(src, /function rowValue\(/, `${file} does not define a duplicate rowValue`);
  }
});
