import assert from "node:assert/strict";
import { test } from "node:test";
import { sortTableRows, nextSort } from "../electron/renderer/table-sort.js";

const rows = [
  { id: "1", Name: "Cherry", Points: 3, Done: true },
  { id: "2", Name: "apple", Points: 10, Done: false },
  { id: "3", Name: "Banana", Points: null, Done: true },
  { id: "4", Name: "Apricot", Points: 3, Done: false },
];

test("sortTableRows asc/desc by text (case-insensitive), numbers, booleans; nulls last", () => {
  assert.deepEqual(sortTableRows(rows, "Name", "asc").map((r: any) => r.id), ["2", "4", "3", "1"]);
  assert.deepEqual(sortTableRows(rows, "Name", "desc").map((r: any) => r.id), ["1", "3", "4", "2"]);
  assert.deepEqual(sortTableRows(rows, "Points", "asc").map((r: any) => r.id).slice(0, 3), ["1", "4", "2"], "equal values keep original order (stable)");
  assert.deepEqual(sortTableRows(rows, "Points", "asc").map((r: any) => r.id), ["1", "4", "2", "3"], "null last");
  assert.deepEqual(sortTableRows(rows, "Points", "desc").map((r: any) => r.id), ["2", "1", "4", "3"], "null last in desc too");
  assert.deepEqual(sortTableRows(rows, "Done", "asc").map((r: any) => r.id), ["2", "4", "1", "3"]);
  // no sort spec → original (custom) order, same array contents
  assert.deepEqual(sortTableRows(rows, null, null).map((r: any) => r.id), ["1", "2", "3", "4"]);
  // input not mutated
  assert.deepEqual(rows.map((r) => r.id), ["1", "2", "3", "4"]);
});

test("sortTableRows handles arrays (multi-select) by joined text", () => {
  const r = [
    { id: "1", Tags: ["b"] },
    { id: "2", Tags: [] },
    { id: "3", Tags: ["a", "c"] },
  ];
  assert.deepEqual(sortTableRows(r, "Tags", "asc").map((x: any) => x.id), ["3", "1", "2"], "empty array is 'empty' (last)");
});

test("nextSort cycles none → asc → desc → none for the same column; a new column starts asc", () => {
  assert.deepEqual(nextSort(null, "Name"), { key: "Name", dir: "asc" });
  assert.deepEqual(nextSort({ key: "Name", dir: "asc" }, "Name"), { key: "Name", dir: "desc" });
  assert.equal(nextSort({ key: "Name", dir: "desc" }, "Name"), null);
  assert.deepEqual(nextSort({ key: "Name", dir: "desc" }, "Points"), { key: "Points", dir: "asc" });
  assert.equal(nextSort(null, "Name")?.key, "Name");
});
