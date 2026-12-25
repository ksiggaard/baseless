import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/05-search.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0022-sidebar-modes-and-compact-icon-rail.md", import.meta.url), "utf8");

test("expanded sidebar list scrolls independently when the tree is taller than the window", () => {
  const sidebarRule = /\.sidebar\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(sidebarRule, "found .sidebar rule");
  assert.match(sidebarRule, /min-height:\s*0/, "sidebar flex item can shrink inside the viewport");
  const listRule = /\.sidebar:not\(\.sidebar-compact\)\s*>\s*\.sidebar-sections\s*,\s*\.sidebar-hover-panel\s*>\s*\.sidebar-sections\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(listRule, "found scrollable sidebar list rule for expanded sidebar and compact overlay");
  assert.match(listRule, /flex:\s*1/, "list takes the remaining sidebar height");
  assert.match(listRule, /min-height:\s*0/, "list can shrink below its content height");
  assert.match(listRule, /overflow-y:\s*auto/, "list scrolls vertically");
  assert.match(listRule, /overflow-x:\s*hidden/, "list does not scroll sideways");
  assert.match(css, /\.sidebar:not\(\.sidebar-compact\)\s*>\s*:not\(\.sidebar-sections\)[\s\S]{0,120}\{[^}]*flex:\s*0 0 auto|\.sidebar:not\(\.sidebar-compact\)\s*>\s*:not\(\.sidebar-sections\)\s*\{[^}]*flex-shrink:\s*0/);
  assert.match(css, /\.sidebar-hover-panel\s*\{[^}]*min-height:\s*0/);
});

test("expanded sidebar content uses the scrollable list to push the footer down (no competing spacer)", () => {
  const content = /function renderSidebarContent\(\)\s*\{[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(content, "found renderSidebarContent");
  assert.doesNotMatch(content, /class: "spacer"/, "spacer no longer competes with the scrollable list");
  assert.match(content, /renderSidebarItems\(\)/);
  assert.match(content, /sidebar-customize-btn/);
  assert.match(content, /renderSidebarFoot\(\)/);
  assert.match(guide, /scroll/i);
  assert.match(guide, /sidebar/i);
  assert.match(adr, /scroll/i);
});
