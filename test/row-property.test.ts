import assert from "node:assert/strict";
import { test } from "node:test";
import { rowValue } from "../electron/renderer/row-value.js";
import { applyFilter, groupRows, sortRows } from "../electron/renderer/filter-model.js";

function rng(seed: number) {
  let s = BigInt(seed) * 6364136223846793005n + 1442695040888963407n;
  return () => {
    s = (s * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n);
    return Number(s >> 11n);
  };
}

test("generated rows keep metadata separate across rowValue/filter/sort/group", () => {
  const defs = [
    { key: "title", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
    { key: "id", label: "ID", field_type: "scalar", config: { prop_type: "text" } },
    { key: "code", label: "Code", field_type: "scalar", config: { prop_type: "text" } },
    { key: "stage", label: "Stage", field_type: "scalar", config: { prop_type: "select" } },
    { key: "page_2", label: "Page", field_type: "scalar", config: { prop_type: "text" } },
  ];
  for (let seed = 1; seed <= 25; seed++) {
    const next = rng(seed);
    const rows: any[] = [];
    const count = 4 + (next() % 5);
    for (let i = 0; i < count; i++) {
      // Deliberately reverse the ID value against the metadata row id so a
      // metadata fallback would sort/filter/group differently.
      const idValue = `G-${String(9000 - i * 37 - seed)}`;
      rows.push({
        id: `ROW-${String(i).padStart(4, "0")}`,
        page: `DOC-${seed}-${i}`,
        private: i % 2 === 0,
        Name: `Row ${seed}-${i}`,
        ID: idValue,
        Code: `C${seed}-${i}`,
        Stage: i % 2 ? "Doing" : "Todo",
        Page: `p${i}`,
      });
    }
    for (const row of rows) {
      const idDef = defs.find((d) => d.key === "id");
      const pageDef = defs.find((d) => d.key === "page_2");
      assert.equal(rowValue(row, idDef), row.ID);
      assert.equal(rowValue(row, pageDef), row.Page);
      assert.equal(rowValue({ id: row.id, page: row.page }, pageDef), null, "missing Page label does not read page metadata");
      assert.equal(rowValue({ ...row, ID: null }, idDef), null, "null ID cell does not fall back to ROW id");
    }
    // Filter by ID column must match only the cell value, never row metadata ids.
    const target = rows[next() % rows.length];
    const filtered = applyFilter(rows, {
      combinator: "and",
      children: [{ field: "id", op: "=", value: target.ID }],
    } as any, defs as any);
    assert.deepEqual(filtered.map((r) => r.id), [target.id], `seed ${seed}`);
    const empty = applyFilter(rows, {
      combinator: "and",
      children: [{ field: "id", op: "is_empty", value: "" }],
    } as any, defs as any);
    assert.equal(empty.length, 0, `seed ${seed}: metadata row ids are not ID cell values`);
    // Sort by ID column follows the generated ID values.
    const sorted = sortRows(rows, [{ field: "id", direction: "asc" }] as any, defs as any);
    const expectedIds = rows.slice().sort((a, b) => String(a.ID).localeCompare(String(b.ID), undefined, { sensitivity: "base", numeric: true })).map((r) => r.id);
    assert.deepEqual(sorted.map((r) => r.id), expectedIds, `seed ${seed}`);
    // Group by ID column groups by generated ID cell values, not row metadata ids.
    const groups = groupRows(rows, { field: "id" }, defs as any);
    assert.equal(groups.length, rows.length, `seed ${seed}`);
    assert.deepEqual(groups.map((g: any) => g.label).sort(), rows.map((r) => r.ID).sort(), `seed ${seed}`);
  }
});
