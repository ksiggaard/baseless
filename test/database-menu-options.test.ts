import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("the database toolbar button is View (singular) and the popover only has per-view options", () => {
  const viewBar = /function renderDbViewBar\(tableId, data, addRow = null\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(viewBar, "found renderDbViewBar");
  assert.match(viewBar, /"View"/);
  assert.doesNotMatch(viewBar, /"Views"/);
  const pop = /function openViewsSettingsPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(pop, "found openViewsSettingsPopover");
  assert.match(pop, /Open pages as/);
  for (const token of ["View list position", "View list extras", "All pages tab", "Show page counts", "Hide page counts", "view_tabs_position", "hide_all_rows", "show_view_counts"]) {
    assert.ok(!pop.includes(token), `per-view popover must not contain database option ${token}`);
  }
});

test("general database view-list options live in the database menu", () => {
  const menu = /function renderPageMenu\(\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(menu, "found renderPageMenu");
  // View list position belongs in the database Layout submenu.
  assert.match(menu, /View list position/);
  assert.match(menu, /"Left tabs"/);
  assert.match(menu, /"Top tabs"/);
  assert.match(menu, /view_tabs_position/);
  // Page counts and the All pages tab are single toggles, not paired Show/Hide buttons.
  assert.match(menu, /Show page counts/);
  assert.match(menu, /show_view_counts/);
  assert.match(menu, /Show "All pages" tab/);
  assert.match(menu, /hide_all_rows/);
  assert.match(menu, /page-menu-switch/);
  assert.doesNotMatch(menu, /Hide "All pages" tab|Hide page counts/);
  // The toggle has switch styling in the menu.
  assert.match(css, /\.page-menu-switch\s*\{[^}]*border-radius:\s*999px/);
  assert.match(css, /\.page-menu-switch\.on\s*\{[^}]*background:\s*var\(--accent\)/);
  // Guide reflects the new menu locations and singular View label.
  assert.match(guide, /View list position/);
  assert.match(guide, /All pages tab/);
  assert.match(guide, /View popover|View\*\* popover|View\*\* button/i);
});
