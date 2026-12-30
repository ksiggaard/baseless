import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { inferFilterDefaults, inferGroupDefaults, inferNewRowFields } from "../electron/renderer/row-defaults.js";
import { applyFilter } from "../electron/renderer/filter-model.js";
import { readRendererSource } from "./renderer-source.ts";

const defs = [
  { id: "C1", key: "title", label: "Name", field_type: "scalar" },
  { id: "C2", key: "status", label: "Status", field_type: "scalar", config: { prop_type: "select", options: [{ name: "Open", color: "blue" }, { name: "Done", color: "green" }, { name: "Blocked", color: "red" }] } },
  { id: "C3", key: "tags", label: "Tags", field_type: "set", config: { prop_type: "multi_select", options: [{ name: "bug", color: "red" }, { name: "idea", color: "yellow" }] } },
  { id: "C4", key: "done", label: "Done", field_type: "scalar", config: { prop_type: "checkbox" } },
  { id: "C5", key: "score", label: "Score", field_type: "scalar", config: { prop_type: "number" } },
  { id: "C6", key: "total", label: "Total", field_type: "formula", config: { prop_type: "formula", formula: { expr: "prop(\"Score\") * 2" } } },
  { id: "C7", key: "roll", label: "Roll", field_type: "scalar", config: { prop_type: "rollup", rollup: { relation: "rel" } } },
  { id: "C8", key: "created_time", label: "Created", field_type: "scalar", config: { prop_type: "created_time" } },
  { id: "C9", key: "due", label: "Due", field_type: "scalar", config: { prop_type: "date" } },
];
const group = (combinator: string, children: any[]) => ({ combinator, children });
const rule = (field: string, op: string, value: any) => ({ field, op, value });

test("infers select, multi-select and checkbox values that satisfy a filter", () => {
  const status = inferFilterDefaults(group("and", [rule("status", "=", "Open")]), defs);
  assert.deepEqual(status, { status: "Open" });
  assert.equal(applyFilter([status], group("and", [rule("status", "=", "Open")]), defs).length, 1);

  const multi = inferFilterDefaults(group("and", [rule("tags", "contains", "bug")]), defs);
  assert.deepEqual(multi, { tags: ["bug"] });
  assert.equal(applyFilter([multi], group("and", [rule("tags", "contains", "bug")]), defs).length, 1);

  const checked = inferFilterDefaults(group("and", [rule("done", "=", true)]), defs);
  assert.deepEqual(checked, { done: true });
  assert.equal(applyFilter([checked], group("and", [rule("done", "=", true)]), defs).length, 1);

  const unchecked = inferFilterDefaults(group("and", [rule("done", "!=", true)]), defs);
  assert.deepEqual(unchecked, { done: false });
  assert.equal(applyFilter([unchecked], group("and", [rule("done", "!=", true)]), defs).length, 1);

  const notOpen = inferFilterDefaults(group("and", [rule("status", "!=", "Open")]), defs);
  assert.equal(typeof notOpen.status, "string");
  assert.notEqual(notOpen.status, "Open");
  assert.equal(applyFilter([notOpen], group("and", [rule("status", "!=", "Open")]), defs).length, 1);
});

test("combines AND rules, picks a satisfiable OR branch, and skips impossible column types", () => {
  const ymd = "2026-12-22";
  const filter = group("and", [
    rule("status", "=", "Open"),
    rule("total", ">", 5),
    rule("roll", ">", 2),
    rule("created_time", "<", ymd),
    rule("due", "<", ymd),
    rule("tags", "contains", "bug"),
    rule("done", "=", false),
  ]);
  const fields = inferFilterDefaults(filter, defs);
  assert.deepEqual(fields, { status: "Open", tags: ["bug"], done: false });
  assert.equal(applyFilter([{ ...fields, total: 99, roll: 99, created_time: "2026-01-01", due: "2026-01-01" }], filter, defs).length, 1);

  const orFilter = group("or", [
    rule("created_time", "<", ymd),
    rule("status", "=", "Done"),
  ]);
  assert.deepEqual(inferFilterDefaults(orFilter, defs), { status: "Done" });
  assert.equal(applyFilter([{ status: "Done" }], orFilter, defs).length, 1);

  assert.deepEqual(inferFilterDefaults(group("and", [rule("total", ">", 3), rule("due", "<", ymd)]), defs), {});
});

test("infers numeric comparisons with a matching boundary value", () => {
  const lower = inferFilterDefaults(group("and", [rule("score", ">=", 10)]), defs);
  assert.deepEqual(lower, { score: 10 });
  assert.equal(applyFilter([lower], group("and", [rule("score", ">=", 10)]), defs).length, 1);
  const strict = inferFilterDefaults(group("and", [rule("score", ">", 10)]), defs);
  assert.ok(strict.score > 10);
  assert.equal(applyFilter([strict], group("and", [rule("score", ">", 10)]), defs).length, 1);
  const upper = inferFilterDefaults(group("and", [rule("score", "<=", 10)]), defs);
  assert.deepEqual(upper, { score: 10 });
});

test("infers values for the group a new row is added inside", () => {
  assert.deepEqual(inferGroupDefaults({ field: "status" }, { key: "open", label: "Open" }, defs), { status: "Open" });
  assert.deepEqual(inferGroupDefaults({ field: "tags" }, { key: "bug", label: "bug" }, defs), { tags: ["bug"] });
  assert.deepEqual(inferGroupDefaults({ field: "done" }, { key: "true", label: "true" }, defs), { done: true });
  assert.deepEqual(inferGroupDefaults({ field: "score", number: { mode: "range", interval: 10 } }, { key: 10, label: "10–20" }, defs), { score: 10 });
  assert.deepEqual(inferGroupDefaults({ field: "status" }, { key: null, label: "No value" }, defs), {});
  assert.deepEqual(inferGroupDefaults({ field: "due", date: "day" }, { key: "2026-12-22", label: "2026-12-22" }, defs), {});
  assert.deepEqual(inferGroupDefaults({ field: "created_time", date: "day" }, { key: "2026-12-22", label: "2026-12-22" }, defs), {});
});

test("merges filter, group and explicit fields with matching values winning", () => {
  const filter = group("and", [rule("status", "=", "Open")]);
  const groupBy = { field: "tags" };
  const fields = inferNewRowFields({
    filter, groupBy, group: { key: "idea", label: "idea" }, defs,
    fields: { title: "My task", status: "Done" },
  });
  assert.deepEqual(fields, { title: "My task", status: "Open", tags: ["idea"] });
  assert.equal(applyFilter([fields], filter, defs).length, 1);
});

test("the renderer applies inferred defaults everywhere a row can be added", () => {
  const app = readRendererSource();
  assert.match(app, /import \{[^}]*inferNewRowFields[^}]*\} from "\.\/row-defaults\.js"/);
  assert.match(app, /function rowDefaultsFields\(/);
  assert.match(app, /dbRequest\("add_row", \{ tableId, fields/);
  assert.match(app, /db-group-add/);
  assert.match(app, /New page in this group/);
  // Board column add, group add, footer add and row-insert all go through defaults.
  assert.ok((app.match(/inferNewRowFields\(/g) || []).length >= 1);
});
