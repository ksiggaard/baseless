import assert from "node:assert/strict";
import { test } from "node:test";
import { fuzzyScore, rankResults } from "../electron/renderer/fuzzy.js";

test("fuzzyScore finds case-insensitive substrings with positions", () => {
  const m = fuzzyScore("ro", "Rocket notes");
  assert.ok(m);
  assert.ok(m.score >= 100);
  assert.deepEqual(m.positions, [0, 1]);
  assert.equal(fuzzyScore("zzz", "Rocket notes"), null);
});

test("fuzzyScore falls back to subsequence matching", () => {
  const m = fuzzyScore("rkt", "Rocket notes");
  assert.ok(m);
  assert.ok(m.score < 100);
  assert.deepEqual(m.positions, [0, 3, 5]); // R-o-c-k-e-t: r=0, k=3, t=5
});

test("fuzzyScore word-start bonus", () => {
  // Substring hits both; the one at a word start gets +20 over a mid-word one.
  const atStart = fuzzyScore("ock", "ockay");
  const mid = fuzzyScore("ock", "rocket");
  assert.ok(atStart!.score > mid!.score);
});

test("rankResults puts title matches before body-only hits and attaches matchPositions", () => {
  const hits = [
    { kind: "page", id: "1", title: "Misc", score: 30 },
    { kind: "page", id: "2", title: "Rocket plans", score: 5 },
    { kind: "page", id: "3", title: "Monthly report", score: 40 },
  ];
  const ranked = rankResults("rkt", hits);
  assert.equal(ranked[0]!.id, "2");
  assert.deepEqual(ranked[0]!.matchPositions, [0, 3, 5]);
  assert.deepEqual(ranked[0]!.title, "Rocket plans");
  assert.equal(ranked[1]!.id, "3"); // body-only: sorted by score desc
  assert.deepEqual(ranked[1]!.matchPositions, []);
});

test("rankResults empty query keeps order and no positions", () => {
  const hits = [
    { kind: "page", id: "1", title: "A", score: 0 },
    { kind: "page", id: "2", title: "B", score: 0 },
  ];
  const ranked = rankResults("", hits);
  assert.deepEqual(ranked.map((r: any) => r.id), ["1", "2"]);
  assert.deepEqual(ranked[0]!.matchPositions, []);
});
