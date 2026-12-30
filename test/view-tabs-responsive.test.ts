import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

test("narrow main containers turn left view tabs into a horizontal row", () => {
  assert.match(css, /\.main\s*\{[^}]*container-type:\s*inline-size/, ".main is a query container");
  const start = css.indexOf("@container main (max-width: 780px)");
  assert.ok(start >= 0, "responsive container query exists");
  const block = css.slice(start, css.indexOf("\n}", start));
  assert.match(block, /\.db-with-views:not\(\.top\)\s*\{[^}]*flex-direction:\s*column/, "stack views above the database on narrow widths");
  assert.match(block, /\.db-view-tabs\.left\s*\{[^}]*flex-direction:\s*row/, "left tabs become a horizontal row");
  assert.match(block, /\.db-view-tabs\.left\s*\{[^}]*width:\s*auto/, "horizontal bar stretches to available width");
});


test("inline databases that are not full width always use horizontal view tabs", () => {
  const base = ".block-row.block-inlinedb:not(.block-full-width) .db-with-views:not(.top)";
  const wrapper = new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{[^}]*\\}").exec(css)?.[0] ?? "";
  assert.ok(wrapper, "missing narrow inline database layout rule");
  assert.match(wrapper, /flex-direction:\s*column/);
  const tabs = new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s+\\.db-view-tabs\\.left\\s*\\{[^}]*\\}").exec(css)?.[0] ?? "";
  assert.ok(tabs, "missing narrow inline database tab rule");
  assert.match(tabs, /flex-direction:\s*row/);
  assert.match(tabs, /width:\s*auto/);
  assert.match(tabs, /position:\s*static/);
});


test("groups index is only shown with vertical view tabs, never horizontal listings", () => {
  const app = readRendererSource();
  const fn = /function renderDbViewTabs\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(fn, "found renderDbViewTabs");
  assert.match(fn, /if \(position === "left"\) \{[\s\S]*?databaseGroupList\(tableId, data\)/, "group index renders only in vertical left tabs");
  const start = css.indexOf("@container main (max-width: 780px)");
  const block = css.slice(start, css.indexOf("\n}", start));
  assert.match(block, /\.db-with-views:not\(\.top\) \.db-side-groups\s*\{[^}]*display:\s*none/, "narrow responsive horizontal tabs hide groups");
  assert.doesNotMatch(block, /\.db-side-groups\s*\{[^}]*flex-direction:\s*row/, "groups are not laid out horizontally");
  const base = ".block-row.block-inlinedb:not(.block-full-width) .db-with-views:not(.top)";
  const inlineGroups = new RegExp("\\.block-row\\.block-inlinedb:not\\(\\.block-full-width\\) \\.db-with-views:not\\(\\.top\\) \\.db-side-groups\\s*\\{([^}]*)\\}").exec(css)?.[1] ?? "";
  assert.match(inlineGroups, /display:\s*none/, "narrow inline databases hide the groups index with horizontal tabs");
});
