import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { OPEN_MODES, normalizeOpenMode, resolveOpenMode, openModeLabel } from "../electron/renderer/row-open-mode.js";
import { newInlineConfig, upsertInlineView, updateInlineViewOptions, inlineViewOptions, buildInlineTableData } from "../electron/renderer/inline-database.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const welcomeCardModal = readFileSync(new URL("../electron/renderer/features/welcome-card-modal.ts", import.meta.url), "utf8");
const databaseRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");
const renderer = app + welcomeCardModal + databaseRowMenus;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("row open mode helpers cover page, modal and right side panel", () => {
  assert.deepEqual(OPEN_MODES, ["page", "modal", "panel"]);
  assert.equal(normalizeOpenMode("panel"), "panel");
  assert.equal(normalizeOpenMode("bogus"), null);
  assert.equal(resolveOpenMode(null, "table"), "page");
  assert.equal(resolveOpenMode(null, "list"), "page");
  assert.equal(resolveOpenMode(null, "board"), "modal", "board keeps its modal default until configured");
  assert.equal(resolveOpenMode("page", "board"), "page");
  assert.equal(resolveOpenMode("panel", "table"), "panel");
  assert.equal(resolveOpenMode("modal", "list"), "modal");
  assert.equal(openModeLabel("panel"), "Side panel");
});

test("inline databases round-trip per-view and All rows open modes", () => {
  let cfg = newInlineConfig("TBL-1", { id: "INL-x" });
  assert.equal(cfg.open_mode, null);
  const created = upsertInlineView(cfg, { tableId: "TBL-1", name: "Board", layout: "board", open_mode: "panel" });
  assert.equal(created.view.open_mode, "panel");
  cfg = created.config;
  assert.equal(buildInlineTableData({ column_defs: [], rows: [] }, { ...cfg, active_view_id: created.view.id }).open_mode, "panel");
  const dbo = updateInlineViewOptions(cfg, { open_mode: "modal" });
  assert.equal(dbo!.open_mode, "modal");
  assert.equal(inlineViewOptions(dbo).open_mode, "modal");
  assert.equal(buildInlineTableData({ column_defs: [], rows: [] }, dbo).open_mode, "modal", "All rows uses database-level mode");
  const all = buildInlineTableData({ column_defs: [], rows: [] }, { ...cfg, active_view_id: created.view.id });
  assert.equal(all.open_mode, "panel", "saved view overrides All rows");
});

test("View popover configures open mode for every active view/database layout", () => {
  const pop = /function openViewsSettingsPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(pop, "found openViewsSettingsPopover");
  assert.match(pop, /Open pages as|Open page as|Opening pages/);
  assert.match(pop, /"Page"/);
  assert.match(pop, /"Modal"/);
  assert.match(pop, /"Side panel"/);
  assert.match(pop, /open_mode/);
  assert.match(pop, /upsert_view/);
  assert.match(pop, /saveDatabaseOptions\(\{ open_mode: mode \}\)/);
  assert.match(pop, /setTableViewOptions\("database", tableId, patch\)/);
  assert.doesNotMatch(app, /openViewsSettingsPopover[\s\S]{0,80}layoutNow === "table"/, "open mode section is layout-independent");
});

test("all layouts open rows through the configured page/modal/side-panel behavior", () => {
  assert.match(renderer, /function openDatabaseRow\(/);
  assert.match(renderer, /resolveOpenMode\(tableData && tableData\.open_mode/);
  const list = /const buildList = \(listRows\) => \{[\s\S]*?\n  \};/.exec(app)?.[0] ?? "";
  assert.match(list, /openDatabaseRow\(/);
  const card = /const card = \(row, tone = "gray"\) => \{[\s\S]*?\n    \};/.exec(app)?.[0] ?? "";
  assert.match(card, /openDatabaseRow\(/);
  const rowMenu = /function openRowMenu\([^)]*\)[\s\S]*?\n  \}/.exec(databaseRowMenus)?.[0] ?? "";
  assert.match(rowMenu, /openDatabaseRow\(/);
  const boardMenu = /function openBoardCardMenu\([^)]*\)[\s\S]*?\n  \}/.exec(databaseRowMenus)?.[0] ?? "";
  assert.match(boardMenu, /openDatabaseRow\(/);
});

test("modal and right side panel presentations share the page overlay with slide-in panel styling", () => {
  assert.match(renderer, /function openBoardCard\(/);
  assert.match(renderer, /mode:\s*(?:mode|presentation)|presentation/);
  assert.match(renderer, /card-modal-overlay/);
  assert.match(renderer, /card-modal-overlay panel|card-modal-panel/);
  assert.match(css, /\.card-modal-overlay\.panel/);
  assert.match(css, /\.card-modal-overlay\.panel \.card-modal-panel\s*\{[^}]*right:\s*0/);
  assert.match(css, /\.card-modal-overlay\.panel \.card-modal-panel\s*\{[^}]*width:\s*clamp\(/);
  assert.match(css, /@keyframes\s+card-panel-in/);
  assert.match(guide, /Open pages/);
  assert.match(guide, /right/i);
  assert.match(guide, /modal/i);
});
