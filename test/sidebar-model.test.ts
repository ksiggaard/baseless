import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSections, filterSidebarElements, partitionSidebar, normalizeSidebarMode, nextSidebarMode, isSidebarToggleShortcut, pushRecentElement, compactRecentLimit, compactRecentShortcutIndex, firstWorkspaceElement } from "../electron/renderer/sidebar-model.js";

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
test("sidebar modes normalize, cycle expanded → compact → hidden, and fall back to expanded", () => {
  assert.equal(normalizeSidebarMode("compact"), "compact");
  assert.equal(normalizeSidebarMode("hidden"), "hidden");
  assert.equal(normalizeSidebarMode("bogus"), "expanded");
  assert.equal(normalizeSidebarMode(null), "expanded");
  assert.equal(nextSidebarMode("expanded"), "compact");
  assert.equal(nextSidebarMode("compact"), "hidden");
  assert.equal(nextSidebarMode("hidden"), "expanded");
  assert.equal(nextSidebarMode("bogus"), "compact");
});

test("sidebar toggle shortcut is Ctrl/Cmd+Shift+B and never uses backslash", () => {
  const ev = (props: any) => ({ ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...props });
  assert.equal(isSidebarToggleShortcut(ev({ ctrlKey: true, shiftKey: true, key: "B" })), true);
  assert.equal(isSidebarToggleShortcut(ev({ metaKey: true, shiftKey: true, key: "b" })), true);
  assert.equal(isSidebarToggleShortcut(ev({ ctrlKey: true, key: "\\" })), false);
  assert.equal(isSidebarToggleShortcut(ev({ ctrlKey: true, altKey: true, key: "\\", getModifierState: (k: string) => k === "AltGraph" })), false);
  // Ctrl/Cmd+B is Bold, not the sidebar toggle; plain B and Alt+Shift+B are not either.
  assert.equal(isSidebarToggleShortcut(ev({ ctrlKey: true, key: "b" })), false);
  assert.equal(isSidebarToggleShortcut(ev({ key: "b" })), false);
  assert.equal(isSidebarToggleShortcut(ev({ ctrlKey: true, altKey: true, shiftKey: true, key: "B" })), false);
});

test("pushRecentElement keeps newest first, dedupes by kind+id, and caps at max", () => {
  const a = { kind: "page", id: "a", title: "A" };
  const b = { kind: "database", id: "b", title: "B" };
  const c = { kind: "page", id: "a", title: "A2" }; // same kind+id as a
  assert.deepEqual(pushRecentElement([], a).map((x: any) => x.id), ["a"]);
  assert.deepEqual(pushRecentElement([a], b).map((x: any) => x.id), ["b", "a"]);
  assert.deepEqual(pushRecentElement([b, a], c).map((x: any) => x.id), ["a", "b"]);
  assert.equal(pushRecentElement([b, a], c)[0]?.title, "A2");
  const many = ["1", "2", "3", "4", "5", "6"].map((id) => ({ kind: "page", id }));
  assert.deepEqual(pushRecentElement(many, { kind: "page", id: "7" }).map((x: any) => x.id), ["7", "1", "2", "3", "4"]);
  assert.deepEqual(pushRecentElement(null, null), []);
});

test("pushRecentElement can keep a longer recent list for the fuzzy finder without repeating items", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ kind: "page", id: `p${i + 1}`, title: `P${i + 1}` }));
  const next = pushRecentElement(many, { kind: "page", id: "p31", title: "P31" }, 40);
  assert.equal(next.length, 31);
  assert.equal(next[0]?.id, "p31");
  assert.deepEqual(next.map((x: any) => x.id), ["p31", ...many.map((x: any) => x.id)]);
  assert.equal(new Set(next.map((x: any) => x.id)).size, next.length);
});

test("compactRecentLimit shows 1–5 recent items based on viewport height", () => {
  assert.equal(compactRecentLimit(900), 5);
  assert.equal(compactRecentLimit(560), 5);
  assert.equal(compactRecentLimit(559), 4);
  assert.equal(compactRecentLimit(500), 4);
  assert.equal(compactRecentLimit(499), 3);
  assert.equal(compactRecentLimit(440), 3);
  assert.equal(compactRecentLimit(439), 2);
  assert.equal(compactRecentLimit(380), 2);
  assert.equal(compactRecentLimit(379), 1);
  assert.equal(compactRecentLimit(0), 1);
  assert.equal(compactRecentLimit(Number.NaN), 1);
});

test("moveSection reorders sections by from→to index and ignores out-of-range", () => {
  const secs = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(moveSection(secs, 2, 0).map((s: any) => s.id), ["c", "a", "b"]);
  assert.deepEqual(moveSection(secs, 0, 2).map((s: any) => s.id), ["b", "c", "a"]);
  assert.deepEqual(moveSection(secs, 1, 1).map((s: any) => s.id), ["a", "b", "c"]);
  assert.deepEqual(moveSection(secs, 5, 0).map((s: any) => s.id), ["a", "b", "c"]);
  assert.deepEqual(moveSection(secs, 0, -1).map((s: any) => s.id), ["a", "b", "c"]);
});

test("firstWorkspaceElement picks the first visible sidebar list item (or null when empty)", () => {
  const els = [
    { kind: "page", id: "P1", title: "Alpha" },
    { kind: "database", id: "D1", title: "Beta" },
    { kind: "page", id: "P2", title: "Fav", favorite: true },
    { kind: "page", id: "P3", title: "Child", parent_id: "P1" },
  ];
  assert.equal(firstWorkspaceElement(els, [])?.id, "P2", "favorites are rendered first");
  const sections = [{ id: "S1", name: "Projects" }];
  const els2 = [
    { kind: "page", id: "C1", title: "Child", parent_id: "P1" },
    { kind: "page", id: "P1", title: "Alpha" },
    { kind: "database", id: "D1", title: "Beta" },
    { kind: "page", id: "P4", title: "In section", section: "S1" },
  ];
  assert.equal(firstWorkspaceElement(els2, sections)?.id, "P4", "custom sections render before Pages");
  assert.equal(firstWorkspaceElement([{ kind: "page", id: "P1", title: "Alpha" }, { kind: "database", id: "D1", title: "Beta" }], [])?.id, "P1");
  assert.equal(firstWorkspaceElement([], []), null);
});

test("compactRecentShortcutIndex maps Ctrl/Cmd+Shift+1..5 by physical digit key", () => {
  const ev = (over: any = {}) => ({ key: "", code: "", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...over });
  assert.equal(compactRecentShortcutIndex(ev({ ctrlKey: true, shiftKey: true, code: "Digit1", key: "!" })), 1);
  assert.equal(compactRecentShortcutIndex(ev({ metaKey: true, shiftKey: true, code: "Digit5", key: "%" })), 5);
  assert.equal(compactRecentShortcutIndex(ev({ ctrlKey: true, shiftKey: true, code: "Numpad3", key: "3" })), 3);
  assert.equal(compactRecentShortcutIndex(ev({ ctrlKey: true, code: "Digit1", key: "1" })), 0, "Shift is required");
  assert.equal(compactRecentShortcutIndex(ev({ ctrlKey: true, shiftKey: true, code: "Digit6", key: "^" })), 0);
  assert.equal(compactRecentShortcutIndex(ev({ ctrlKey: true, shiftKey: true, code: "KeyA", key: "A" })), 0);
  assert.equal(compactRecentShortcutIndex(ev({ ctrlKey: true, shiftKey: true, altKey: true, code: "Digit2" })), 0);
  assert.equal(compactRecentShortcutIndex(null), 0);
});
