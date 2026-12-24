import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("New page button sits above the database at the right end of the view bar", () => {
  const editor = /function renderEditableTable\(tableId, data\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(editor, "found renderEditableTable");
  assert.match(editor, /renderDbViewBar\(tableId, data, addRow\)/);
  assert.doesNotMatch(editor, /db-table-footer/);
  const viewBar = /function renderDbViewBar\(tableId, data, addRow[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(viewBar, "found renderDbViewBar");
  assert.match(viewBar, /\.\.\.\(addRow \? \[addRow\] : \[\]\)|addRow/);
  // The view bar is the first chrome row of the editor, before sort/selection/wraps.
  assert.match(editor, /const editor = el\("div", \{ class: "db-table-editor" \}, viewBar,/);
  assert.doesNotMatch(css, /\.db-table-footer\s*\{/);
  assert.match(css, /\.db-view-tools \.add-row-split/);
  assert.match(guide, /above the database/i);
  assert.doesNotMatch(guide, /adds a row directly below the table/i);
});
