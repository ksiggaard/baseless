import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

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
