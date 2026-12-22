import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");

test("a temporary filter on an existing view can be saved to that view", () => {
  const pop = /function openFilterPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(pop, "found openFilterPopover");
  assert.match(pop, /const editingView = !!active;/, "active view remains the save target even with temporary overrides");
  assert.doesNotMatch(pop, /editingView = !!\(active && !st\.tempFilter/);
  assert.match(pop, /st\.tempSort \|\| \(active && active\.sort\)/, "temporary sort falls back to the view's saved sort");
  assert.match(pop, /st\.tempGroupBy \|\| \(active && active\.group_by\)/, "temporary grouping falls back to the saved grouping");
  assert.match(pop, /value: active \? active\.name : ""/, "editing keeps the existing view name");
  assert.match(pop, /active \? `Edit view: \$\{active\.name\}` : "View settings"/);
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
  const nameInput = /el\("input", \{ class: "filter-name-input"[^}]*\}/.exec(app)?.[0] ?? "";
  assert.match(nameInput, /spellcheck: "false"/);
  assert.match(nameInput, /autocomplete: "off"/);
  const inInput = /el\("input", \{ class: "filter-value", type: "text", placeholder: "Comma-separated values"[^}]*\}/.exec(app)?.[0] ?? "";
  assert.match(inInput, /spellcheck: "false"/);
  const valInput = /const inp = el\("input", \{\s*class: "filter-value"[\s\S]*?oninput:/ .exec(app)?.[0] ?? "";
  assert.match(valInput, /spellcheck: "false"/);
  assert.match(valInput, /autocomplete: "off"/);
});
