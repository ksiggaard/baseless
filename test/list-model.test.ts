import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LIST_ITEM_KINDS, titleKeyOf, defaultListItems, normalizeListItems,
  listDisplayItems, editorListItems, moveListItem, addListItem,
} from "../electron/renderer/list-model.js";

const defs = [
  { key: "title", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
  { key: "age", label: "Age", field_type: "scalar", config: { prop_type: "number" } },
  { key: "city", label: "City", field_type: "scalar", config: { prop_type: "text" } },
  { key: "status", label: "Status", field_type: "scalar", config: { prop_type: "select", options: [{ name: "Open" }, { name: "Done" }] } },
];

test("kinds, titleKeyOf and default items (title only)", () => {
  assert.deepEqual(LIST_ITEM_KINDS, ["column", "spacer", "flex", "separator"]);
  assert.equal(titleKeyOf(defs), "title");
  assert.equal(titleKeyOf([{ key: "name", label: "Name" }]), "name");
  assert.equal(titleKeyOf([{ key: "foo", label: "Foo" }]), "foo");
  assert.deepEqual(defaultListItems(defs), [{ kind: "column", key: "title", hidden: false }]);
});

test("normalizeListItems: null/undefined → default; validates and drops unknown pieces", () => {
  assert.deepEqual(normalizeListItems(null, defs), [{ kind: "column", key: "title", hidden: false }]);
  assert.deepEqual(normalizeListItems(undefined, defs), [{ kind: "column", key: "title", hidden: false }]);
  const items = [
    { kind: "column", key: "title" },
    { kind: "column", key: "age" },
    { kind: "spacer", width: 16 },
    { kind: "flex" },
    { kind: "separator" },
    { kind: "column", key: "city", hidden: true },
    { kind: "column", key: "missing" },   // unknown column dropped
    { kind: "bogus" },                    // unknown kind dropped
    { kind: "spacer", width: -1 },        // invalid width dropped
    { kind: "spacer" },                   // missing width dropped
  ];
  assert.deepEqual(normalizeListItems(items, defs), [
    { kind: "column", key: "title", hidden: false },
    { kind: "column", key: "age", hidden: false },
    { kind: "spacer", width: 16 },
    { kind: "flex" },
    { kind: "separator" },
    { kind: "column", key: "city", hidden: true },
  ]);
  // a non-array falls back to the default
  assert.deepEqual(normalizeListItems("nope", defs), [{ kind: "column", key: "title", hidden: false }]);
});

test("listDisplayItems: title excluded (shown separately), hidden columns and non-columns filtered", () => {
  const items = [
    { kind: "column", key: "title" },
    { kind: "column", key: "age" },
    { kind: "spacer", width: 16 },
    { kind: "flex" },
    { kind: "separator" },
    { kind: "column", key: "city", hidden: true },
    { kind: "column", key: "status" },
  ];
  assert.deepEqual(listDisplayItems(items, defs), [
    { kind: "column", key: "age", hidden: false },
    { kind: "spacer", width: 16 },
    { kind: "flex" },
    { kind: "separator" },
    { kind: "column", key: "status", hidden: false },
  ]);
  // default (title only) → nothing after the title
  assert.deepEqual(listDisplayItems(defaultListItems(defs), defs), []);
});

test("editorListItems: all columns listed; columns not in the config come last as hidden", () => {
  const items = [{ kind: "column", key: "title" }, { kind: "column", key: "status" }, { kind: "flex" }];
  assert.deepEqual(editorListItems(items, defs), [
    { kind: "column", key: "title", hidden: false },
    { kind: "column", key: "status", hidden: false },
    { kind: "flex" },
    { kind: "column", key: "age", hidden: true },
    { kind: "column", key: "city", hidden: true },
  ]);
  // default config → title visible, the rest hidden
  assert.deepEqual(editorListItems(null, defs), [
    { kind: "column", key: "title", hidden: false },
    { kind: "column", key: "age", hidden: true },
    { kind: "column", key: "city", hidden: true },
    { kind: "column", key: "status", hidden: true },
  ]);
  // hidden columns keep their position when listed
  assert.deepEqual(editorListItems([{ kind: "column", key: "title" }, { kind: "column", key: "city", hidden: true }, { kind: "column", key: "age" }], defs), [
    { kind: "column", key: "title", hidden: false },
    { kind: "column", key: "city", hidden: true },
    { kind: "column", key: "age", hidden: false },
    { kind: "column", key: "status", hidden: true },
  ]);
});

test("addListItem and moveListItem", () => {
  assert.deepEqual(addListItem([{ kind: "column", key: "title" }], "spacer"), [{ kind: "column", key: "title" }, { kind: "spacer", width: 16 }]);
  assert.deepEqual(addListItem([], "flex"), [{ kind: "flex" }]);
  assert.deepEqual(addListItem([], "separator"), [{ kind: "separator" }]);
  assert.deepEqual(addListItem([], "spacer", 24), [{ kind: "spacer", width: 24 }]);
  const list: any[] = [{ kind: "column", key: "a" }, { kind: "column", key: "b" }, { kind: "column", key: "c" }];
  // move index 2 before index 0
  assert.deepEqual(moveListItem(list, 2, 0, "before").map((x: any) => x.key), ["c", "a", "b"]);
  // move index 0 after index 2
  assert.deepEqual(moveListItem(list, 0, 2, "after").map((x: any) => x.key), ["b", "c", "a"]);
  // no-op moves
  assert.deepEqual(moveListItem(list, 1, 1, "before").map((x: any) => x.key), ["a", "b", "c"]);
  assert.deepEqual(moveListItem(list, 0, 1, "before").map((x: any) => x.key), ["a", "b", "c"]);
});
