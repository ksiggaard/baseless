import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSections, filterSidebarElements, partitionSidebar } from "../electron/renderer/sidebar-model.js";

const E = (id: string, section: string | null = null, extra: any = {}) => ({ kind: "page", id, title: id.toUpperCase(), parent_id: null, favorite: false, section, ...extra });

test("normalizeSections keeps valid id/name entries", () => {
  assert.deepEqual(normalizeSections([{ id: "SEC-1", name: "Work" }, { id: "", name: "x" }, { id: "SEC-2" }, null]), [{ id: "SEC-1", name: "Work" }]);
  assert.deepEqual(normalizeSections(null), []);
});

test("partitionSidebar puts root elements into their section, others into Pages; Pages hides when empty", () => {
  const sections = [{ id: "SEC-1", name: "Work" }, { id: "SEC-2", name: "Empty" }];
  const els = [E("a", "SEC-1"), E("b"), E("c", "SEC-2"), E("d", "SEC-gone"), E("child", null, { parent_id: "a" })];
  const p = partitionSidebar(els, sections, "");
  assert.deepEqual(p.sections.map((s: any) => s.id), ["SEC-1", "SEC-2"]);
  assert.deepEqual(p.sections[0]?.items.map((e: any) => e.id), ["a"]);
  assert.deepEqual(p.sections[1]?.items.map((e: any) => e.id), ["c"]);
  // unknown section → Pages; children are not roots
  assert.deepEqual(p.pages.map((e: any) => e.id), ["b", "d"]);
  assert.equal(p.showPages, true);
  // Pages section hidden when nothing is in it
  const p2 = partitionSidebar([E("a", "SEC-1")], sections, "");
  assert.equal(p2.showPages, false);
  assert.equal(p2.pages.length, 0);
});

test("partitionSidebar honours search: case-insensitive title/id match, children shown via parent", () => {
  const sections = [{ id: "SEC-1", name: "Work" }];
  const els = [
    E("a", "SEC-1", { title: "Alpha Notes" }),
    E("b", null, { title: "Beta" }),
    E("child", null, { parent_id: "b", title: "Beta child" }),
  ];
  assert.deepEqual(filterSidebarElements(els, "alpha").map((e: any) => e.id), ["a"]);
  assert.deepEqual(filterSidebarElements(els, "BETA").map((e: any) => e.id), ["b", "child"]);
  assert.deepEqual(filterSidebarElements(els, "").map((e: any) => e.id), ["a", "b", "child"]);
  const p = partitionSidebar(els, sections, "beta");
  assert.equal(p.sections[0]?.items.length, 0, "section with no match is empty");
  assert.equal(p.showPages, true);
  assert.deepEqual(p.pages.map((e: any) => e.id), ["b"]);
});

test("partitionSidebar reports favorites separately and marks sections with items", () => {
  const sections = [{ id: "SEC-1", name: "Work" }];
  const els = [E("a", "SEC-1", { favorite: true }), E("b")];
  const p = partitionSidebar(els, sections, "");
  assert.deepEqual(p.favorites.map((e: any) => e.id), ["a"]);
  assert.equal(p.sections[0]?.hasItems, true);
  assert.equal(p.showFavorites, true);
  const p2 = partitionSidebar([E("b")], sections, "");
  assert.equal(p2.showFavorites, false, "favorites hidden when empty");
});

import { moveSection } from "../electron/renderer/sidebar-model.js";
test("moveSection reorders sections by from→to index and ignores out-of-range", () => {
  const secs = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(moveSection(secs, 2, 0).map((s: any) => s.id), ["c", "a", "b"]);
  assert.deepEqual(moveSection(secs, 0, 2).map((s: any) => s.id), ["b", "c", "a"]);
  assert.deepEqual(moveSection(secs, 1, 1).map((s: any) => s.id), ["a", "b", "c"]);
  assert.deepEqual(moveSection(secs, 5, 0).map((s: any) => s.id), ["a", "b", "c"]);
  assert.deepEqual(moveSection(secs, 0, -1).map((s: any) => s.id), ["a", "b", "c"]);
});
