import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  createTable, parseTable, serializeTable, setCellText, cellText,
  setColumnType, setColumnSort, parseColumnOptions, TABLE_COLUMN_TYPES,
} from "../electron/renderer/table-block.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const tableBlock = readFileSync(new URL("../electron/renderer/features/table-block-view.ts", import.meta.url), "utf8");
const renderer = app + tableBlock;
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");

test("table columns remember their type, options, decimals and sort across serialization", () => {
  assert.deepEqual([...TABLE_COLUMN_TYPES], ["text", "select", "multi_select", "date", "number", "url", "email"]);
  let m = createTable(3, 5);
  m = setColumnType(m, 0, "select", { options: ["Open", "Done"] });
  m = setColumnType(m, 1, "multi_select", { options: ["A", "B", "C"] });
  m = setColumnType(m, 2, "number", { decimals: 2 });
  m = setColumnType(m, 3, "url");
  m = setColumnType(m, 4, "email");
  const back = parseTable(serializeTable(m));
  assert.equal(back.columns[0]?.type, "select");
  assert.deepEqual(back.columns[0]?.options, ["Open", "Done"]);
  assert.equal(back.columns[1]?.type, "multi_select");
  assert.deepEqual(back.columns[1]?.options, ["A", "B", "C"]);
  assert.equal(back.columns[2]?.type, "number");
  assert.equal(back.columns[2]?.decimals, 2);
  assert.equal(back.columns[3]?.type, "url");
  assert.equal(back.columns[4]?.type, "email");
  // Switching back to text clears type-specific settings.
  m = setColumnType(back, 0, "text");
  assert.equal(m.columns[0]?.type, undefined);
  assert.equal(m.columns[0]?.options, undefined);
  assert.equal(m.columns[0]?.decimals, undefined);
});

test("parseColumnOptions splits a semicolon list and trims/dedupes", () => {
  assert.deepEqual(parseColumnOptions("Open; Done ; ; Open"), ["Open", "Done"]);
  assert.deepEqual(parseColumnOptions(""), []);
});

test("sorting a column reorders data rows stably and custom order restores it", () => {
  let m = createTable(4, 1);
  const ck = m.columns[0]!.key;
  m = setCellText(m, m.rows[0]!.id, ck, "b");
  m = setCellText(m, m.rows[1]!.id, ck, "a");
  m = setCellText(m, m.rows[2]!.id, ck, "b");
  m = setCellText(m, m.rows[3]!.id, ck, "c");
  const original = m.rows.map((r: any) => cellText(m, r.id, ck));
  m = setColumnSort(m, 0, "asc");
  assert.equal(m.columns[0]?.sort, "asc");
  assert.deepEqual(m.rows.map((r: any) => cellText(m, r.id, ck)), ["a", "b", "b", "c"]);
  m = setColumnSort(m, 0, "desc");
  assert.equal(m.columns[0]?.sort, "desc");
  assert.deepEqual(m.rows.map((r: any) => cellText(m, r.id, ck)), ["c", "b", "b", "a"]);
  m = setColumnSort(m, 0, null);
  assert.equal(m.columns[0]?.sort, undefined);
  assert.deepEqual(m.rows.map((r: any) => cellText(m, r.id, ck)), original, "custom order restored");
});

test("sorting respects number types and keeps a header row first", () => {
  let m = createTable(4, 1);
  m = { ...m, headerRow: true };
  m = setColumnType(m, 0, "number", { decimals: 1 });
  const ck = m.columns[0]!.key;
  m = setCellText(m, m.rows[0]!.id, ck, "Amount");
  m = setCellText(m, m.rows[1]!.id, ck, "10");
  m = setCellText(m, m.rows[2]!.id, ck, "2.5");
  m = setCellText(m, m.rows[3]!.id, ck, "100");
  m = setColumnSort(m, 0, "asc");
  assert.deepEqual(m.rows.map((r: any) => cellText(m, r.id, ck)), ["Amount", "2.5", "10", "100"]);
  m = setColumnSort(m, 0, "desc");
  assert.deepEqual(m.rows.map((r: any) => cellText(m, r.id, ck)), ["Amount", "100", "10", "2.5"]);
});

test("table block renders typed cell controls and exposes column type/sort submenus", () => {
  assert.match(renderer, /function tableTypeSubmenu\(/);
  assert.match(renderer, /function tableSortSubmenu\(/);
  assert.match(renderer, /setColumnType\(/);
  assert.match(renderer, /setColumnSort\(/);
  for (const token of ["Select", "Multi-select", "Date", "Number", "URL", "Email"]) {
    assert.ok(renderer.includes(token), `table type list includes ${token}`);
  }
  assert.match(renderer, /table-cell-control/);
  assert.match(renderer, /Custom order/);
  assert.match(renderer, /Ascending/);
  assert.match(renderer, /Descending/);
});

test("guide explains table column types and sorting", () => {
  assert.match(guide, /column type/i);
  assert.match(guide, /semicolon|semi-colon/i);
  assert.match(guide, /sort/i);
});
