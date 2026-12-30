import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const databaseRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("table rows and list view items open a row context menu on right click", () => {
  const grid = /const buildGrid = \(gridRows, opts = \{\}\) => \{[\s\S]*?\n  \};/.exec(app)?.[0] ?? "";
  assert.ok(grid, "found table grid renderer");
  assert.match(grid, /oncontextmenu: \(e\) => openRowContextMenu\(e, row\.id, tableId\)/, "table row has right-click handler");

  const list = /const buildList = \(listRows\) => \{[\s\S]*?\n  \};/.exec(app)?.[0] ?? "";
  assert.ok(list, "found list view renderer");
  assert.match(list, /oncontextmenu: \(e\) => openRowContextMenu\(e, row\.id, tableId\)/, "list item has right-click handler");

  const fn = /function openRowContextMenu\([^)]*\) \{[\s\S]*?\n  \}/.exec(databaseRowMenus)?.[0] ?? "";
  assert.ok(fn, "found openRowContextMenu");
  assert.match(fn, /preventDefault\(\)/);
  assert.match(fn, /stopPropagation\(\)/);
  assert.match(fn, /input, textarea, select, \[contenteditable="true"\]/, "editable cells keep their native edit menu");
  assert.match(fn, /openRowMenu\(/);
});

test("row context menu is a proper menu with page and row actions", () => {
  const menu = /function openRowMenu\([^)]*\)[\s\S]*?\n  \}/.exec(databaseRowMenus)?.[0] ?? "";
  assert.ok(menu, "found openRowMenu");
  for (const label of ["Open page", "Open in new tab", "Pull out of database…", "Insert page above", "Insert page below", "Select page", "Copy link", "Delete page"]) {
    assert.ok(menu.includes(`"${label}"`), `row context menu includes ${label}`);
  }
  assert.match(menu, /point/, "supports opening at the right-click cursor position");
  assert.match(guide, /right-click/i);
  assert.match(guide, /table.*list|list.*table/i);
});
