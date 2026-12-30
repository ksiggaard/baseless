import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
const sidebarFeature = readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0063-delete-row-page-deletes-row.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("Delete page on a database row page deletes the row and returns to the previous view", () => {
  const menuStart = pageMenu.indexOf("function renderPageMenu() {");
  const menuEnd = pageMenu.indexOf("function closePageMenu() {", menuStart);
  assert.ok(menuStart > 0 && menuEnd > menuStart, "found renderPageMenu");
  const menu = pageMenu.slice(menuStart, menuEnd);
  assert.match(menu, /confirmAndDeleteElement\(/, "non-row pages keep the regular delete flow");
  assert.match(menu, /sel\.data\?\.row|sel\.data\.row/, "row pages are detected in the page menu");
  assert.match(menu, /confirmAndDeleteRowPage\(/, "row pages use the row-page delete flow");

  const confirmStart = sidebarFeature.indexOf("async function confirmAndDeleteRowPage(");
  const deleteStart = sidebarFeature.indexOf("async function deleteRowPage(", confirmStart);
  assert.ok(confirmStart > 0 && deleteStart > confirmStart, "found confirmAndDeleteRowPage / deleteRowPage");
  const confirmFn = sidebarFeature.slice(confirmStart, deleteStart);
  assert.match(confirmFn, /confirmDialog\(/);
  assert.match(confirmFn, /Delete page/);
  assert.match(confirmFn, /deleteRowPage\(/);

  const afterDelete = sidebarFeature.indexOf("\n  async function sidebarAction(", deleteStart);
  assert.ok(afterDelete > deleteStart, "found end of deleteRowPage");
  const deleteFn = sidebarFeature.slice(deleteStart, afterDelete);
  assert.match(deleteFn, /api\.request\("delete_row"/, "uses delete_row so the row and calendar event disappear");
  assert.match(deleteFn, /getBodySaveTimer|bodySaveTimer/, "cancels pending page saves before deleting");
  assert.match(deleteFn, /state\.cardModal/, "handles modal/panel row pages");
  assert.match(deleteFn, /state\.history/, "returns to the previous view using navigation history");
  assert.match(deleteFn, /loadTable\(|loadElement\(|loadInlineDatabaseSelection\(/, "reloads the destination view");
  assert.match(deleteFn, /render\(\)/);
});

test("guide and ADR document row-page deletion returning to the originating view", () => {
  assert.match(guide, /database row/i);
  assert.match(guide, /Delete page/i);
  assert.match(guide, /return/i);
  assert.match(adr, /delete_row/);
  assert.match(adr, /row page/i);
  assert.match(adr, /history/i);
  assert.match(adrIndex, /0063-delete-row-page-deletes-row\.md/);
});
