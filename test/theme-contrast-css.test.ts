import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const css = readCssSource();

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

test("secondary .small-btn buttons have a visible surface and border", () => {
  const btn = ruleBody(".small-btn");
  assert.match(btn, /background:\s*color-mix\(in srgb,\s*var\(--panel-alt\)/, "secondary button uses a subtle panel surface");
  assert.match(btn, /border:\s*1px solid var\(--line-strong\)/, "secondary button outline uses the stronger theme line");
  assert.match(btn, /color:\s*var\(--text\)/, "secondary button label uses theme text");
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

test("database action columns follow horizontal flow instead of sticking to the right", () => {
  const headerStart = css.indexOf(".db-table-editor thead th.th-actions");
  assert.ok(headerStart >= 0, "found action header rule");
  const header = css.slice(headerStart, css.indexOf("\n", headerStart));
  assert.doesNotMatch(header, /position:\s*sticky/);
  assert.doesNotMatch(header, /right:\s*0/);
  assert.doesNotMatch(header, /box-shadow/);
  const cell = ruleBody("table.db-grid tbody td.cell-actions");
  assert.doesNotMatch(cell, /position:\s*sticky/);
  assert.doesNotMatch(cell, /right:\s*0/);
});
