import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createTable, parseTable, serializeTable, cellText, setCellText,
  insertRow, deleteRow, insertCol, deleteCol, setColWidth, setRowHeight,
  toggleHeaderRow, toggleHeaderCol, mergeCells, splitCell, cellCoverage, isMerged, rowIds, colKeys,
} from "../electron/renderer/table-block.js";

test("createTable makes the requested rows and columns with unique keys/ids", () => {
  const m = createTable(3, 4);
  assert.equal(m.rows.length, 3);
  assert.equal(m.columns.length, 4);
  assert.equal(new Set(m.rows.map((r: any) => r.id)).size, 3);
  assert.equal(new Set(m.columns.map((c: any) => c.key)).size, 4);
  assert.equal(m.headerRow, false);
  assert.equal(m.headerCol, false);
  assert.deepEqual(m.merges, []);
  assert.deepEqual(m.cells, {});
});

test("serialize/parse round-trip keeps widths, heights, headers, cells, merges", () => {
  let m = createTable(2, 2);
  m = setColWidth(m, 0, 180);
  m = setRowHeight(m, 1, 48);
  m = toggleHeaderRow(m);
  m = toggleHeaderCol(m);
  m = setCellText(m, m.rows[0]!.id, m.columns[0]!.key, "**Name**");
  m = setCellText(m, m.rows[1]!.id, m.columns[1]!.key, "see [[DOC-1]]");
  const text = serializeTable(m);
  const back = parseTable(text);
  assert.deepEqual(back, m);
  assert.equal(back.columns[0]?.width, 180);
  assert.equal(back.rows[1]?.height, 48);
  assert.equal(back.headerRow, true);
  assert.equal(back.headerCol, true);
  assert.equal(cellText(back, back.rows[0]!.id, back.columns[0]!.key), "**Name**");
});

test("table models remember a block-level full_width flag across serialization", () => {
  let m = createTable(2, 2);
  assert.equal(m.full_width, false);
  m = { ...m, full_width: true };
  const back = parseTable(serializeTable(m));
  assert.equal(back.full_width, true);
  const off = parseTable(serializeTable({ ...back, full_width: false }));
  assert.equal(off.full_width, false);
});

test("parseTable tolerates garbage and returns a default table", () => {
  const m = parseTable("not json");
  assert.ok(m.rows.length >= 1 && m.columns.length >= 1);
  assert.deepEqual(m.merges, []);
  const empty = parseTable("");
  assert.equal(empty.headerRow, false);
  const m2 = parseTable("{}");
  assert.ok(m2.rows.length >= 1 && m2.columns.length >= 1);
});

test("rows and columns can be inserted and deleted; cells follow their row/col keys", () => {
  let m = createTable(3, 3);
  m = setCellText(m, m.rows[1]!.id, m.columns[1]!.key, "B2");
  const r1id = m.rows[1]!.id;
  m = insertRow(m, 1);
  assert.equal(m.rows.length, 4);
  // the original row shifted down to index 2 and kept its text
  assert.equal(m.rows[2]!.id, r1id);
  assert.equal(cellText(m, r1id, m.columns[1]!.key), "B2");
  m = deleteRow(m, 2);
  assert.equal(m.rows.length, 3);
  assert.equal(cellText(m, r1id, m.columns[1]!.key), "");
  // cols
  const ck = m.columns[1]!.key;
  m = setCellText(m, m.rows[0]!.id, ck, "head");
  m = insertCol(m, 1);
  assert.equal(m.columns.length, 4);
  assert.equal(m.columns[2]?.key, ck);
  assert.equal(cellText(m, m.rows[0]!.id, ck), "head");
  m = deleteCol(m, 2);
  assert.equal(m.columns.length, 3);
  assert.equal(cellText(m, m.rows[0]!.id, ck), "");
  // cannot delete the last row/col
  let one = createTable(1, 1);
  assert.equal(deleteRow(one, 0).rows.length, 1);
  assert.equal(deleteCol(one, 0).columns.length, 1);
});

test("widths and heights set per column / row", () => {
  let m = createTable(2, 2);
  m = setColWidth(m, 1, 220);
  assert.equal(m.columns[1]?.width, 220);
  m = setColWidth(m, 1, 10); // clamped to a minimum
  assert.ok((m.columns[1]?.width ?? 0) >= 40);
  m = setRowHeight(m, 0, 60);
  assert.equal(m.rows[0]?.height, 60);
  m = setRowHeight(m, 0, 2);
  assert.ok((m.rows[0]?.height ?? 0) >= 24);
  m = setColWidth(m, 1, null);
  assert.equal(m.columns[1]?.width, undefined);
});

test("header toggles", () => {
  let m = createTable(2, 2);
  m = toggleHeaderRow(m); assert.equal(m.headerRow, true);
  m = toggleHeaderRow(m); assert.equal(m.headerRow, false);
  m = toggleHeaderCol(m); assert.equal(m.headerCol, true);
});

test("mergeCells merges a rectangle, keeps top-left text, and clears covered cells; splitCell restores", () => {
  let m = createTable(3, 3);
  const [r0, r1] = m.rows as any[]; const [c0, c1, c2] = m.columns as any[];
  m = setCellText(m, r0.id, c0.key, "TL");
  m = setCellText(m, r0.id, c1.key, "gone");
  m = setCellText(m, r1.id, c1.key, "gone2");
  m = mergeCells(m, 0, 0, 1, 1); // 2x2 merge at (0,0)
  assert.deepEqual(m.merges, [{ row: 0, col: 0, rowspan: 2, colspan: 2 }]);
  assert.equal(cellText(m, r0.id, c0.key), "TL");
  assert.equal(cellText(m, r0.id, c1.key), "");
  assert.equal(cellText(m, r1.id, c1.key), "");
  // coverage
  const cov = cellCoverage(m);
  assert.deepEqual(cov.byTop.get("0|0"), { rowspan: 2, colspan: 2 });
  assert.equal(cov.covered.has("0|1"), true);
  assert.equal(cov.covered.has("1|0"), true);
  assert.equal(cov.covered.has("1|1"), true);
  assert.equal(cov.covered.has("0|2"), false);
  assert.equal(isMerged(m, 0, 0), true);
  assert.equal(isMerged(m, 0, 2), false);
  // reject merging over an existing merge's cells
  const bad = mergeCells(m, 0, 0, 2, 2);
  assert.deepEqual(bad.merges, m.merges, "overlapping merge rejected");
  // a second disjoint merge is fine
  m = mergeCells(m, 0, 2, 2, 2);
  assert.equal(m.merges.length, 2);
  // split restores the first merge
  m = splitCell(m, 0, 0);
  assert.equal(m.merges.length, 1);
  assert.equal(isMerged(m, 0, 0), false);
  // merge normalizes reversed coordinates
  let n = createTable(2, 2);
  n = mergeCells(n, 1, 1, 0, 0);
  assert.deepEqual(n.merges, [{ row: 0, col: 0, rowspan: 2, colspan: 2 }]);
});

test("deleting a row/col adjusts or drops merges that touch it", () => {
  let m = createTable(4, 4);
  m = mergeCells(m, 1, 1, 2, 2); // rows 1-2, cols 1-2
  // delete a row inside the merge: rowspan shrinks
  let d = deleteRow(m, 1);
  assert.equal(d.merges.length, 1);
  assert.equal(d.merges[0]?.rowspan, 1);
  assert.equal(d.merges[0]?.row, 1, "merge row index shifts up by one");
  // delete a row outside: merge unaffected
  let d2 = deleteRow(m, 0);
  assert.equal(d2.merges[0]?.row, 0);
  assert.equal(d2.merges[0]?.rowspan, 2);
  // delete the row containing the merge start: the horizontal merge survives at the new row
  let d3 = deleteRow(m, 1);
  assert.deepEqual(d3.merges, [{ row: 1, col: 1, rowspan: 1, colspan: 2 }]);
});

test("rowIds/colKeys helpers and structural immutability", () => {
  const m = createTable(2, 2);
  assert.deepEqual(rowIds(m), m.rows.map((r: any) => r.id));
  assert.deepEqual(colKeys(m), m.columns.map((c: any) => c.key));
  const before = JSON.stringify(m);
  insertRow(m, 0); deleteCol(m, 0); mergeCells(m, 0, 0, 1, 1);
  assert.equal(JSON.stringify(m), before, "operations do not mutate the input model");
});

import { clampTableSize, TABLE_MAX_ROWS, TABLE_MAX_COLS } from "../electron/renderer/table-block.js";
test("clampTableSize bounds the grid-picker size", () => {
  assert.deepEqual(clampTableSize(0, 0), { rows: 1, cols: 1 });
  assert.deepEqual(clampTableSize(3, 4), { rows: 3, cols: 4 });
  assert.deepEqual(clampTableSize(999, 999), { rows: TABLE_MAX_ROWS, cols: TABLE_MAX_COLS });
  assert.deepEqual(clampTableSize(NaN, 2), { rows: 3, cols: 2 }, "NaN rows falls back to the default 3");
});

import { duplicateCol, duplicateRow, clearCol, clearRow } from "../electron/renderer/table-block.js";
test("duplicateCol inserts a copy of the column (keys/widths/values) after it", () => {
  let m = createTable(2, 2);
  const cols = m.columns as any[];
  m = setColWidth(m, 0, 150);
  m = setCellText(m, m.rows[0]!.id, cols[0].key, "A");
  m = setCellText(m, m.rows[1]!.id, cols[0].key, "B");
  m = duplicateCol(m, 0);
  assert.equal(m.columns.length, 3);
  assert.equal(m.columns[1]!.width, 150, "copy keeps the width");
  assert.notEqual(m.columns[1]!.key, cols[0].key, "new key");
  assert.equal(m.columns[2]!.key, cols[1]!.key, "following column shifted");
  assert.equal(cellText(m, m.rows[0]!.id, m.columns[1]!.key), "A");
  assert.equal(cellText(m, m.rows[1]!.id, m.columns[1]!.key), "B");
});
test("duplicateRow inserts a copy of the row after it", () => {
  let m = createTable(2, 2);
  const r0 = m.rows[0]!;
  m = setRowHeight(m, 0, 44);
  m = setCellText(m, r0.id, m.columns[1]!.key, "X");
  m = duplicateRow(m, 0);
  assert.equal(m.rows.length, 3);
  assert.equal(m.rows[1]!.height, 44);
  assert.notEqual(m.rows[1]!.id, r0.id);
  assert.equal(cellText(m, m.rows[1]!.id, m.columns[1]!.key), "X");
});
test("clearCol / clearRow clear the cells but keep structure and merges", () => {
  let m = createTable(2, 2);
  m = setCellText(m, m.rows[0]!.id, m.columns[0]!.key, "A");
  m = setCellText(m, m.rows[0]!.id, m.columns[1]!.key, "B");
  m = setCellText(m, m.rows[1]!.id, m.columns[0]!.key, "C");
  const c = clearCol(m, 0);
  assert.equal(cellText(c, m.rows[0]!.id, m.columns[0]!.key), "");
  assert.equal(cellText(c, m.rows[1]!.id, m.columns[0]!.key), "");
  assert.equal(cellText(c, m.rows[0]!.id, m.columns[1]!.key), "B");
  const r = clearRow(m, 0);
  assert.equal(cellText(r, m.rows[0]!.id, m.columns[0]!.key), "");
  assert.equal(cellText(r, m.rows[0]!.id, m.columns[1]!.key), "");
  assert.equal(cellText(r, m.rows[1]!.id, m.columns[0]!.key), "C");
  assert.equal(c.columns.length, 2);
  assert.equal(r.rows.length, 2);
});

import { moveCell } from "../electron/renderer/table-block.js";
test("moveCell follows the direction: down/up stay in the column, left/right in the row", () => {
  const m = createTable(3, 3);
  assert.deepEqual(moveCell(m, 0, 1, "down"), { r: 1, c: 1 });
  assert.deepEqual(moveCell(m, 1, 1, "up"), { r: 0, c: 1 });
  assert.deepEqual(moveCell(m, 1, 0, "right"), { r: 1, c: 1 });
  assert.deepEqual(moveCell(m, 1, 2, "left"), { r: 1, c: 1 });
  // vertical edges → blocks
  assert.equal(moveCell(m, 2, 1, "down"), "next-block");
  assert.equal(moveCell(m, 0, 1, "up"), "prev-block");
  // horizontal edges → null
  assert.equal(moveCell(m, 1, 0, "left"), null);
  assert.equal(moveCell(m, 1, 2, "right"), null);
});

test("moveCell respects merged cells (spanning rows/columns)", () => {
  let m = createTable(3, 3);
  m = mergeCells(m, 0, 0, 1, 1); // 2x2 merge at rows 0-1 cols 0-1
  // from the merged cell going down lands at row 2, same column 0
  assert.deepEqual(moveCell(m, 0, 0, "down"), { r: 2, c: 0 });
  assert.deepEqual(moveCell(m, 0, 0, "right"), { r: 0, c: 2 });
  // from (2,0) going up lands on the merged cell top-left
  assert.deepEqual(moveCell(m, 2, 0, "up"), { r: 0, c: 0 });
  // from (0,2) left lands on merged top-left
  assert.deepEqual(moveCell(m, 0, 2, "left"), { r: 0, c: 0 });
});

import { nearAddButton } from "../electron/renderer/table-block.js";
test("nearAddButton picks only the closest add button when the pointer is near it", () => {
  const row = { left: 100, right: 500, top: 200, bottom: 222 };
  const col = { left: 520, right: 540, top: 40, bottom: 190 };
  // Pointer right next to the col button → col only
  assert.equal(nearAddButton({ x: 548, y: 100 }, row, col, 24), "col");
  // Pointer near the row button → row only
  assert.equal(nearAddButton({ x: 300, y: 230 }, row, col, 24), "row");
  // Pointer in the middle of the table (far from both) → null
  assert.equal(nearAddButton({ x: 300, y: 120 }, row, col, 24), null);
  // Pointer near both (both within 24) → the closer one wins
  assert.equal(nearAddButton({ x: 515, y: 198 }, row, col, 24), "col");
  assert.equal(nearAddButton({ x: 505, y: 205 }, row, col, 24), "row");
  // No buttons → null
  assert.equal(nearAddButton({ x: 0, y: 0 }, null, null, 24), null);
});
