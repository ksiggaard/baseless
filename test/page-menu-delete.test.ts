import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
const sidebarFeature = readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const pagesGuide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const dbGuide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("in-page page menu includes delete page and delete database with confirmation", () => {
  const start = pageMenu.indexOf("function renderPageMenu() {");
  const end = pageMenu.indexOf("function closePageMenu() {", start);
  assert.ok(start > 0 && end > start, "found renderPageMenu");
  const menu = pageMenu.slice(start, end);
  assert.match(menu, /item\("Delete page"/, "page menu includes Delete page");
  assert.match(menu, /item\("Delete database"/, "database page menu includes Delete database");
  assert.match(menu, /PAGE_ICONS\.trash/);
  assert.match(menu, /"danger"/);
  assert.ok((menu.match(/confirmAndDeleteElement\(/g) || []).length >= 2, "both page and database delete items use the shared confirm flow");

  const fnStart = sidebarFeature.indexOf("async function confirmAndDeleteElement(");
  const fnEnd = sidebarFeature.indexOf("\n  async function sidebarAction(", fnStart);
  assert.ok(fnStart > 0 && fnEnd > fnStart, "found confirmAndDeleteElement");
  const fn = sidebarFeature.slice(fnStart, fnEnd);
  assert.match(fn, /descendantIds\(id\)/);
  assert.match(fn, /confirmDeleteDialog\(/);
  assert.match(fn, /confirmDialog\(/);
  assert.match(fn, /deleteElement\(kind, id, /);
  assert.match(css, /\.page-menu-item\.danger\s*\{[^}]*var\(--danger\)/);
});

test("guide mentions deleting pages and databases from their in-page menu", () => {
  assert.match(pagesGuide, /Delete page/i);
  assert.match(dbGuide, /Delete database/i);
});
