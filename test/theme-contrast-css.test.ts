import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

function ruleBody(selectorPrefix: string) {
  const start = css.indexOf(selectorPrefix + " {");
  assert.ok(start >= 0, `missing CSS rule: ${selectorPrefix}`);
  const end = css.indexOf("}", start);
  return css.slice(start, end);
}

test("accent-filled buttons use contrast-color(var(--accent)) for their text", () => {
  for (const sel of [".toolbar button", ".image-tool-btn.primary", ".annotate-btn.primary", ".welcome-btn.primary", ".small-btn.primary", ".primary-btn", ".views-settings-opt.on", ".db-filter-count", ".library-chip.active"]) {
    const body = ruleBody(sel);
    assert.match(body, /color:\s*contrast-color\(var\(--accent\)\)/, `${sel} should derive text color from accent contrast`);
  }
});

test("checkmarks on accent fills also use contrast-color", () => {
  assert.match(ruleBody(".block-row .block-marker.block-check.checked"), /color:\s*contrast-color\(var\(--accent\)\)/);
  assert.match(ruleBody(".prop-check.checked"), /color:\s*contrast-color\(var\(--accent\)\)/);
});

test("translucent accent active states use theme text instead of hard-coded white", () => {
  for (const sel of [".small-btn.open, .small-btn.active", ".db-view-tab.active", ".db-filter-btn.active", ".settings-tab.active", ".db-groups-btn.active"]) {
    assert.doesNotMatch(ruleBody(sel), /color:\s*#fff\b/, `${sel} should not hard-code white text`);
  }
});

test("vertical views box and tabs follow theme surface/accent variables", () => {
  const tabs = ruleBody(".db-view-tabs");
  assert.match(tabs, /background:\s*var\(--panel-alt\)/, "views box uses the theme surface color");
  assert.doesNotMatch(tabs, /#171a22/i, "views box must not hard-code the default dark surface");
  const tab = ruleBody(".db-view-tab");
  assert.match(tab, /color:\s*var\(--muted\)/, "inactive view tabs use the theme muted color");
  const active = ruleBody(".db-view-tab.active");
  assert.match(active, /color-mix\(in srgb,\s*var\(--accent\)/, "active view tab uses the theme accent");
  assert.doesNotMatch(active, /rgba\(111,140,255/, "active view tab must not hard-code the default blue accent");
});

test("sticky row-action cells follow the general theme surface on row hover", () => {
  const body = ruleBody("table.db-grid tbody tr:hover td.cell-actions");
  assert.doesNotMatch(body, /--code-gutter/, "row hover must not use the code syntax gutter (which stays dark when general theme changes)");
  assert.match(body, /var\(--bg\)|var\(--panel-alt\)|var\(--hover\)|color-mix\(in srgb, var\(--bg\)/, "row action hover should use theme surface tokens");
});
