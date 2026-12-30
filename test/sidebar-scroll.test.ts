import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { sidebarRowScrollDelta } from "../electron/renderer/sidebar-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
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
  const content = /function renderSidebarContent\(\)\s*\{[\s\S]*?\n  \}/.exec(sidebarView)?.[0] ?? "";
  assert.ok(content, "found renderSidebarContent");
  assert.doesNotMatch(content, /class: "spacer"/, "spacer no longer competes with the scrollable list");
  assert.match(content, /renderSidebarItems\(\)/);
  assert.match(content, /sidebar-customize-btn/);
  assert.match(content, /renderSidebarFoot\(\)/);
  assert.match(guide, /scroll/i);
  assert.match(guide, /sidebar/i);
  assert.match(adr, /scroll/i);
});

test("sidebar row scroll delta keeps visible rows completely still", () => {
  const scroller = { top: 100, bottom: 400 };
  // Fully visible and partially visible rows never trigger a scroll when clicked.
  assert.equal(sidebarRowScrollDelta(scroller, { top: 150, bottom: 174 }), 0);
  assert.equal(sidebarRowScrollDelta(scroller, { top: 380, bottom: 410 }), 0);
  assert.equal(sidebarRowScrollDelta(scroller, { top: 80, bottom: 120 }), 0);
  // Rows completely outside the viewport scroll minimally into view with padding.
  assert.equal(sidebarRowScrollDelta(scroller, { top: 50, bottom: 74 }, 4), 50 - 104);
  assert.equal(sidebarRowScrollDelta(scroller, { top: 450, bottom: 474 }, 4), 474 - 396);
  assert.equal(sidebarRowScrollDelta(null, { top: 0, bottom: 10 }), 0);
});

test("clicking sidebar items preserves scroll position and avoids scrollIntoView jumps", () => {
  assert.match(app, /import \{[^}]*sidebarRowScrollDelta[^}]*\} from "\.\/sidebar-model\.js"/);
  const renderFn = /function render\(\) \{[\s\S]*?\n  \}/.exec(appShell)?.[0] ?? "";
  assert.ok(renderFn, "found render()");
  assert.match(renderFn, /const prevSidebarScroll =/);
  assert.match(renderFn, /\.sidebar \.sidebar-sections, \.sidebar-hover-panel \.sidebar-sections/);
  assert.match(renderFn, /sc\.scrollTop = prevSidebarScroll/);
  assert.match(renderFn, /ensureSidebarRowVisible\(scroller, active\)/);
  assert.doesNotMatch(renderFn, /active\.scrollIntoView\(/);
  assert.match(app, /function ensureSidebarRowVisible\(/);
  const refreshFn = /function refreshSidebarItems\(\) \{[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(refreshFn, "found refreshSidebarItems");
  assert.match(refreshFn, /const scrollTop = items\.scrollTop/);
  assert.match(refreshFn, /next\.scrollTop = scrollTop/);
  assert.doesNotMatch(app, /items\.replaceWith\(renderSidebarItems\(\)\)/, "all item refreshes go through the scroll-preserving helper");
});
