import assert from "node:assert/strict";
import { test } from "node:test";
import { createHistory } from "../electron/renderer/page-history.js";

const snap = (n: number) => ({ title: `T${n}`, blocks: [{ type: "paragraph", text: `b${n}` }] });

test("record + undo/redo walk states; a new change clears redo", () => {
  const h = createHistory();
  assert.equal(h.canUndo(), false);
  assert.equal(h.canRedo(), false);
  h.record(snap(1), { now: 1000 });
  h.record(snap(2), { now: 2000 });
  h.record(snap(3), { now: 3000 });
  assert.deepEqual(h.undo(), snap(2));
  assert.deepEqual(h.undo(), snap(1));
  assert.equal(h.undo(), null, "nothing before the first recorded state");
  assert.equal(h.canRedo(), true);
  assert.deepEqual(h.redo(), snap(2));
  assert.deepEqual(h.redo(), snap(3));
  assert.equal(h.redo(), null);
  // undo once, then a new change drops the redo branch
  h.undo();
  h.record(snap(9), { now: 4000 });
  assert.equal(h.canRedo(), false);
  assert.equal(h.redo(), null);
});

test("recording the same state twice is a no-op", () => {
  const h = createHistory();
  h.record(snap(1), { now: 1000 });
  h.record(snap(1), { now: 2000 });
  assert.equal(h.canUndo(), false);
});

test("coalescing folds rapid changes into one undo step", () => {
  const h = createHistory();
  h.record(snap(0), { now: 1000 });
  h.record(snap(1), { now: 5000 });
  // rapid typing burst within the 1000 ms window
  h.record(snap(2), { coalesce: 1000, now: 5500 });
  h.record(snap(3), { coalesce: 1000, now: 6000 });
  h.record(snap(4), { coalesce: 1000, now: 6400 });
  // undo → state before the burst
  assert.deepEqual(h.undo(), snap(1));
  // pause > window, then another change is its own undo step
  h.record(snap(5), { coalesce: 1000, now: 6400 + 1500 });
  h.record(snap(6), { coalesce: 1000, now: 6400 + 1700 });
  assert.deepEqual(h.undo(), snap(5));
});

test("history is bounded (oldest entries dropped)", () => {
  const h = createHistory(3);
  for (let i = 0; i < 10; i++) h.record(snap(i), { now: i * 10000 });
  let last = null;
  let count = 0;
  for (;;) {
    const u = h.undo();
    if (u === null) break;
    last = u;
    count++;
  }
  assert.equal(count, 3, "kept last 3 undo steps");
  assert.deepEqual(last, snap(6));
});
