import assert from "node:assert/strict";
import { test } from "node:test";
import { relationConfig, relationTargets, relationSetValue } from "../electron/renderer/relation-model.js";
import { PROPERTY_TYPES, rowPropertyEntries } from "../electron/renderer/properties-model.js";

test("relationConfig normalises config and nulls non-relations", () => {
  const rel = relationConfig({ field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "TBL-e", cardinality: "one", paired_column: "COL-b" } } });
  assert.deepEqual(rel, { target_table: "TBL-e", cardinality: "one", paired_column: "COL-b" });
  // missing cardinality defaults to many
  assert.deepEqual(relationConfig({ field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "TBL-e" } } }),
    { target_table: "TBL-e", cardinality: "many", paired_column: null });
  // legacy relation: edge_ref + prop_type relation, no relation block
  assert.deepEqual(relationConfig({ field_type: "edge_ref", config: { prop_type: "relation" } }),
    { target_table: null, cardinality: "many", paired_column: null });
  // edge_ref with relation block but no prop_type still counts as relation
  assert.deepEqual(relationConfig({ field_type: "edge_ref", config: { relation: { target_table: "TBL-e", cardinality: "bogus" } } }),
    { target_table: "TBL-e", cardinality: "many", paired_column: null });
  // non-relations
  assert.equal(relationConfig({ field_type: "scalar", config: { prop_type: "text" } }), null);
  assert.equal(relationConfig({ field_type: "set", config: { prop_type: "multi_select" } }), null);
  assert.equal(relationConfig(null), null);
  assert.equal(relationConfig({ field_type: "edge_ref" }), null);
});

test("relationTargets filters by target table; legacy returns all", () => {
  const cands = [
    { entity_id: "ROW-1", kind: "row", table_id: "TBL-e", title: "Ada" },
    { entity_id: "ROW-2", kind: "row", table_id: "TBL-c", title: "Client" },
    { entity_id: "DOC-1", kind: "page", table_id: null, title: "Page" },
  ];
  assert.deepEqual(relationTargets(cands, { target_table: "TBL-e", cardinality: "many", paired_column: null } as any).map((c: any) => c.entity_id), ["ROW-1"]);
  // no target table (legacy): everything
  assert.deepEqual(relationTargets(cands, { target_table: null, cardinality: "many", paired_column: null }).map((c: any) => c.entity_id), ["ROW-1", "ROW-2", "DOC-1"]);
  assert.deepEqual(relationTargets(cands, null).map((c: any) => c.entity_id), ["ROW-1", "ROW-2", "DOC-1"]);
  // target table set: only rows (pages have table_id null and are excluded)
  assert.deepEqual(relationTargets(cands, { target_table: "TBL-e", cardinality: "many", paired_column: null }).map((c: any) => c.kind), ["row"]);
});

test("relationSetValue dedupes and clamps one-cardinality to a single id", () => {
  assert.deepEqual(relationSetValue([], ["A", "B", "A"], "many"), ["A", "B"]);
  assert.deepEqual(relationSetValue(["A"], ["B"], "one"), ["B"]);
  assert.deepEqual(relationSetValue(["A"], ["A"], "one"), ["A"]);
  assert.deepEqual(relationSetValue(["A"], [], "one"), []);
  assert.deepEqual(relationSetValue([], [], "many"), []);
  assert.deepEqual(relationSetValue(["A"], ["X", "Y"], "one"), ["X"]);
});

test("relation property type is enabled in PROPERTY_TYPES", () => {
  assert.equal(PROPERTY_TYPES.find((t: any) => t.id === "relation")?.disabled, undefined);
});

test("rowPropertyEntries carries relation titles", () => {
  const [e] = rowPropertyEntries([{ id: "COL-1", name: "team", label: "Team", type: "relation", value: ["R1"], titles: ["Ada"], field_type: "edge_ref", config: { prop_type: "relation" }, show: "always" }]);
  assert.deepEqual((e as any).titles, ["Ada"]);
  assert.equal((e as any).value[0], "R1");
  // non-relation entries have titles null
  const [f] = rowPropertyEntries([{ id: "COL-2", name: "x", label: "X", type: "text", value: "hi", field_type: "scalar", config: { prop_type: "text" }, show: "always" }]);
  assert.equal((f as any).titles, null);
});
