import assert from "node:assert/strict";
import { test } from "node:test";
import { relationConfig, relationTargets, relationSetValue, relationDisplayValue, relationExtras } from "../electron/renderer/relation-model.js";
import { PROPERTY_TYPES, rowPropertyEntries } from "../electron/renderer/properties-model.js";

test("relationConfig normalises config and nulls non-relations", () => {
  const rel = relationConfig({ field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "TBL-e", cardinality: "one", paired_column: "COL-b" } } });
  assert.deepEqual(rel, { target_table: "TBL-e", cardinality: "one", paired_column: "COL-b", display_properties: [], filter: null });
  // missing cardinality defaults to many
  assert.deepEqual(relationConfig({ field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "TBL-e" } } }),
    { target_table: "TBL-e", cardinality: "many", paired_column: null, display_properties: [], filter: null });
  // legacy relation: edge_ref + prop_type relation, no relation block
  assert.deepEqual(relationConfig({ field_type: "edge_ref", config: { prop_type: "relation" } }),
    { target_table: null, cardinality: "many", paired_column: null, display_properties: [], filter: null });
  // edge_ref with relation block but no prop_type still counts as relation
  assert.deepEqual(relationConfig({ field_type: "edge_ref", config: { relation: { target_table: "TBL-e", cardinality: "bogus" } } }),
    { target_table: "TBL-e", cardinality: "many", paired_column: null, display_properties: [], filter: null });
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

test("relationConfig carries picker display_properties and filter", () => {
  const rel = relationConfig({ field_type: "edge_ref", config: { prop_type: "relation", relation: {
    target_table: "TBL-e", cardinality: "many",
    display_properties: ["level", "title", "", 5],
    filter: { combinator: "and", children: [{ field: "soft_delete", op: "=", value: false }] },
  } } });
  assert.deepEqual(rel!.display_properties, ["level", "title"]);
  assert.deepEqual(rel!.filter, { combinator: "and", children: [{ field: "soft_delete", op: "=", value: false }] });
  // filter = null / display missing => defaults
  const plain = relationConfig({ field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "TBL-e" } } });
  assert.deepEqual(plain!.display_properties, []);
  assert.equal(plain!.filter, null);
  // non-object filter is ignored
  const junk = relationConfig({ field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "TBL-e", filter: "nope", display_properties: "x" } } });
  assert.equal(junk!.filter, null);
  assert.deepEqual(junk!.display_properties, []);
});

test("relationDisplayValue formats candidate property values", () => {
  assert.equal(relationDisplayValue("Senior"), "Senior");
  assert.equal(relationDisplayValue(5), "5");
  assert.equal(relationDisplayValue(true), "Yes");
  assert.equal(relationDisplayValue(false), "No");
  assert.equal(relationDisplayValue(["a", "b"]), "a, b");
  assert.equal(relationDisplayValue([{ id: "R1", title: "Ada" }]), "Ada");
  assert.equal(relationDisplayValue(null), "");
  assert.equal(relationDisplayValue(""), "");
});

test("relationExtras returns chosen non-title properties per target row", () => {
  const defs = [
    { key: "title", label: "Name" },
    { key: "level", label: "Level" },
    { key: "active", label: "Active" },
    { key: "tags", label: "Tags" },
    { key: "other", label: "Other" },
  ];
  const rows = [
    { id: "ROW-1", Name: "Ada", Level: "Senior", Active: true, Tags: ["a", "b"], Other: "x" },
    { id: "ROW-2", Name: "Grace", Level: "", Active: false, Tags: [], Other: "y" },
  ];
  const ex = relationExtras(defs, rows, ["title", "level", "active", "tags"], ["ROW-1", "ROW-3"]);
  assert.deepEqual(ex, {
    "ROW-1": [
      { key: "level", label: "Level", text: "Senior" },
      { key: "active", label: "Active", text: "Yes" },
      { key: "tags", label: "Tags", text: "a, b" },
    ],
  });
  // without ids: all rows, empty values skipped
  const all = relationExtras(defs, rows, ["level", "active"]);
  assert.deepEqual(all["ROW-2"], [{ key: "active", label: "Active", text: "No" }]);
  // no display properties => empty map
  assert.deepEqual(relationExtras(defs, rows, []), {});
  // title-only display => empty extras (title is the title)
  assert.deepEqual(relationExtras(defs, rows, ["title"]), {});
});
