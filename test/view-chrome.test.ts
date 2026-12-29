import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { breadcrumbChain } from "../electron/renderer/view-chrome.js";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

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

import { isDatabaseChildPage } from "../electron/renderer/view-chrome.js";
const tree = [
  { kind: "page", id: "root", parent_id: null },
  { kind: "database", id: "db", parent_id: "root" },
  { kind: "page", id: "rowpage", parent_id: "db" },
  { kind: "page", id: "subpage", parent_id: "rowpage" },
  { kind: "page", id: "normal", parent_id: "root" },
  { kind: "database", id: "db2", parent_id: null },
  { kind: "page", id: "orphan", parent_id: "missing" },
];
test("isDatabaseChildPage: only pages under a database (or nested under one) are database children", () => {
  assert.equal(isDatabaseChildPage(tree, "page", "rowpage"), true);
  assert.equal(isDatabaseChildPage(tree, "page", "subpage"), true, "descendant of a database-child page");
  assert.equal(isDatabaseChildPage(tree, "page", "normal"), false, "child of a plain page");
  assert.equal(isDatabaseChildPage(tree, "page", "root"), false, "root page");
  assert.equal(isDatabaseChildPage(tree, "database", "db"), false, "databases have no property list");
  assert.equal(isDatabaseChildPage(tree, "page", "orphan"), false, "missing parent");
  assert.equal(isDatabaseChildPage(tree, "page", "nope"), false);
  assert.equal(isDatabaseChildPage([], "page", "x"), false);
});


test("inline add cover stays hidden until its own row is hovered or focused", () => {
  assert.doesNotMatch(css, /\.view-chrome:hover\s+\.view-cover-add/, "hovering anywhere in a database/page must not reveal Add cover");
  assert.match(css, /\.view-icon-row:hover\s+\.view-cover-add-inline/);
  assert.match(css, /\.view-cover-add-inline:focus-visible/);
  const coverShowRules = [...css.matchAll(/([^{}]*\.view-cover-add[^{}]*)\{([^}]*)\}/g)]
    .filter((m) => /opacity:\s*1/.test(m[2] || ""))
    .map((m) => m[1] || "");
  assert.ok(coverShowRules.length > 0, "found hover/focus reveal rules");
  for (const sel of coverShowRules) {
    assert.doesNotMatch(sel, /\.view-chrome:hover/, "view-wide hover must not reveal Add cover");
  }
});

test("cover banner sits directly under the view topbar without main top padding", () => {
  const rule = /main\.main:has\(> \.view-cover-slot > \.view-cover\)\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(rule, "found cover-aligned main rule");
  assert.match(rule, /padding-top:\s*0/, "main top padding is removed when a cover is present");
  assert.doesNotMatch(css, /\.view-cover-slot\s*\{[^}]*margin-top:\s*[1-9]/, "cover slot has no top gap");
});
