import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { computeSidebarDrop, sidebarDropDecoration } from "../electron/renderer/sidebar-drag.js";

// Row layout used by the tests:
//   A (page, depth 0)          y 0..28
//     A1 (page, depth 1)       y 28..56
//       A1a (page, depth 2)    y 56..84
//   D (database, depth 0)      y 84..112
//   B (page, depth 0)          y 112..140
const rows = [
  { id: "A", kind: "page", depth: 0, parent: "", top: 0, height: 28 },
  { id: "A1", kind: "page", depth: 1, parent: "A", top: 28, height: 28 },
  { id: "A1a", kind: "page", depth: 2, parent: "A1", top: 56, height: 28 },
  { id: "D", kind: "database", depth: 0, parent: "", top: 84, height: 28 },
  { id: "B", kind: "page", depth: 0, parent: "", top: 112, height: 28 },
];
const treeRect = { left: 100, right: 340 };
const at = (y: number, dragged = "B") =>
  computeSidebarDrop({ x: 200, y, rows, dragged: { id: dragged }, treeRect });

test("top quarter of a row drops before that row as its sibling", () => {
  const d = at(2); // top 25% of A
  assert.equal(d?.mode, "before");
  assert.equal(d?.parentId, null);
  assert.equal(d?.depth, 0);
  assert.equal(d?.index, 0); // A is first root; dragged B excluded
  assert.equal(d?.y, 0);
});

test("before a nested row uses that row's parent and counts siblings", () => {
  const d = at(30); // top quarter of A1
  assert.equal(d?.mode, "before");
  assert.equal(d?.parentId, "A");
  assert.equal(d?.depth, 1);
  assert.equal(d?.index, 0);
  assert.equal(d?.y, 28);
});

test("bottom quarter drops after that row as its sibling", () => {
  const d = at(26); // bottom quarter of A
  assert.equal(d?.mode, "after");
  assert.equal(d?.parentId, null);
  assert.equal(d?.depth, 0);
  // Roots before/at A excluding dragged B: only A → index 1
  assert.equal(d?.index, 1);
  assert.equal(d?.y, 28);
});

test("middle of a page row drops as its child at the end of its subtree", () => {
  const d = at(42); // middle of A1
  assert.equal(d?.mode, "child");
  assert.equal(d?.parentId, "A1");
  assert.equal(d?.depth, 2);
  assert.equal(d?.targetId, "A1");
  // Children of A1 = only A1a → index 1
  assert.equal(d?.index, 1);
  // Ghost goes below the last visible subtree row (A1a bottom = 84)
  assert.equal(d?.y, 84);
});

test("middle of a database row falls back to before/after by midpoint", () => {
  const top = at(86); // upper half of D
  assert.equal(top?.mode, "before");
  assert.equal(top?.parentId, null);
  const bot = at(108); // lower half of D
  assert.equal(bot?.mode, "after");
  assert.equal(bot?.depth, 0);
});

test("dropping onto own descendant is rejected as child; falls back to sibling zone", () => {
  // Drag A, hover middle of A1 (a descendant)
  const upper = at(32, "A");
  assert.equal(upper?.mode, "before");
  assert.equal(upper?.parentId, "A");
  assert.equal(upper?.depth, 1);
  const lower = at(52, "A");
  assert.equal(lower?.mode, "after");
  assert.equal(lower?.parentId, "A");
  assert.equal(lower?.depth, 1);
});

test("dragging over itself does not make it its own child", () => {
  const d = at(126, "B"); // middle of B, dragging B
  assert.notEqual(d?.mode, "child");
  assert.equal(d?.parentId, null);
  assert.equal(d?.depth, 0);
});

test("pointer outside the vertical span of rows cancels the drop", () => {
  assert.equal(at(-10), null);
  assert.equal(at(200), null);
});

test("pointer beyond the last row's bottom quarter drops after the last row", () => {
  const d = at(138); // bottom quarter of B, dragging A
  assert.equal(d?.mode, "after");
  assert.equal(d?.parentId, null);
  assert.equal(d?.depth, 0);
  assert.equal(d?.y, 140);
});

test("ghost geometry follows depth indent and tree width", () => {
  const d = at(42); // child of A1 → depth 2
  assert.equal(d?.left, 100 + 2 * 16);
  assert.ok(d!.width > 0 && d!.left + d!.width <= treeRect.right);
});

test("pointer outside the tree horizontally cancels the drop", () => {
  // y is on row A1, but x is over the editor / another pane
  const d = computeSidebarDrop({ x: 600, y: 42, rows, dragged: { id: "B" }, treeRect });
  assert.equal(d, null);
  const left = computeSidebarDrop({ x: 20, y: 42, rows, dragged: { id: "B" }, treeRect });
  assert.equal(left, null);
});

test("pointer in the inter-row gap snaps to the next row's top zone", () => {
  const gapped = [
    { id: "A", kind: "page", depth: 0, parent: "", top: 0, height: 28 },
    { id: "A1", kind: "page", depth: 1, parent: "A", top: 30, height: 28 }, // 2px gap
    { id: "B", kind: "page", depth: 0, parent: "", top: 60, height: 28 },
  ];
  const d = computeSidebarDrop({ x: 200, y: 29, rows: gapped, dragged: { id: "B" }, treeRect });
  assert.equal(d?.mode, "before");
  assert.equal(d?.parentId, "A");
  assert.equal(d?.depth, 1);
  assert.equal(d?.index, 0);
  assert.equal(d?.y, 30);
});

test("child into a collapsed page: index counts siblings without hidden rows", () => {
  const collapsed = [
    { id: "A", kind: "page", depth: 0, parent: "", top: 0, height: 28 },
    { id: "B", kind: "page", depth: 0, parent: "", top: 28, height: 28 },
  ];
  const d = computeSidebarDrop({ x: 200, y: 14, rows: collapsed, dragged: { id: "B" }, treeRect });
  assert.equal(d?.mode, "child");
  assert.equal(d?.parentId, "A");
  assert.equal(d?.index, 0);
});

test("sidebar drop decoration appends a page link when dropped onto a page row", () => {
  const target = rows[0];
  const rect = { left: 100, right: 340, top: 0, bottom: 28, height: 28 };
  const d = sidebarDropDecoration({
    y: 14, rect, kind: "page", id: "A", draggedId: "B", depth: 0,
  });
  assert.deepEqual(d, { kind: "append-page-link", mode: "append", targetId: "A", parentId: "A", index: 0, depth: 1, x: 100, y: 28, left: 116, width: 220 });
  assert.equal(sidebarDropDecoration({ y: 1, rect, kind: "page", id: "A", draggedId: "B", depth: 0 }), null, "top edge still reorders");
  assert.equal(sidebarDropDecoration({ y: 27, rect, kind: "page", id: "A", draggedId: "B", depth: 0 }), null, "bottom edge still reorders");
  assert.equal(sidebarDropDecoration({ y: 14, rect, kind: "page", id: "B", draggedId: "B", depth: 0 }), null, "cannot drop onto itself");
  assert.equal(sidebarDropDecoration({ y: 14, rect, kind: "database", id: "D", draggedId: "B", depth: 0 }), null, "databases still accept tree drops");
  const source = readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8");
  assert.match(source, /sidebarDropDecoration\(/);
  assert.match(source, /append-page-link/);
  assert.match(source, /appendPageReference\(d\.targetId, element\.id\)/);
  assert.match(source, /api\.request\("move_element", \{ kind: element\.kind, id: element\.id, parent_id: d\.targetId, index: 0 \}\)/);
  assert.match(source, /state\.expanded\.add\(d\.targetId\)/);
  assert.match(source, /appendPageRef/);
});
