import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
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
  const menu = /function renderPageMenu\(\)[\s\S]*?\n  \}/.exec(pageMenu)?.[0] ?? "";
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

test("View popover uses View layout and shows layout-specific option sections", () => {
  const pop = /function openViewsSettingsPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(pop, "found openViewsSettingsPopover");
  assert.match(pop, /"filter-sec-title" \}, "View layout"/);
  assert.doesNotMatch(pop, /"filter-sec-title" \}, "Layout"/);
  assert.match(pop, /layoutNow === "table" \? \[[\s\S]*?"Table options"[\s\S]*?columnSettingsBtn/);
  assert.match(pop, /"Column settings"/);
  assert.match(pop, /layoutNow === "list" \? \[[\s\S]*?"List layout"[\s\S]*?listSettingsBtn/);
  assert.match(pop, /"List options"/);
  assert.match(pop, /layoutNow === "board" \? \[[\s\S]*?"Board layout"[\s\S]*?\.\.\.boardSettingsBtns/);
  assert.match(pop, /"Card options"/);
  assert.match(pop, /"Column options"/);
  assert.match(pop, /openColumnsVisibilityMenu\(/);
  assert.match(pop, /openListLayoutPopover\(/);
  assert.match(pop, /openBoardCardsDialog\(tableId, d\)/);
  assert.match(pop, /openBoardColumnsDialog\(tableId, d\)/);
  assert.match(guide, /View layout/);
  assert.match(guide, /Board layout/);
  assert.match(guide, /List layout/);
  assert.match(guide, /Table options/);
});

test("Cards and Column options overlays have a Back path and base property lives in Column options", () => {
  const cards = /function openBoardCardsDialog\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  const cols = /function openBoardColumnsDialog\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(cards, "found openBoardCardsDialog");
  assert.ok(cols, "found openBoardColumnsDialog");
  assert.doesNotMatch(cards, /"Base on"|baseSel|boardBaseColumns/, "base property belongs in Column options");
  assert.match(cols, /"Base on"/);
  assert.match(cols, /baseSel/);
  assert.match(cols, /boardBaseColumns/);
  assert.match(cols, /hidden_options/);
  for (const [name, dlg] of [["Cards", cards], ["Columns", cols]] as const) {
    assert.match(dlg, /Back/, `${name} has a Back button`);
    assert.match(dlg, /openViewsSettingsPopover\(/, `${name} returns to the View menu`);
  }
  assert.match(app, /openBoardColumnsDialog\(tableId, data, \{ layout: true \}\)/);
  assert.doesNotMatch(app, /openBoardCardsDialog\(tableId, data, \{ layout: true \}\)/);
});

test("Changing the view layout keeps the View menu open and redraws it", () => {
  const pop = /function openViewsSettingsPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(pop, "found openViewsSettingsPopover");
  assert.match(pop, /const redraw = \(\) =>/);
  const setLayout = /const setLayout = async \(layout\) => \{[\s\S]*?\n    \};/.exec(pop)?.[0] ?? "";
  assert.ok(setLayout, "found setLayout");
  assert.match(setLayout, /await reloadTable\(tableId\)/);
  assert.match(setLayout, /redraw\(\)/);
  assert.doesNotMatch(setLayout, /\bclose\(\)/, "layout changes keep the View menu open");
});
