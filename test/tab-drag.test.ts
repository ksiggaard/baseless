import assert from "node:assert/strict";
import { test } from "node:test";
import { moveTab, tabDropIndex } from "../electron/renderer/tab-drag.js";

const T = (id: string) => ({ kind: "page", id, title: id });

test("moveTab reorders tabs and returns the new active index of the same active tab", () => {
  const tabs = [T("a"), T("b"), T("c"), T("d")];
  // Move 'a' (0) to after 'c' (index 2 → final index 2)
  let r = moveTab(tabs, 0, 2, 0);
  assert.deepEqual(r.tabs.map((t: any) => t.id), ["b", "c", "a", "d"]);
  assert.equal(r.activeIndex, 2, "active was 'a' (index 0), now at 2");

  // Move 'd' (3) to front; active 'c' was at index 2 and moves to index 3
  r = moveTab(tabs, 3, 0, 2);
  assert.deepEqual(r.tabs.map((t: any) => t.id), ["d", "a", "b", "c"]);
  assert.equal(r.activeIndex, 3, "active 'c' moved from 2 to 3");

  // No-op when from === to
  r = moveTab(tabs, 1, 1, 1);
  assert.deepEqual(r.tabs.map((t: any) => t.id), ["a", "b", "c", "d"]);
  assert.equal(r.activeIndex, 1);
  // Out of range is ignored
  r = moveTab(tabs, 5, 0, 0);
  assert.deepEqual(r.tabs.map((t: any) => t.id), ["a", "b", "c", "d"]);
  assert.equal(r.activeIndex, 0);
});

test("tabDropIndex finds the insertion slot for a pointer x", () => {
  // 4 tabs each 100px wide: [0,100] [100,200] [200,300] [300,400]
  const rects = [
    { left: 0, right: 100 }, { left: 100, right: 200 }, { left: 200, right: 300 }, { left: 300, right: 400 },
  ];
  // Dragging tab 0 ('a'): remaining [b, c, d].
  assert.equal(tabDropIndex(rects, 10, 0), 0, "far left stays at 0");
  assert.equal(tabDropIndex(rects, 280, 0), 2, "right half of tab 2 → after c → [b, c, a, d] (index 2)");
  assert.equal(tabDropIndex(rects, 380, 0), 3, "far right → end of the list");
  // Dragging tab 2 ('c') to the right half of tab 0 → after a → [a, c, b, d] (index 1).
  assert.equal(tabDropIndex(rects, 60, 2), 1);
  assert.equal(tabDropIndex([], 0, 0), 0);
});
