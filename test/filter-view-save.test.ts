import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();

test("a temporary filter on an existing view can be saved to that view without owning view metadata", () => {
  const pop = /function openFilterPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(pop, "found openFilterPopover");
  assert.match(pop, /const editingView = !!active;/, "active view remains the save target even with temporary overrides");
  assert.doesNotMatch(pop, /editingView = !!\(active && !st\.tempFilter/);
  assert.match(pop, /dbRequest\("upsert_view", \{ id: active\.id, name: active\.name, filter \}\)/);
  assert.match(pop, /openNewViewDialog\(tableId, data, \{ filter \}\)/);
  assert.match(pop, /active \? `Filter: \$\{active\.name\}` : "Filter"/);
  for (const forbidden of ["filter-name-input", "draftSorts", "draftGroupBy", "renderSorts", "renderGroupBy", "Sort column", "Group by"]) {
    assert.ok(!pop.includes(forbidden), `filter popover must not contain ${forbidden}`);
  }
});

test("view name, sort column and group by live in the View popover", () => {
  const view = /function openViewsSettingsPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(view, "found openViewsSettingsPopover");
  assert.match(view, /"View name"/);
  assert.match(view, /views-view-name-input/);
  assert.match(view, /"Sort"/);
  assert.match(view, /\+ Sort column/);
  assert.match(view, /"Group by"/);
  assert.match(view, /No grouping/);
  assert.match(view, /dbRequest\("upsert_view"/);
  assert.match(app, /function openNewViewDialog\(tableId, data, opts = \{\}\)/);
  assert.match(app, /opts\.filter \|\| effectiveFilter/);
  const viewBar = /function renderDbViewBar\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(viewBar, "found renderDbViewBar");
  assert.match(viewBar, /title: filtered \? describeFilter\(filter, defs\) : "Filter pages"/);
});

test("View popover puts the view icon selector before the name input instead of a checkmark button", () => {
  const view = /function openViewsSettingsPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(view, "found openViewsSettingsPopover");
  assert.match(view, /views-settings-icon-btn/);
  assert.match(view, /viewIconEl\(activeView\)/);
  assert.match(view, /openViewIconPicker\(activeView, tableId, /);
  const editRow = view.slice(view.indexOf('class: "views-settings-name-edit"'), view.indexOf('class: "views-settings-name-edit"') + 400);
  assert.match(editRow, /iconBtn,\s*nameInput/, "icon selector appears before the view name input");
  assert.doesNotMatch(view, /views-settings-name-save|title: "Rename view"/, "checkmark rename button is replaced by the icon selector");
  assert.match(app, /function openViewIconPicker\(view, tableId, anchorEl = null\)/);
});

test("the guide explains saving a temporary filter into an existing view", () => {
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  assert.match(guide, /temporary filter/i);
  assert.match(guide, /Save view/i);
});

test("filter popover is single-instance and coalesces count updates while typing", () => {
  assert.match(app, /let filterPopoverClose = null;/);
  assert.match(app, /function closeFilterPopover\(/);
  assert.match(app, /function openFilterPopover\(anchor, tableId, data\) \{\s*closeFilterPopover\(\);/);
  assert.match(app, /let countTimer = 0;/);
  assert.match(app, /const scheduleCount = \(\) => \{[\s\S]{0,220}clearTimeout\(countTimer\)/);
  assert.match(app, /renderFilterEditor\(defs, draft, scheduleCount\)/);
  assert.match(app, /clearTimeout\(countTimer\)/);
});

test("filter inputs disable spellcheck and autocomplete on the hot typing path", () => {
  const valInput = /const inp = el\("input", \{\s*class: "filter-value"[\s\S]*?oninput:/ .exec(app)?.[0] ?? "";
  assert.match(valInput, /spellcheck: "false"/);
  assert.match(valInput, /autocomplete: "off"/);
});
