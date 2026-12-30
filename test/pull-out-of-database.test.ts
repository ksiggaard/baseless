import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const superMenuView = readFileSync(new URL("../electron/renderer/features/super-menu-view.ts", import.meta.url), "utf8");
const sidebarFeature = readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8");
const databaseRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");
const renderer = app + superMenuView + sidebarFeature + databaseRowMenus;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guidePages = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const guideDb = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("row pages can be pulled out into the sidebar or under another page with a property-loss warning", () => {
  assert.match(renderer, /function openPullOutOfDatabaseDialog\(/);
  assert.match(renderer, /api\.request\("detach_row_page", \{ pageId/);
  assert.match(renderer, /Sidebar \(top level\)/);
  assert.match(renderer, /Inside a page/);
  const dialog = /function openPullOutOfDatabaseDialog\([^)]*\)[\s\S]*?\n  \}/.exec(sidebarFeature)?.[0] ?? "";
  assert.ok(dialog, "found openPullOutOfDatabaseDialog");
  assert.match(dialog, /properties .*will be lost|will be lost.*properties/i, "warns that properties are lost");
  assert.match(dialog, /content is kept/i, "reassures that page content is kept");
  assert.match(dialog, /pull-out-pages/);
  assert.match(dialog, /descendantIds\(/, "does not offer the page or its descendants as destinations");
  for (const token of ["Pull out of database…", "openPullOutOfDatabaseDialog", "detach_row_page"]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.ok((renderer.match(/openPullOutOfDatabaseDialog\(/g) || []).length >= 4, "page menu, row menu and board card menu all offer it");
  assert.match(css, /\.pull-out-warning\s*\{/);
  assert.match(css, /\.pull-out-pages\s*\{/);
});

test("guide and command reference document pulling a page out of a database", () => {
  assert.match(guidePages, /Pull out of database/i);
  assert.match(guidePages, /properties.*lost|lost.*properties/i);
  assert.match(guideDb, /Pull out of database/i);
  assert.match(commands, /detach_row_page/);
  assert.match(commands, /detach_row_page[\s\S]{0,400}properties/i);
  assert.match(adrIndex, /0085-/);
});
