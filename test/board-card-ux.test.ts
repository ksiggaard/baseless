import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { boardCardUsesModal } from "../electron/renderer/board-model.js";
import { listDisplayItems, normalizeListItems } from "../electron/renderer/list-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
const welcomeCardModal = readFileSync(new URL("../electron/renderer/features/welcome-card-modal.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const databaseRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");
const renderer = app + welcomeCardModal + appShell + databaseRowMenus;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

test("board cards open through the shared row overlay with outside-click and open-as-page wired", () => {
  assert.equal(boardCardUsesModal(1200), true);
  assert.equal(boardCardUsesModal(800), false);
  assert.match(renderer, /function openDatabaseRow\(/);
  assert.match(renderer, /function openBoardCard\(/);
  assert.match(renderer, /function renderCardModal\(/);
  assert.match(renderer, /function closeCardModal\(/);
  assert.match(app, /openDatabaseRow\(row\.page, data\)/);
  assert.match(renderer, /class: "card-modal-overlay"/);
  assert.match(renderer, /if \(e\.target === overlay\) closeCardModal\(\)/);
  assert.match(renderer, /function openCardAsPage\(/);
  assert.match(renderer, /card-modal-open-page/);
  assert.match(renderer, /openCardAsPage\(\)/);
  assert.doesNotMatch(app, /state\.cardModal\.fullscreen/);
  assert.match(css, /body:has\(\.card-modal-overlay\) \.cover-picker/);
  const renderModal = /function renderCardModal\(\)[\s\S]*?\n  \}/.exec(welcomeCardModal)?.[0] ?? "";
  assert.ok(renderModal, "found renderCardModal");
  assert.doesNotMatch(renderModal, /card-modal-title/, "toolbar has no duplicate title; title lives in the page content");
  assert.doesNotMatch(app, /querySelector\("\.card-modal-title"\)/, "title updates do not target a toolbar title");
  assert.doesNotMatch(css, /\.card-modal-title\s*\{/, "no toolbar title styles");
});

test("modal page keeps favorite, page menu, cover and icon actions reachable above the modal", () => {
  assert.match(renderer, /function renderCardModalToolbar\(/);
  const toolbar = /function renderCardModalToolbar\([\s\S]*?\n  \}/.exec(welcomeCardModal)?.[0] ?? "";
  assert.ok(toolbar, "found renderCardModalToolbar");
  assert.match(toolbar, /favoriteStarButton\("page"/);
  assert.match(toolbar, /openElementMenu\(e, "page"/);
  const renderModal = /function renderCardModal\(\)[\s\S]*?\n  \}/.exec(welcomeCardModal)?.[0] ?? "";
  assert.match(renderModal, /renderCardModalToolbar\(/);
  assert.match(toolbar, /openCardAsPage/);
  const rerender = /function rerenderMain\(\) \{[\s\S]*?\n  \}/.exec(appShell)?.[0] ?? "";
  assert.match(rerender, /renderCardModalToolbar/);
  assert.match(app, /Change icon…/);
  const menu = /function renderPageMenu\(\) \{[\s\S]*?\n  \}/.exec(pageMenu)?.[0] ?? "";
  assert.match(menu, /Add cover|Change cover/);
  assert.match(menu, /openIconPicker/);
  assert.match(css, /\.card-modal-overlay\s*\{[^}]*z-index:\s*100/);
  assert.match(css, /body:has\(\.card-modal-overlay\)[^{]*\{[^}]*z-index:\s*1[12]0/);
  assert.match(css, /\.card-modal-body \.view-icon-row \.icon-btn/);
});

test("board cards use one Cards overlay without column visibility", () => {
  const dlg = /function openBoardCardsDialog\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(dlg, "found openBoardCardsDialog");
  assert.doesNotMatch(app, /function openBoardSetupDialog|function openBoardOptionsDialog/);
  assert.doesNotMatch(dlg, /"Base on"|baseSel|boardBaseColumns/);
  assert.match(dlg, /Card size/);
  assert.match(dlg, /Show the page cover image/);
  assert.match(dlg, /colored cards/i);
  assert.match(dlg, /Visible properties/);
  assert.doesNotMatch(dlg, /Columns \(above the line|colsHost|hidden_options/, "column visibility is not a card option");
  assert.doesNotMatch(dlg, /title: "Move up"|title: "Move down"/, "no up/down reorder buttons");
  assert.doesNotMatch(dlg, /check to show|uncheck to hide/, "no checkbox wording");
  assert.match(dlg, /above the line/);
  assert.match(dlg, /drag_indicator/);
  assert.match(dlg, /dividerRowEl\(/);
  assert.match(dlg, /propsHost/);
  const pop = /function openViewsSettingsPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(pop, "found openViewsSettingsPopover");
  assert.match(pop, /Card options/);
  assert.match(pop, /Column options/);
  assert.match(pop, /openBoardCardsDialog\(tableId, d\)/);
  assert.match(pop, /openBoardColumnsDialog\(tableId, d\)/);
  assert.doesNotMatch(pop, /Board property…|Board options…|openBoardSetupDialog|openBoardOptionsDialog/);
  assert.match(app, /openBoardColumnsDialog\(tableId, data, \{ layout: true \}\)/);
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  assert.match(guide, /Card options/);
  assert.match(guide, /Column options/);
  assert.doesNotMatch(guide, /Board property…|Board options…/);
});

test("board column visibility/order has its own Columns dialog with divider drag list", () => {
  const dlg = /function openBoardColumnsDialog\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(dlg, "found openBoardColumnsDialog");
  assert.doesNotMatch(dlg, /title: "Move up"|title: "Move down"/);
  assert.match(dlg, /above the line/);
  assert.match(dlg, /drag_indicator/);
  assert.match(dlg, /dividerRowEl\(/);
  assert.match(dlg, /colsHost/);
  assert.match(dlg, /hidden_options/);
  assert.match(dlg, /order: colOrder/);
  assert.match(dlg, /"Base on"/);
  assert.match(dlg, /baseSel/);
  assert.match(dlg, /boardBaseColumns/);
  assert.match(dlg, /Back/);
});

test("database view menu and toolbar buttons use icons, with icon-only where appropriate", () => {
  const pop = /function openViewsSettingsPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(pop, "found openViewsSettingsPopover");
  for (const icon of ["table_chart", "format_list_bulleted", "view_kanban", "description", "picture_in_picture", "view_sidebar", "cards", "view_column"]) {
    assert.ok(pop.includes(`"${icon}"`), `view menu uses icon ${icon}`);
  }
  const viewBar = /function renderDbViewBar\(tableId, data, addRow = null\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(viewBar, "found renderDbViewBar");
  assert.match(viewBar, /db-filter-clear[\s\S]*?"filter_alt_off"/);
  assert.match(css, /\.views-settings-opt\s*\{[^}]*display:\s*inline-flex/);
});

test("list layout uses divider drag visibility and supports hidden spacers/separators", () => {
  const dlg = /function openListLayoutPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(dlg, "found openListLayoutPopover");
  assert.doesNotMatch(dlg, /list-layout-eye/);
  assert.match(dlg, /list-layout-divider/);
  assert.match(dlg, /\+ Spacer/);
  assert.match(dlg, /\+ Flexible spacer/);
  assert.match(dlg, /\+ Separator/);
  const defs = [{ key: "title" }, { key: "a" }];
  const items = [{ kind: "spacer", width: 12, hidden: true }, { kind: "separator", hidden: true }, { kind: "column", key: "a" }];
  assert.deepEqual(normalizeListItems(items, defs), [
    { kind: "spacer", width: 12, hidden: true },
    { kind: "separator", hidden: true },
    { kind: "column", key: "a", hidden: false },
  ]);
  assert.deepEqual(listDisplayItems(items, defs), [{ kind: "column", key: "a", hidden: false }]);
});

test("board card opens from any left click, not a special title button, and right-click only opens the menu", () => {
  const card = /const card = \(row, tone = "gray"\) => \{[\s\S]*?\n    \};/.exec(app)?.[0] ?? "";
  assert.ok(card, "found board card renderer");
  assert.match(card, /onclick:/);
  assert.match(card, /openDatabaseRow\(row\.page, data\)/);
  assert.match(card, /ondragstart:/);
  assert.match(card, /oncontextmenu:/);
  assert.match(card, /openBoardCardMenu\(e, row/);
  assert.doesNotMatch(card, /db-board-card-title-btn/, "title is not a special button");
  assert.doesNotMatch(app, /db-board-card-title-btn/);
  assert.doesNotMatch(css, /db-board-card-title-btn/);
});

test("right-clicking a board card opens a card context menu with Delete card and Move card to column submenu", () => {
  const fn = /function openBoardCardMenu\([^)]*\)[\s\S]*?\n  \}/.exec(databaseRowMenus)?.[0] ?? "";
  assert.ok(fn, "found openBoardCardMenu");
  assert.match(fn, /"Open page"|"Open card"/);
  assert.match(fn, /"Delete card"/);
  assert.match(fn, /"Move card to column"/);
  assert.match(fn, /board-card-submenu/);
  assert.match(fn, /dbRequest\("set_cell", \{ rowId: row\.id, key: move\.key/);
  assert.match(fn, /dbRequest\("delete_row"/);
  assert.match(fn, /reloadTable\(tableId\)/);
  assert.match(fn, /board-card-menu/);
  const card = /const card = \(row, tone = "gray"\) => \{[\s\S]*?\n    \};/.exec(app)?.[0] ?? "";
  assert.match(card, /visibleNames/, "card passes board column names to the menu");
  assert.match(card, /boardBaseDef\.key/, "card passes the board base column key");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  assert.match(guide, /right-click.*card|Delete card/i);
  assert.match(guide, /Move card to column/);
});
