import assert from "node:assert/strict";
import { test } from "node:test";
import { breadcrumbChain } from "../electron/renderer/view-chrome.js";

const els = [
  { kind: "page", id: "A", title: "Root", parent_id: null },
  { kind: "page", id: "B", title: "Child", parent_id: "A" },
  { kind: "database", id: "C", title: "Grand DB", parent_id: "B" },
  { kind: "page", id: "X", title: "Orphan", parent_id: "missing" },
  { kind: "page", id: "L1", title: "Loop1", parent_id: "L2" },
  { kind: "page", id: "L2", title: "Loop2", parent_id: "L1" },
  { kind: "page", id: "S", title: "Self", parent_id: "S" },
];

test("chain is root to current through parent links", () => {
  const chain = breadcrumbChain(els, "database", "C");
  assert.deepEqual(chain.map((c) => c.id), ["A", "B", "C"]);
  assert.deepEqual(chain.map((c) => c.kind), ["page", "page", "database"]);
  assert.deepEqual(chain.map((c) => c.title), ["Root", "Child", "Grand DB"]);
});

test("root element is a single crumb", () => {
  assert.deepEqual(breadcrumbChain(els, "page", "A").map((c) => c.id), ["A"]);
});

test("missing parent stops the chain at the first found element", () => {
  assert.deepEqual(breadcrumbChain(els, "page", "X").map((c) => c.id), ["X"]);
});

test("parent cycles terminate without duplicating elements", () => {
  const loop = breadcrumbChain(els, "page", "L1");
  assert.equal(loop.length, 2);
  assert.deepEqual(new Set(loop.map((c) => c.id)), new Set(["L1", "L2"]));
  const self = breadcrumbChain(els, "page", "S");
  assert.deepEqual(self.map((c) => c.id), ["S"]);
});

test("unknown current id returns a single placeholder crumb", () => {
  const chain = breadcrumbChain(els, "page", "nope");
  assert.deepEqual(chain, [{ kind: "page", id: "nope", title: "" }]);
});
