import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
const css = readCssSource();

test("narrow expanded sidebar hides the Baseless brand text while keeping the logo and action buttons", () => {
  assert.match(css, /\.sidebar:not\(\.sidebar-compact\)\s*\{[^}]*container-type:\s*inline-size/);
  assert.match(css, /\.sidebar:not\(\.sidebar-compact\)\s*\{[^}]*container-name:\s*sidebar/);
  const query = /@container sidebar \(max-width:\s*(\d+)px\)\s*\{([\s\S]*?)\n\}/.exec(css);
  assert.ok(query, "found narrow sidebar container query");
  assert.ok(Number(query![1]) >= 180 && Number(query![1]) <= 220, `sensible narrow threshold: ${query![1]}`);
  assert.match(query![2]!, /\.brand\s+\.brand-name\s*\{[^}]*display:\s*none/);
  assert.match(query![2]!, /\.brand\s+\.sidebar-icon-btn[^{]*\{[^}]*margin-left:\s*auto/, "actions stay pinned right without the brand text");
  const brandNameRule = /\.brand-name\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(brandNameRule, /min-width:\s*0/);
  assert.match(brandNameRule, /white-space:\s*nowrap/);
  assert.match(brandNameRule, /overflow:\s*hidden/);
  assert.match(brandNameRule, /text-overflow:\s*ellipsis/);
  // The expanded brand still has the logo and name; compact rail keeps the logo only as before.
  assert.match(sidebarView, /el\("div", \{ class: "brand" \}, brandSvg\(\), el\("span", \{ class: "brand-name" \}, "Baseless"\), searchBtn, reloadBtn\)/);
  assert.match(sidebarView, /compact-brand/);
});

test("sidebar child chevrons use a large, visible glyph swapped over the icon on hover", () => {
  assert.match(css, /\.sidebar-icon-wrap\s*\{[^}]*width:\s*18px;[^}]*height:\s*18px/);
  const chevronRule = /\.tree-chevron\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(chevronRule, /width:\s*18px/);
  assert.match(chevronRule, /height:\s*18px/);
  assert.match(chevronRule, /width:\s*18px/);
  const beforeRule = /\.tree-chevron::before\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(beforeRule, /border-left:\s*7px solid currentColor/);
  assert.match(beforeRule, /border-top:\s*5px solid transparent/);
  assert.match(css, /\.tree-chevron\.open::before\s*\{[^}]*rotate\(90deg\)/);
  assert.match(css, /\.sidebar-row\.has-children:hover \.tree-chevron[^{]*\{[^}]*opacity:\s*1/);
  assert.match(css, /\.sidebar-row\.has-children:hover \.sidebar-icon-wrap \.sidebar-icon[^{]*\{[^}]*opacity:\s*0/);
  const sidebarFeature = readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8");
  assert.match(sidebarFeature, /class: `tree-chevron\$\{expanded \? " open" : ""\}`/);
  assert.match(sidebarFeature, /aria-expanded/);
  assert.doesNotMatch(sidebarFeature, /expanded \? "▾" : "▸"/, "chevron glyph comes from CSS so it is never tiny/missing in markup");
});
