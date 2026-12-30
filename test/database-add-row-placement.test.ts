import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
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

test("New page split button matches the view-bar button height and stands out as the primary action", () => {
  const toolsBtn = /\.db-view-tools \.small-btn\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(toolsBtn, /height:\s*28px/);
  const split = /\.db-view-tools \.add-row-split\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(split, /height:\s*28px/);
  const primary = /\.add-row-split \.add-row-btn\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(primary, /background:\s*var\(--accent\)/);
  assert.match(primary, /color:\s*contrast-color\(var\(--accent\)\)/);
  const caret = /\.add-row-split \.add-row-caret\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(caret, /color:\s*var\(--accent\)/);
  const splitBody = /function renderAddRowSplit[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(splitBody, "found renderAddRowSplit");
  assert.match(splitBody, /class: "small-btn add-row-btn"/);
  assert.match(splitBody, /class: "small-btn add-row-caret"/);
});
