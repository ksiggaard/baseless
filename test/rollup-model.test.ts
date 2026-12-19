import assert from "node:assert/strict";
import { test } from "node:test";
import { rollupConfig, rollupSources, rollupFieldOptions, formatRollupValue } from "../electron/renderer/rollup-model.js";
import { PROPERTY_TYPES, columnSpecFor, propTypeForColumn } from "../electron/renderer/properties-model.js";

const rollupDef = (rollup: any) => ({ field_type: "rollup", config: { prop_type: "rollup", rollup } });

test("rollupConfig normalises the rollup block and nulls non-rollups", () => {
  assert.deepEqual(rollupConfig(rollupDef({ relation: "project", direction: "forward", target_field: "budget", aggregate: "list", display: "lines" })),
    { relation: "project", direction: "forward", target_field: "budget", aggregate: "list", display: "lines" });
  // defaults: aggregate list, display inline, direction null
  assert.deepEqual(rollupConfig(rollupDef({ relation: "project" })),
    { relation: "project", direction: null, target_field: null, aggregate: "list", display: "inline" });
  // a legacy scalar column with config.rollup still counts as a rollup
  assert.deepEqual(rollupConfig({ field_type: "scalar", config: { rollup: { relation: "project", aggregate: "sum", target_field: "points" } } }),
    { relation: "project", direction: null, target_field: "points", aggregate: "sum", display: "inline" });
  assert.equal(rollupConfig({ field_type: "rollup", config: { prop_type: "rollup" } }), null, "no rollup block → null");
  assert.equal(rollupConfig({ field_type: "scalar", config: { prop_type: "text" } }), null);
  assert.equal(rollupConfig(null), null);
});

const tables = [
  {
    id: "TBL-proj", name: "Projects",
    columns: [
      { id: "COL-p1", key: "title", label: "Name", field_type: "scalar", config: null },
      { id: "COL-p2", key: "budget", label: "Budget", field_type: "scalar", config: null },
      { id: "COL-p3", key: "team", label: "Team", field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "TBL-emp", cardinality: "many" } } },
    ],
  },
  {
    id: "TBL-tasks", name: "Tasks",
    columns: [
      { id: "COL-t1", key: "title", label: "Name", field_type: "scalar", config: null },
      { id: "COL-t2", key: "project", label: "Project", field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "TBL-proj", cardinality: "many" } } },
      { id: "COL-t3", key: "legacy", label: "Legacy", field_type: "edge_ref", config: { prop_type: "relation" } },
    ],
  },
  {
    id: "TBL-emp", name: "Employees",
    columns: [
      { id: "COL-e1", key: "title", label: "Name", field_type: "scalar", config: null },
      { id: "COL-e2", key: "projects", label: "Projects", field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "TBL-proj", cardinality: "many" } } },
    ],
  },
];

test("rollupSources lists this table's relations (forward) and relations pointing at it (inbound)", () => {
  const src = rollupSources("TBL-proj", tables);
  const fwd = src.filter((s: any) => s.direction === "forward");
  const inb = src.filter((s: any) => s.direction === "inbound");
  assert.deepEqual(fwd.map((s: any) => s.key), ["team"], "forward: Projects.team");
  assert.equal(fwd[0]!.targetTable, "TBL-emp");
  assert.equal(fwd[0]!.tableId, "TBL-proj");
  assert.equal(fwd[0]!.label, "Team");
  // inbound: Tasks.project and Employees.projects point at TBL-proj
  assert.deepEqual(inb.map((s: any) => `${s.tableId}:${s.key}`).sort(), ["TBL-emp:projects", "TBL-tasks:project"]);
  // inbound: the related table (whose columns you pick) is the table owning the relation
  assert.equal(inb.find((s: any) => s.key === "project")!.targetTable, "TBL-tasks");
  // legacy unconfigured edge_ref (no target_table) is not an inbound source
  assert.ok(!inb.some((s: any) => s.key === "legacy"));
  // Tasks: forward = project; inbound = Projects.team (points at TBL-emp, not TBL-tasks) → none
  const srcTasks = rollupSources("TBL-tasks", tables);
  assert.deepEqual(srcTasks.map((s: any) => `${s.direction}:${s.key}`), ["forward:project"]);
});

test("rollupFieldOptions returns the related table's columns", () => {
  const src = rollupSources("TBL-tasks", tables).find((s: any) => s.key === "project")!;
  const fields = rollupFieldOptions(src, tables);
  assert.deepEqual(fields.map((f: any) => f.key), ["title", "budget", "team"]);
  assert.equal(fields.find((f: any) => f.key === "budget")!.label, "Budget");
  // inbound source: related table is the table that owns the relation
  const inb = rollupSources("TBL-proj", tables).find((s: any) => s.direction === "inbound" && s.key === "project")!;
  assert.deepEqual(rollupFieldOptions(inb, tables).map((f: any) => f.key), ["title", "project", "legacy"]);
  // unknown table → []
  assert.deepEqual(rollupFieldOptions({ direction: "forward", targetTable: "TBL-nope", key: "x", tableId: "TBL-tasks", label: "x" }, tables), []);
});

test("formatRollupValue formats lists inline or multi-line, scalars and empty values", () => {
  assert.deepEqual(formatRollupValue([3000, 5000], { display: "inline", aggregate: "list" }), { text: "3000, 5000", lines: ["3000", "5000"] });
  assert.deepEqual(formatRollupValue(["Design", "Dev"], { display: "lines", aggregate: "list" }), { text: "Design\nDev", lines: ["Design", "Dev"] });
  assert.deepEqual(formatRollupValue(["only"], { display: "lines", aggregate: "list" }), { text: "only", lines: ["only"] });
  assert.deepEqual(formatRollupValue([], { display: "inline", aggregate: "list" }), { text: "", lines: [] });
  assert.deepEqual(formatRollupValue(null, { display: "inline", aggregate: "avg" }), { text: "", lines: [] });
  assert.deepEqual(formatRollupValue(0, { display: "inline", aggregate: "sum" }), { text: "0", lines: ["0"] });
  assert.deepEqual(formatRollupValue(8000, { display: "inline", aggregate: "sum" }), { text: "8000", lines: ["8000"] });
  assert.deepEqual(formatRollupValue("hello", { display: "inline", aggregate: "list" }), { text: "hello", lines: ["hello"] });
});

test("rollup property type is enabled, columnSpecFor maps it, propTypeForColumn prefers config.rollup", () => {
  assert.equal(PROPERTY_TYPES.find((t: any) => t.id === "rollup")?.disabled, undefined);
  assert.deepEqual(columnSpecFor("rollup"), { field_type: "rollup", config: { prop_type: "rollup" } });
  assert.equal(propTypeForColumn({ field_type: "rollup", config: { prop_type: "rollup", rollup: { relation: "p" } } }), "rollup");
  // legacy scalar column carrying config.rollup wins over prop_type text
  assert.equal(propTypeForColumn({ field_type: "scalar", config: { prop_type: "text", rollup: { relation: "x", aggregate: "sum" } } }), "rollup");
  assert.equal(propTypeForColumn({ field_type: "scalar", config: { prop_type: "rollup" } }), "rollup");
  assert.equal(propTypeForColumn({ field_type: "scalar", config: { prop_type: "number" } }), "number");
});
