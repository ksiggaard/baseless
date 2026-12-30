import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  TABLE_RENDER_CHUNK, TABLE_AUTOFIT_ROW_CAP, cellEditNeedsReload, tableChunkEnd,
} from "../electron/renderer/database-perf-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const databaseRowEdit = readFileSync(new URL("../electron/renderer/features/database-row-edit.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0106-database-table-editing-and-large-database-performance.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("database edit model decides when a cell edit needs a structural table reload", () => {
  const base = { layout: "table", defKeys: ["status", "Status"], defKey: "status" };
  assert.equal(cellEditNeedsReload({ ...base }), false, "plain table cell edit patches in place");
  assert.equal(cellEditNeedsReload({ ...base, layout: "board" }), true);
  assert.equal(cellEditNeedsReload({ ...base, layout: "calendar" }), true);
  assert.equal(cellEditNeedsReload({ ...base, filterFields: ["other"] }), false);
  assert.equal(cellEditNeedsReload({ ...base, filterFields: ["status"] }), true);
  assert.equal(cellEditNeedsReload({ ...base, sortFields: ["Status"] }), true);
  assert.equal(cellEditNeedsReload({ ...base, sessionSortKey: "Status" }), true);
  assert.equal(cellEditNeedsReload({ ...base, groupField: "status" }), true);
  assert.equal(cellEditNeedsReload({ ...base, groupField: "other" }), false);
  assert.equal(cellEditNeedsReload({ ...base, searchQuery: " abc " }), true);
  assert.equal(cellEditNeedsReload({ ...base, searchQuery: "   " }), false);
  assert.equal(cellEditNeedsReload({ ...base, hasComputedColumn: true }), true);
  assert.equal(cellEditNeedsReload({ ...base, hasRowFormatting: true }), true);
  assert.equal(cellEditNeedsReload({ layout: "table", defKey: "" }), true);
  assert.equal(TABLE_RENDER_CHUNK >= 50 && TABLE_RENDER_CHUNK <= 250, true);
  assert.equal(TABLE_AUTOFIT_ROW_CAP >= 30 && TABLE_AUTOFIT_ROW_CAP <= 150, true);
});

test("database row chunking computes the next rendered slice", () => {
  assert.equal(tableChunkEnd(0, 10, 100), 10);
  assert.equal(tableChunkEnd(0, 500, 120), 120);
  assert.equal(tableChunkEnd(120, 500, 120), 240);
  assert.equal(tableChunkEnd(480, 500, 120), 500);
  assert.equal(tableChunkEnd(500, 500, 120), 500);
});

test("table cell edits patch in place and skip full reloads when safe", () => {
  for (const token of [
    "TABLE_RENDER_CHUNK", "TABLE_AUTOFIT_ROW_CAP", "cellEditNeedsReload", "tableChunkEnd",
    "setLocalTableRowValue", "restoreLocalTableRowValues", "tableCellEditNeedsReload",
    "patchTableCellDom", "refreshTableSummaryCells", "commitTableCellValue",
    "observeDbRenderMore", "resetDbRenderMoreObserver",
  ]) {
    assert.ok((app + databaseRowEdit).includes(token), `app includes ${token}`);
  }
  const cellFn = /function renderEditableCell\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(cellFn, /"data-col-key": def\.key/);
  assert.match(cellFn, /await commitTableCellValue\(tableId, row, def, value\)/);
  const commitFn = /async function commitTableCellValue\([^)]*\)[\s\S]*?\n  \}/.exec(databaseRowEdit)?.[0] ?? "";
  assert.ok(commitFn, "found commitTableCellValue");
  assert.match(commitFn, /setLocalTableRowValue\(/);
  assert.match(commitFn, /patchTableCellDom\(/);
  assert.match(commitFn, /refreshTableSummaryCells\(/);
  assert.match(commitFn, /dbRequest\("set_cell"/);
  assert.match(commitFn, /restoreLocalTableRowValues\(localRefs\)/);
  assert.match(commitFn, /tableCellEditNeedsReload\(tableId, data, def\)/);
  assert.match(commitFn, /await reloadTable\(tableId\)/);
  const needsFn = /function tableCellEditNeedsReload\([^)]*\)[\s\S]*?\n  \}/.exec(databaseRowEdit)?.[0] ?? "";
  assert.match(needsFn, /cellEditNeedsReload\(\{/);
  assert.match(needsFn, /filterFields: filterIsEmpty\(f\) \? \[\] : \[\.\.\.filterFields\(f\)\]/);
  assert.match(needsFn, /hasComputedColumn: defs\.some/);
  assert.match(needsFn, /hasRowFormatting:/);
});

test("large tables render rows in chunks with auto-load and capped autofit measurement", () => {
  const gridFn = /const buildGrid = \(gridRows, opts = \{\}\) => \{[\s\S]*?\n  \};/.exec(app)?.[0] ?? "";
  assert.ok(gridFn, "found buildGrid");
  assert.match(gridFn, /table\.__dbRows = gridRows/);
  assert.match(gridFn, /tableChunkEnd\(rendered, rowCount, TABLE_RENDER_CHUNK\)/);
  assert.match(gridFn, /db-more-rows-row/);
  assert.match(gridFn, /db-more-rows-btn/);
  assert.match(gridFn, /observeDbRenderMore\(sentinel, loadMore\)/);
  assert.match(gridFn, /Show more rows/);
  const fitFn = /function fitResizeColumnsInTable\(table\) \{[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(fitFn, /TABLE_AUTOFIT_ROW_CAP/);
  assert.equal(((app + appShell).match(/resetDbRenderMoreObserver\(\)/g) || []).length >= 2, true, "observer cleaned up on full render/rerender");
  for (const sel of [".db-more-rows-row", ".db-more-rows-btn"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /large database|Show more rows/i);
  assert.match(adr, /commitTableCellValue/);
  assert.match(adr, /TABLE_RENDER_CHUNK/);
  assert.match(adrIndex, /0106-database-table-editing-and-large-database-performance\.md/);
});
