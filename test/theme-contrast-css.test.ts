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
