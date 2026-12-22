import assert from "node:assert/strict";
import { isTitleColumnDef, columnLayout, layoutDisplayKeys, layoutHiddenKeys, moveColumnInLayout, setLayoutDivider, layoutToView, visibleColumnKeys, hiddenColumnKeys, toggleVisibleColumn } from "../electron/renderer/filter-model.js";
import { test } from "node:test";
import {
  emptyGroup, emptyRule, normalizeFilter, filterIsEmpty, countRules,
  describeFilter, describeRule, opsForColumn, applyFilter, applyViewColumns, effectiveFilter,
  normalizeGroupBy, describeGroupBy, groupRows, sortRows,
  normalizeGroupDisplay, groupKeyString, applyGroupDisplay, reorderGroups, filterFields,
  normalizeViewLayout, cleanFilterDraft,
} from "../electron/renderer/filter-model.js";
import { propTypeForColumn } from "../electron/renderer/properties-model.js";

const defs = [
  { id: "c1", key: "title", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
  { id: "c2", key: "age", label: "Age", field_type: "scalar", config: { prop_type: "number" } },
  { id: "c3", key: "active", label: "Active", field_type: "scalar", config: { prop_type: "checkbox" } },
  { id: "c4", key: "tags", label: "Tags", field_type: "set", config: { prop_type: "multi_select", options: [{ name: "backend" }, { name: "v1" }] } },
  { id: "c5", key: "project", label: "Project", field_type: "edge_ref", config: { prop_type: "relation", relation: { target_table: "T", cardinality: "many" } } },
  { id: "c6", key: "status", label: "Status", field_type: "scalar", config: { prop_type: "select", options: [{ name: "Open" }, { name: "Done" }] } },
  { id: "c7", key: "due", label: "Due", field_type: "scalar", config: { prop_type: "date" } },
  { id: "c8", key: "empty", label: "Empty", field_type: "scalar", config: { prop_type: "text" } },
  { id: "c9", key: "blank", label: "Blank", field_type: "scalar", config: { prop_type: "text" } },
  { id: "c10", key: "zero", label: "Zero", field_type: "scalar", config: { prop_type: "number" } },
];

const rule = (field: string, op: string, value: unknown = null) => ({ field, op, value });
const group = (combinator: "and" | "or", children: any[]) => ({ combinator, children });

// Rows are label-keyed as `table` returns them.
const rows = [
  { id: "r1", Name: "Alice", Age: 17, Active: true, Tags: ["backend", "v1"], Project: ["Alpha"], Status: "Review", Due: "2026-01-15", Empty: null, Blank: "   ", Zero: 0 },
  { id: "r2", Name: "Bob", Age: 25, Active: false, Tags: ["design"], Project: ["Beta"], Status: "Open", Due: "2025-12-01", Empty: "x", Blank: "y", Zero: 5 },
  { id: "r3", Name: "Cid", Age: 12, Active: true, Tags: [], Project: [], Status: "Done", Due: null, Empty: "z", Blank: "w", Zero: 1 },
];

const run = (filter: any) => applyFilter(rows, filter, defs).map((r: any) => r.id);

test("empty group/rule helpers and normalization", () => {
  assert.deepEqual(emptyGroup(), { combinator: "and", children: [] });
  assert.deepEqual(emptyRule(), { field: "", op: "=", value: "" });
  assert.equal(filterIsEmpty(emptyGroup()), true);
  assert.equal(filterIsEmpty(group("or", [rule("age", ">", 1)])), false);
  assert.equal(filterIsEmpty(null), true);
  // normalizeFilter drops/inerts bad nodes and fills defaults.
  const n = normalizeFilter({ children: [{ field: "age" }, { field: "x", op: "bogus" }, null, group("or", [{ field: "title", op: "=", value: "A" }])] });
  assert.deepEqual(n, { combinator: "and", children: [{ field: "age", op: "=", value: "" }, { field: "x", op: "=", value: "" }, group("or", [{ field: "title", op: "=", value: "A" }])] });
  assert.deepEqual(normalizeFilter("nope"), emptyGroup());
});

test("countRules counts leaf rules across nested groups", () => {
  const f = group("and", [rule("age", "<", 18), group("or", [rule("status", "=", "Open"), rule("status", "=", "Review")])]);
  assert.equal(countRules(f), 3);
  assert.equal(countRules(emptyGroup()), 0);
});

test("describeFilter / describeRule produce readable summaries", () => {
  assert.equal(describeRule(rule("age", "<", 18), defs), "Age < 18");
  assert.equal(describeRule(rule("title", "is_empty"), defs), "Name is empty");
  assert.equal(describeRule(rule("title", "contains", "al"), defs), "Name contains al");
  assert.equal(describeRule(rule("status", "in", ["Open", "Review"]), defs), "Status is Open or Review");
  assert.equal(describeRule(rule("tags", "contains", "v1"), defs), "Tags contains v1");
  assert.equal(describeRule(rule("nope", "=", "x"), defs), "Missing column (nope)");
  assert.equal(describeFilter(group("and", [rule("age", "<", 18), rule("active", "=", true)]), defs), "Age < 18 and Active is true");
  assert.equal(describeFilter(group("or", [rule("age", "<", 18), rule("age", ">", 65)]), defs), "Age < 18 or Age > 65");
  assert.equal(describeFilter(emptyGroup(), defs), "");
});

test("opsForColumn depends on the property type", () => {
  const ops = (key: string) => opsForColumn(defs.find((d) => d.key === key)).map((o: any) => o.id);
  assert.deepEqual(ops("title"), ["=", "!=", "contains", "not_contains", "starts_with", "ends_with", "is_empty", "is_not_empty"]);
  assert.deepEqual(ops("age"), ["=", "!=", ">", ">=", "<", "<=", "is_empty", "is_not_empty"]);
  assert.deepEqual(ops("active"), ["=", "!="]);
  assert.deepEqual(ops("tags"), ["contains", "not_contains", "=", "!=", "is_empty", "is_not_empty"]);
  assert.deepEqual(ops("project"), ["contains", "not_contains", "=", "!=", "is_empty", "is_not_empty"]);
  assert.deepEqual(ops("status"), ["=", "!=", "is_empty", "is_not_empty"]);
  assert.deepEqual(ops("due"), ["=", "!=", ">", ">=", "<", "<=", "is_empty", "is_not_empty"]);
  // every op has a label
  for (const d of defs) for (const o of opsForColumn(d)) assert.ok(o.label && o.id, JSON.stringify(o));
  assert.ok(propTypeForColumn(defs[0]) === "text");
});

test("applyFilter: equality, inequality, and cross-type coercion", () => {
  assert.deepEqual(run(group("and", [rule("title", "=", "Alice")])), ["r1"]);
  assert.deepEqual(run(group("and", [rule("title", "=", "alice")])), [], "case-sensitive exact");
  assert.deepEqual(run(group("and", [rule("title", "!=", "Alice")])), ["r2", "r3"]);
  assert.deepEqual(run(group("and", [rule("age", "=", "17")])), ["r1"]);
  assert.deepEqual(run(group("and", [rule("age", "=", "017")])), ["r1"]);
  assert.deepEqual(run(group("and", [rule("active", "=", "true")])), ["r1", "r3"]);
  assert.deepEqual(run(group("and", [rule("active", "!=", "false")])), ["r1", "r3"]);
  assert.deepEqual(run(group("and", [rule("status", "=", "Open")])), ["r2"]);
});

test("applyFilter: sets and relation titles match any element", () => {
  assert.deepEqual(run(group("and", [rule("tags", "=", "backend")])), ["r1"]);
  assert.deepEqual(run(group("and", [rule("tags", "!=", "backend")])), ["r2"], "empty set never matches !=");
  assert.deepEqual(run(group("and", [rule("tags", "contains", "V1")])), ["r1"], "case-insensitive membership");
  assert.deepEqual(run(group("and", [rule("project", "=", "Alpha")])), ["r1"]);
  assert.deepEqual(run(group("and", [rule("project", "contains", "bet")])), ["r2"]);
});

test("applyFilter: string and numeric ops", () => {
  assert.deepEqual(run(group("and", [rule("title", "contains", "lic")])), ["r1"]);
  assert.deepEqual(run(group("and", [rule("title", "not_contains", "i")])), ["r2"]);
  assert.deepEqual(run(group("and", [rule("title", "starts_with", "AL")])), ["r1"]);
  assert.deepEqual(run(group("and", [rule("title", "ends_with", "ce")])), ["r1"]);
  assert.deepEqual(run(group("and", [rule("age", ">", 12)])), ["r1", "r2"]);
  assert.deepEqual(run(group("and", [rule("age", ">=", 17)])), ["r1", "r2"]);
  assert.deepEqual(run(group("and", [rule("age", "<", 17)])), ["r3"]);
  assert.deepEqual(run(group("and", [rule("age", "<=", "12")])), ["r3"]);
  assert.deepEqual(run(group("and", [rule("title", ">", "B")])), ["r2", "r3"]);
  assert.deepEqual(run(group("and", [rule("due", ">", "2026-01-01")])), ["r1"]);
});

test("applyFilter: null and empty semantics (SQL-like negation)", () => {
  assert.deepEqual(run(group("and", [rule("empty", "is_empty")])), ["r1"]);
  assert.deepEqual(run(group("and", [rule("blank", "is_empty")])), ["r1"], "whitespace-only is empty");
  assert.deepEqual(run(group("and", [rule("zero", "is_empty")])), [], "0 is not empty");
  assert.deepEqual(run(group("and", [rule("empty", "is_not_empty")])), ["r2", "r3"]);
  assert.deepEqual(run(group("and", [rule("empty", "!=", "q")])), ["r2", "r3"], "null never matches !=");
  assert.deepEqual(run(group("and", [rule("empty", "not_contains", "q")])), ["r2", "r3"]);
  assert.deepEqual(run(group("and", [rule("due", "<", "2026-01-01")])), ["r2"], "null never matches <");
  // unknown field is inert
  assert.deepEqual(run(group("and", [rule("nope", "=", "x")])), ["r1", "r2", "r3"]);
});

test("applyFilter: in / not_in", () => {
  assert.deepEqual(run(group("and", [rule("age", "in", [12, 25])])), ["r2", "r3"]);
  assert.deepEqual(run(group("and", [rule("age", "in", [])])), []);
  assert.deepEqual(run(group("and", [rule("age", "not_in", [12])])), ["r1", "r2"]);
  assert.deepEqual(run(group("and", [rule("empty", "not_in", [1])])), ["r2", "r3"], "null never matches not_in");
});

test("applyFilter: nested AND/OR groups", () => {
  const tree = group("and", [
    group("or", [rule("status", "=", "Open"), rule("status", "=", "Review")]),
    rule("age", ">=", 18),
  ]);
  assert.deepEqual(run(tree), ["r2"]);
  // OR containing an inert rule + matching rule still matches
  assert.deepEqual(run(group("or", [rule("nope", "=", 1), rule("title", "=", "Cid")])), ["r3"]);
  // OR with only inert rules matches everything (empty after dropping inert → true)
  assert.deepEqual(run(group("or", [rule("nope", "=", 1)])), ["r1", "r2", "r3"]);
  // empty groups match all
  assert.deepEqual(run(emptyGroup()), ["r1", "r2", "r3"]);
});

test("applyViewColumns projects visible columns while keeping row metadata", () => {
  const projected = applyViewColumns(rows, ["title", "age"], defs);
  assert.deepEqual(Object.keys(projected[0]).sort(), ["Age", "Name", "id", "page", "page_icon", "page_icon_color", "page_icon_image"].filter((k) => k in projected[0]).sort());
  assert.equal(projected[0].Name, "Alice");
  assert.equal(projected[0].Tags, undefined);
  assert.equal(projected[0].id, "r1");
  // null/undefined columns → rows untouched
  assert.equal(applyViewColumns(rows, null, defs), rows);
});

test("effectiveFilter precedence: temp > draft > active view", () => {
  const f1 = group("and", [rule("age", "<", 18)]);
  const f2 = group("and", [rule("age", ">", 65)]);
  const views = [{ id: "V1", name: "Minors", filter: f1 }];
  assert.deepEqual(effectiveFilter({ activeViewId: "V1" }, views), f1);
  assert.deepEqual(effectiveFilter({ activeViewId: "V1", tempFilter: f2 }, views), f2);
  assert.deepEqual(effectiveFilter({ activeViewId: "V1", draft: f2, dirty: true }, views), f2);
  assert.deepEqual(effectiveFilter({ activeViewId: null }, views), emptyGroup());
  assert.deepEqual(effectiveFilter({ activeViewId: "V-missing" }, views), emptyGroup());
});

test("normalizeGroupBy and describeGroupBy", () => {
  assert.deepEqual(normalizeGroupBy(null), null);
  assert.deepEqual(normalizeGroupBy({ field: "city" }), { field: "city", date: null, number: null });
  assert.deepEqual(normalizeGroupBy({ field: "birth", date: "month" }), { field: "birth", date: "month", number: null });
  assert.deepEqual(normalizeGroupBy({ field: "age", number: { mode: "range", interval: 10 } }), { field: "age", date: null, number: { mode: "range", interval: 10 } });
  assert.deepEqual(normalizeGroupBy({ field: "age", number: { mode: "distinct" } }), { field: "age", date: null, number: { mode: "distinct" } });
  assert.deepEqual(normalizeGroupBy({ field: "" }), null);
  const gdefs = [...defs, { key: "city", label: "City", field_type: "scalar", config: { prop_type: "text" } }];
  assert.equal(describeGroupBy({ field: "city" }, gdefs), "City");
  assert.equal(describeGroupBy({ field: "birth", date: "month" }, gdefs), "birth by month");
  assert.equal(describeGroupBy({ field: "age", number: { mode: "range", interval: 10 } }, gdefs), "Age (every 10)");
  assert.equal(describeGroupBy(null, defs), "");
});

test("groupRows: distinct, No value last, date buckets, number ranges, sort within group", () => {
  const g = [
    { id: "r1", Name: "Alice", Age: 17, City: "Aarhus", Birth: "1995-03-04", Tags: ["a", "b"] },
    { id: "r2", Name: "Bob", Age: 25, City: "Copenhagen", Birth: "2001-11-20", Tags: ["a"] },
    { id: "r3", Name: "Cid", Age: 12, City: null, Birth: null, Tags: [] },
    { id: "r4", Name: "Dee", Age: 85, City: "Aarhus", Birth: "1989-12-31T08:15:00Z", Tags: ["b"] },
  ];
  const cityDefs = [...defs, { key: "city", label: "City", field_type: "scalar", config: { prop_type: "text" } }, { key: "birth", label: "Birth", field_type: "scalar", config: { prop_type: "date" } }];
  const summary = (cols: any[]) => groupRows(g, cols[0], cityDefs).map((x: any) => [x.label, x.rows.map((r: any) => r.Name)]);
  assert.deepEqual(summary([{ field: "city" }]), [
    ["Aarhus", ["Alice", "Dee"]],
    ["Copenhagen", ["Bob"]],
    ["No value", ["Cid"]],
  ]);
  assert.deepEqual(summary([{ field: "birth", date: "year" }]).map((x: any) => x[0]), ["1989", "1995", "2001", "No value"]);
  assert.deepEqual(summary([{ field: "birth", date: "day" }]).map((x: any) => x[0]), ["1989-12-31", "1995-03-04", "2001-11-20", "No value"]);
  assert.equal(groupRows(g, { field: "birth", date: "hour" }, cityDefs)[0]!.label, "1989-12-31 08:00");
  assert.deepEqual(summary([{ field: "age", number: { mode: "distinct" } }]).map((x: any) => x[0]), ["12", "17", "25", "85"]);
  assert.deepEqual(summary([{ field: "age", number: { mode: "range", interval: 10 } }]).map((x: any) => x[0]), ["10–20", "20–30", "80–90"]);
  // sort within group: Name desc
  const sorted = groupRows(g, { field: "city" }, cityDefs, [{ field: "title", direction: "desc" }]);
  assert.deepEqual(sorted[0]!.rows.map((r: any) => r.Name), ["Dee", "Alice"]);
  // set column: row appears in each member value's group
  assert.deepEqual(groupRows(g, { field: "tags" }, cityDefs).map((x: any) => [x.label, x.rows.map((r: any) => r.Name)]), [
    ["a", ["Alice", "Bob"]],
    ["b", ["Alice", "Dee"]],
    ["No value", ["Cid"]],
  ]);
});

test("sortRows: multi-column with empties last", () => {
  const rows = [
    { Name: "Bob", Age: 25 }, { Name: "Eve", Age: 25 }, { Name: "Alice", Age: 17 }, { Name: "Cid", Age: null },
  ];
  assert.deepEqual(sortRows(rows, [{ field: "age", direction: "desc" }, { field: "title", direction: "asc" }], defs).map((r: any) => r.Name), ["Bob", "Eve", "Alice", "Cid"]);
  assert.deepEqual(sortRows(rows, [{ field: "age", direction: "asc" }], defs).map((r: any) => r.Name), ["Alice", "Bob", "Eve", "Cid"]);
  assert.equal(sortRows(rows, null, defs), rows);
});

test("group display helpers: key string, hidden, ungrouped, order, reorder", () => {
  const groups = [
    { key: "aarhus", label: "Aarhus", rows: [{ id: "r1" }] },
    { key: "copenhagen", label: "Copenhagen", rows: [{ id: "r2" }] },
    { key: null, label: "No value", rows: [{ id: "r3" }] },
  ];
  assert.equal(groupKeyString({ key: "aarhus" }), "aarhus");
  assert.equal(groupKeyString({ key: null }), "");
  assert.equal(groupKeyString({ key: 10 }), "10");
  assert.equal(groupKeyString({ key: 2.5 }), "2.5");
  assert.equal(groupKeyString({ key: "2026-12-20" }), "2026-12-20");

  const d1 = normalizeGroupDisplay({ hidden_groups: ["copenhagen"], hide_ungrouped: true, group_order: ["copenhagen", "aarhus"] });
  assert.deepEqual([...d1.hidden], ["copenhagen"]);
  assert.equal(d1.hideUngrouped, true);
  assert.deepEqual(d1.order, ["copenhagen", "aarhus"]);
  assert.deepEqual(normalizeGroupDisplay(null), { hidden: new Set(), hideUngrouped: false, order: [] });

  const out = applyGroupDisplay(groups, d1);
  assert.deepEqual(out.groups.map((g: any) => g.label), ["Aarhus"], "hidden excluded (Copenhagen + No value)");
  assert.equal(out.hiddenCount, 2);

  // without hide_ungrouped the no-value group shows (last by default)
  const d2 = normalizeGroupDisplay({ hidden_groups: ["copenhagen"], group_order: [] });
  assert.deepEqual(applyGroupDisplay(groups, d2).groups.map((g: any) => g.label), ["Aarhus", "No value"]);

  // reorderGroups moves the dragged key before/after the target
  assert.deepEqual(reorderGroups(["a", "b", "c"], "c", "a", "before"), ["c", "a", "b"]);
  assert.deepEqual(reorderGroups(["a", "b", "c"], "a", "c", "after"), ["b", "c", "a"]);
  assert.deepEqual(reorderGroups(["a", "b"], "a", "a", "before"), ["a", "b"]);
  // hidden groups keep their slot in order; empty order = default
  assert.deepEqual(applyGroupDisplay(groups, normalizeGroupDisplay({})).groups.map((g: any) => g.label), ["Aarhus", "Copenhagen", "No value"]);
});

// ---- View column order + visibility divider + title-column lock -----------
const visDefs = [
  { key: "title", label: "Name" },
  { key: "status", label: "Status" },
  { key: "due", label: "Due" },
  { key: "notes", label: "Notes" },
];

test("title defs are detected by key title or name", () => {
  assert.equal(isTitleColumnDef({ key: "title" }), true);
  assert.equal(isTitleColumnDef({ key: "name" }), true);
  assert.equal(isTitleColumnDef({ key: "status" }), false);
  assert.equal(isTitleColumnDef(null), false);
});

test("columnLayout: no view = all columns visible in model order", () => {
  assert.deepEqual(columnLayout(visDefs, null), { keys: ["title", "status", "due", "notes"], visibleCount: 4 });
  assert.deepEqual(columnLayout(visDefs, { visible_columns: null }), { keys: ["title", "status", "due", "notes"], visibleCount: 4 });
  assert.deepEqual(columnLayout(visDefs, { visible_columns: [] }), { keys: ["title", "status", "due", "notes"], visibleCount: 4 });
});

test("columnLayout: visible list + hidden list make the divider; remaining columns go below it", () => {
  // only visible_columns (legacy view): rest are hidden in model order
  assert.deepEqual(columnLayout(visDefs, { visible_columns: ["title", "notes"] }), { keys: ["title", "notes", "status", "due"], visibleCount: 2 });
  // visible order is kept
  assert.deepEqual(columnLayout(visDefs, { visible_columns: ["notes", "title", "due"] }), { keys: ["notes", "title", "due", "status"], visibleCount: 3 });
  // hidden_columns keeps the hidden order
  assert.deepEqual(columnLayout(visDefs, { visible_columns: ["title", "notes"], hidden_columns: ["due", "status"] }), { keys: ["title", "notes", "due", "status"], visibleCount: 2 });
  // title omitted from a stray visible list is still visible (at the end of the visible part)
  assert.deepEqual(columnLayout(visDefs, { visible_columns: ["notes", "status"] }), { keys: ["notes", "status", "title", "due"], visibleCount: 3 });
  // title listed in hidden is pulled back into the visible part
  assert.deepEqual(columnLayout(visDefs, { visible_columns: ["status"], hidden_columns: ["title", "due", "notes"] }), { keys: ["status", "title", "due", "notes"], visibleCount: 2 });
});

test("visibleColumnKeys / hiddenColumnKeys derive from the layout", () => {
  assert.deepEqual(visibleColumnKeys(visDefs, null), ["title", "status", "due", "notes"]);
  assert.deepEqual(visibleColumnKeys(visDefs, { visible_columns: ["status", "notes"] }), ["status", "notes", "title"]);
  assert.deepEqual(hiddenColumnKeys(visDefs, null), []);
  assert.deepEqual(hiddenColumnKeys(visDefs, { visible_columns: ["title", "notes"], hidden_columns: ["due", "status"] }), ["due", "status"]);
});

test("moveColumnInLayout: reordering above the divider reorders visible columns", () => {
  const l = columnLayout(visDefs, null);
  const m = moveColumnInLayout(l, visDefs, "due", 1);
  assert.deepEqual(m, { keys: ["title", "due", "status", "notes"], visibleCount: 4 });
  assert.deepEqual(layoutDisplayKeys(m), ["title", "due", "status", "notes"]);
});

test("moveColumnInLayout: dragging below the divider hides; dragging above shows", () => {
  // Divider after 3: `notes` is hidden. Dropping `due` below the line hides it.
  const l = { keys: ["title", "status", "due", "notes"], visibleCount: 3 };
  const hidden = moveColumnInLayout(l, visDefs, "due", 3);
  assert.deepEqual(hidden, { keys: ["title", "status", "notes", "due"], visibleCount: 2 });
  assert.deepEqual(layoutHiddenKeys(hidden), ["notes", "due"]);
  // Dragging a hidden column above the line shows it there.
  const shown = moveColumnInLayout(hidden, visDefs, "due", 1);
  assert.deepEqual(shown, { keys: ["title", "due", "status", "notes"], visibleCount: 3 });
  assert.deepEqual(layoutHiddenKeys(shown), ["notes"]);
  // With every column visible, dropping at the end is a pure reorder (stays visible).
  const all = columnLayout(visDefs, null);
  assert.deepEqual(moveColumnInLayout(all, visDefs, "status", 3), { keys: ["title", "due", "notes", "status"], visibleCount: 4 });
  // Reordering within the hidden part keeps it hidden.
  const h2 = { keys: ["title", "status", "due", "notes"], visibleCount: 2 };
  assert.deepEqual(moveColumnInLayout(h2, visDefs, "notes", 2), { keys: ["title", "status", "notes", "due"], visibleCount: 2 });
});

test("moveColumnInLayout: the title column can move within visible but never below the divider", () => {
  const l = { keys: ["title", "status", "due"], visibleCount: 2 }; // due hidden
  const moved = moveColumnInLayout(l, visDefs, "title", 2);
  // clamped to the last visible slot (index 1), still visible
  assert.deepEqual(moved, { keys: ["status", "title", "due"], visibleCount: 2 });
  const l2 = { keys: ["title", "status", "due"], visibleCount: 1 };
  assert.deepEqual(moveColumnInLayout(l2, visDefs, "title", 2), { keys: ["title", "status", "due"], visibleCount: 1 });
});

test("setLayoutDivider: moves the line; title columns stay visible", () => {
  const l = columnLayout(visDefs, null);
  assert.deepEqual(setLayoutDivider(l, visDefs, 2), { keys: ["title", "status", "due", "notes"], visibleCount: 2 });
  assert.deepEqual(setLayoutDivider(l, visDefs, 0), { keys: ["title", "status", "due", "notes"], visibleCount: 1 });
  // a title in the middle cannot be cut off
  const mid = { keys: ["status", "title", "due"], visibleCount: 3 };
  assert.deepEqual(setLayoutDivider(mid, visDefs, 1), { keys: ["status", "title", "due"], visibleCount: 2 });
});

test("layoutToView: default layout clears both lists; custom order keeps visible_columns", () => {
  assert.deepEqual(layoutToView(columnLayout(visDefs, null), visDefs), { visible_columns: null, hidden_columns: null });
  assert.deepEqual(layoutToView({ keys: ["title", "due", "status", "notes"], visibleCount: 4 }, visDefs), { visible_columns: ["title", "due", "status", "notes"], hidden_columns: [] });
  assert.deepEqual(layoutToView({ keys: ["title", "notes", "status", "due"], visibleCount: 2 }, visDefs), { visible_columns: ["title", "notes"], hidden_columns: ["status", "due"] });
});

test("toggleVisibleColumn: hides to the top of the hidden part, shows to the end of the visible part", () => {
  assert.deepEqual(toggleVisibleColumn(visDefs, null, null, "status", true), { visible_columns: ["title", "due", "notes"], hidden_columns: ["status"] });
  assert.deepEqual(toggleVisibleColumn(visDefs, ["title", "due", "notes"], ["status"], "due", true), { visible_columns: ["title", "notes"], hidden_columns: ["due", "status"] });
  assert.deepEqual(toggleVisibleColumn(visDefs, ["title", "due", "notes"], ["status"], "status", false), { visible_columns: ["title", "due", "notes", "status"], hidden_columns: [] });
  // cannot hide the title
  assert.deepEqual(toggleVisibleColumn(visDefs, ["title", "notes"], ["status", "due"], "title", true), { visible_columns: ["title", "notes"], hidden_columns: ["status", "due"] });
  // null key shows everything
  assert.deepEqual(toggleVisibleColumn(visDefs, ["title", "notes"], ["status", "due"], null, false), { visible_columns: null, hidden_columns: null });
  // a `name` title column is locked too
  const nameDefs = [{ key: "name", label: "Name" }, { key: "a", label: "A" }];
  assert.deepEqual(toggleVisibleColumn(nameDefs, null, null, "name", true), { visible_columns: null, hidden_columns: null });
});

test("normalizeViewLayout accepts table/list/board and falls back to table", () => {
  assert.equal(normalizeViewLayout("table"), "table");
  assert.equal(normalizeViewLayout("list"), "list");
  assert.equal(normalizeViewLayout("board"), "board");
  assert.equal(normalizeViewLayout("gallery"), "table");
  assert.equal(normalizeViewLayout(null), "table");
});

test("cleanFilterDraft strips empty placeholder rules and nested groups", () => {
  const draft = {
    combinator: "or",
    children: [
      emptyRule(),
      rule("status", "=", "Active"),
      { combinator: "and", children: [emptyRule(), rule("age", ">", 5), { combinator: "and", children: [] }] },
    ],
  };
  assert.deepEqual(cleanFilterDraft(draft), {
    combinator: "or",
    children: [
      { field: "status", op: "=", value: "Active" },
      { combinator: "and", children: [{ field: "age", op: ">", value: 5 }] },
    ],
  });
  assert.deepEqual(cleanFilterDraft({ combinator: "and", children: [emptyRule()] }), emptyGroup());
  assert.deepEqual(cleanFilterDraft(null), emptyGroup());
});

test("filterFields collects field keys across nested groups", () => {
  const f = group("and", [rule("age", "<", 18), group("or", [rule("status", "=", "Open"), rule("age", ">=", 12)])]);
  assert.deepEqual([...filterFields(f)].sort(), ["age", "status"]);
  assert.equal(filterFields(emptyGroup()).size, 0);
  assert.equal(filterFields(null).size, 0);
});

test("applyFilter compiles the filter tree once per call instead of per row", () => {
  let childReads = 0;
  const filter = {
    combinator: "and",
    get children() {
      childReads++;
      return [{ field: "title", op: "contains", value: "Alice" }];
    },
  };
  const many = Array.from({ length: 400 }, (_, i) => ({ id: `r${i}`, Name: i % 2 ? "Alice" : "Bob", Age: 20 }));
  const out = applyFilter(many, filter, defs);
  assert.equal(out.length, 200);
  assert.ok(childReads <= 1, `filter tree walked once, not once per row (reads=${childReads})`);
});

test("applyFilter still ignores inert rules and unknown fields", () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ id: `r${i}`, Name: `Name ${i}` }));
  const out = applyFilter(many, { combinator: "and", children: [{ field: "", op: "=", value: "" }, { field: "missing", op: "contains", value: "x" }, { field: "title", op: "bogus", value: "Name 1" }] }, defs);
  assert.equal(out.length, 100);
});

test("OR groups with an empty nested group still match all rows", () => {
  const many = [{ id: "r1", Name: "Bob" }, { id: "r2", Name: "Cid" }];
  const out = applyFilter(many, { combinator: "or", children: [{ combinator: "and", children: [] }, { field: "title", op: "=", value: "Nobody" }] }, defs);
  assert.equal(out.length, 2);
});
