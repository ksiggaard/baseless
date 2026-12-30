import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { viewTabItems, shouldCollapseViewTabs } from "../electron/renderer/view-tabs-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0096-compact-horizontal-view-tabs.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("view tab items include all pages and saved views with active state and counts", () => {
  const data = {
    all_rows_count: 57,
    views: [
      { id: "V1", name: "Status board", count: 57, layout: "board" },
      { id: "V2", name: "Timeline", count: 57, layout: "timeline" },
    ],
  };
  const items = viewTabItems(data, "V1");
  assert.deepEqual(items.map((x: any) => [x.id, x.label, x.count, x.active]), [
    [null, "All pages", 57, false],
    ["V1", "Status board", 57, true],
    ["V2", "Timeline", 57, false],
  ]);
  assert.equal(items[0]!.view, null);
  assert.equal(items[1]!.view.id, "V1");
  assert.equal(viewTabItems(data, null)[0]!.active, true);
  const hiddenAll = viewTabItems({ ...data, hide_all_rows: true }, "V2");
  assert.deepEqual(hiddenAll.map((x: any) => x.id), ["V1", "V2"]);
  // When there are no saved views, All pages stays even if hide_all_rows is set.
  assert.equal(viewTabItems({ hide_all_rows: true, views: [], all_rows_count: 2 }, null).length, 1);
  assert.deepEqual(viewTabItems({}, null).map((x: any) => x.id), [null]);
});

test("horizontal view tabs collapse only when they would overflow the available width", () => {
  assert.equal(shouldCollapseViewTabs({ horizontal: false, naturalWidth: 900, availableWidth: 300 }), false);
  assert.equal(shouldCollapseViewTabs({ horizontal: true, naturalWidth: 700, availableWidth: 720 }), false);
  assert.equal(shouldCollapseViewTabs({ horizontal: true, naturalWidth: 721, availableWidth: 720 }), true);
  assert.equal(shouldCollapseViewTabs({ horizontal: true, naturalWidth: 700, availableWidth: 0 }), false);
  assert.equal(shouldCollapseViewTabs({ horizontal: true, naturalWidth: NaN, availableWidth: 500 }), false);
});

test("renderer renders a compact expandable view picker when horizontal tabs do not fit", () => {
  assert.match(app, /import \{[^}]*viewTabItems[^}]*shouldCollapseViewTabs[^}]*\} from "\.\/view-tabs-model\.js"/);
  const fn = /function renderDbViewTabs\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(fn, "found renderDbViewTabs");
  for (const token of ["viewTabItems(", "db-view-picker", "db-view-picker-btn", "db-view-picker-label", "expand_more", "aria-haspopup", "openViewPicker("]) {
    assert.ok(fn.includes(token), `renderDbViewTabs contains ${token}`);
  }
  assert.match(fn, /if \(position === "left"\) \{[\s\S]*?databaseGroupList\(tableId, data\)/, "group index still only for vertical tabs");
  for (const token of [
    "let viewPicker", "function openViewPicker(", "function closeViewPicker(", "db-view-picker-menu",
    "db-view-picker-item", "db-view-picker-option", "db-view-picker-dots", "menuitemradio", "aria-checked",
    "openViewMenu(entry.view", "selectTableView(tableId, entry.id)", "syncCompactViewTabs",
    "setupViewTabsResponsive", "queueViewTabsResponsive", "db-view-tabs-measuring", "is-compact",
    "shouldCollapseViewTabs(", "ResizeObserver",
  ]) {
    assert.ok(app.includes(token), `app includes ${token}`);
  }
  assert.ok(((app + appShell).match(/queueViewTabsResponsive\(\)/g) || []).length >= 2, "render and rerenderMain schedule tab measurement");
  assert.match(appShell, /function render\(\) \{[\s\S]*?queueViewTabsResponsive\(\)/);
  assert.match(appShell, /function rerenderMain\(\) \{[\s\S]*?queueViewTabsResponsive\(\)/);
  assert.ok(existsSync(new URL("../electron/renderer/view-tabs-model.d.ts", import.meta.url)));
});

test("compact view picker CSS takes one row and exposes an expandable menu", () => {
  const top = /\.db-view-tabs\.top\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(top, /flex-wrap:\s*nowrap/, "top tabs never wrap onto multiple rows");
  const narrow = css.slice(css.indexOf("@container main (max-width: 780px)"));
  assert.match(narrow, /\.db-view-tabs\.left\s*\{[^}]*flex-wrap:\s*nowrap/, "narrow left tabs do not wrap");
  for (const sel of [
    ".db-view-picker", ".db-view-tabs.is-compact .db-view-tab", ".db-view-tabs.is-compact .db-view-picker",
    ".db-view-picker-btn", ".db-view-picker-label", ".db-view-picker-chevron", ".db-view-picker-menu",
    ".db-view-picker-item", ".db-view-picker-option", ".db-view-picker-dots", ".db-view-tabs.db-view-tabs-measuring",
  ]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(css, /\.db-view-tabs\.is-compact \.db-view-tab\s*\{[^}]*display:\s*none/);
  assert.match(css, /\.db-view-tabs\.is-compact \.db-view-picker\s*\{[^}]*display:\s*inline-flex/);
  assert.match(css, /\.db-view-picker-menu\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /\.db-view-picker-btn\s*\{[^}]*max-width:[^;]*100%/, "compact trigger can shrink to narrow widths");
  assert.match(guide, /compact|expand/i);
  assert.match(guide, /overflow|do not fit|does not fit/i);
  assert.match(guide, /view selector|picker|menu/i);
  assert.match(adr, /compact/i);
  assert.match(adr, /overflow/i);
  assert.match(adrIndex, /0096-compact-horizontal-view-tabs\.md/);
});
