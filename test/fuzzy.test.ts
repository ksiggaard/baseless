import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fuzzyScore, rankResults } from "../electron/renderer/fuzzy.js";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/05-search.md", import.meta.url), "utf8");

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

test("fuzzy preview renders drawing blocks as SVG instead of raw payload text", () => {
  const start = app.indexOf("function renderPreviewBlocks(");
  const end = app.indexOf("\nfunction renderFuzzyPreviewLoading(", start);
  const fn = app.slice(start, end);
  assert.ok(start >= 0 && end > start, "found renderPreviewBlocks");
  assert.match(fn, /type === "drawing"/, "preview handles drawing blocks");
  assert.match(fn, /renderFuzzyDrawingBlock\(b\)/, "drawing blocks use the visual preview helper");
  assert.doesNotMatch(fn, /return el\("div", rowAttrs\(\), controls\(\), renderLinkBlock\(block\)\)/, "no broken link-preview return");
  const helper = /function renderFuzzyDrawingBlock\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(helper, "found renderFuzzyDrawingBlock");
  assert.match(helper, /parseDrawingBlock\(b\.text \|\| ""\)/, "parses compressed drawing payload");
  assert.match(helper, /renderDrawingSvg\(scene,/, "renders the drawing scene as SVG");
  assert.match(helper, /normalizeDrawingRef\(parsed\.ref\)/, "supports embedded drawing references");
  assert.match(helper, /loadDrawingRef\(embedRef\)/, "resolves embedded drawing references");
  assert.match(helper, /scheduleFuzzyPreview\(\)/, "refreshes preview when an embedded drawing resolves");
  assert.match(css, /\.fuzzy-pv-drawing\s*\{[^}]*border:\s*1px solid var\(--line\)/);
  assert.match(css, /\.fuzzy-pv-drawing svg\s*\{[^}]*width:\s*100%/);
  assert.match(guide, /Drawing blocks\s+render as visual diagrams in the preview/i);
});
