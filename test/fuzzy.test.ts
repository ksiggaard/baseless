import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fuzzyScore, rankResults, highlightMatchSegments, orderEmptyHits } from "../electron/renderer/fuzzy.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const fuzzyView = readFileSync(new URL("../electron/renderer/features/fuzzy-view.ts", import.meta.url), "utf8");
const css = readCssSource();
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
  const start = fuzzyView.indexOf("function renderPreviewBlocks(");
  const end = fuzzyView.indexOf("\n  function renderFuzzyPreviewLoading(", start);
  const fn = fuzzyView.slice(start, end);
  assert.ok(start >= 0 && end > start, "found renderPreviewBlocks");
  assert.match(fn, /type === "drawing"/, "preview handles drawing blocks");
  assert.match(fn, /renderFuzzyDrawingBlock\(b\)/, "drawing blocks use the visual preview helper");
  assert.doesNotMatch(fn, /return el\("div", rowAttrs\(\), controls\(\), renderLinkBlock\(block\)\)/, "no broken link-preview return");
  const helper = /function renderFuzzyDrawingBlock\([\s\S]*?\n  \}/.exec(fuzzyView)?.[0] ?? "";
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


test("fuzzyScore prefers exact and prefix matches and rewards tight subsequence runs", () => {
  const exact = fuzzyScore("rocket", "Rocket")!;
  const prefix = fuzzyScore("rock", "Rocket")!;
  const mid = fuzzyScore("ock", "Rocket")!;
  assert.ok(exact.score > prefix.score, `${exact.score} > ${prefix.score}`);
  assert.ok(prefix.score > mid.score, `${prefix.score} > ${mid.score}`);
  const tight = fuzzyScore("rkt", "Rocket")!;
  const loose = fuzzyScore("rkt", "R...o...c...k...e...t")!;
  assert.ok(tight.score > loose.score, `${tight.score} > ${loose.score}`);
});

test("rankResults matches multi-token titles out of order and boosts recents and favorites", () => {
  const hits = [
    { kind: "page", id: "1", title: "Misc", score: 200, snippet: "rocket plans" },
    { kind: "page", id: "2", title: "Plans for rocket", score: 5 },
  ];
  const ranked = rankResults("rocket plans", hits);
  assert.equal(ranked[0]!.id, "2", "multi-token title match wins");
  assert.ok(ranked[0]!.matchPositions!.length > 0);
  const ties = [
    { kind: "page", id: "a", title: "Same", score: 10 },
    { kind: "page", id: "b", title: "Same", score: 10 },
  ];
  assert.deepEqual(rankResults("same", ties, { recentIds: ["b"] }).map((x: any) => x.id), ["b", "a"]);
  assert.deepEqual(rankResults("same", ties, { favoriteIds: ["b"] }).map((x: any) => x.id), ["b", "a"]);
});

test("highlightMatchSegments highlights all query tokens in a body snippet", () => {
  assert.deepEqual(highlightMatchSegments("Buy fresh bananas today", "banana"), [
    { text: "Buy fresh ", match: false },
    { text: "banana", match: true },
    { text: "s today", match: false },
  ]);
  assert.deepEqual(highlightMatchSegments("Quick brown fox", "brown quick"), [
    { text: "Quick", match: true },
    { text: " ", match: false },
    { text: "brown", match: true },
    { text: " fox", match: false },
  ]);
  assert.deepEqual(highlightMatchSegments("No match", "zzz"), [{ text: "No match", match: false }]);
  assert.deepEqual(highlightMatchSegments("Text", ""), [{ text: "Text", match: false }]);
});

test("orderEmptyHits puts recents first (most recent first), then favorites, then the rest without duplicates", () => {
  const hits = [
    { kind: "page", id: "a", title: "A", favorite: true },
    { kind: "database", id: "b", title: "B" },
    { kind: "page", id: "c", title: "C", favorite: true },
    { kind: "page", id: "d", title: "D", favorite: true },
  ];
  const ordered = orderEmptyHits(hits, { recentIds: ["b", "d"], favoriteIds: ["c", "d"] });
  assert.deepEqual(ordered.map((h: any) => h.id), ["b", "d", "c", "a"]);
  // Existing favorite flag on a hit also counts as favorite.
  const flagged = orderEmptyHits(hits, { favoriteIds: ["b"] });
  assert.deepEqual(flagged.map((h: any) => h.id), ["b", "a", "c", "d"]);
});

test("fuzzy preview renders slideshows as slide cards and quizzes as question cards, not raw JSON/code blocks", () => {
  const previewFn = /function renderFuzzyPreviewData\([\s\S]*?\n  \}/.exec(fuzzyView)?.[0] ?? "";
  assert.ok(previewFn, "found renderFuzzyPreviewData");
  assert.match(fuzzyView, /import \{[^}]*slideLayoutFor[^}]*\} from "\.\.\/slides-model\.js"/);
  assert.match(fuzzyView, /import \{[^}]*parseQuizPage[^}]*\} from "\.\.\/quiz-model\.js"/);
  assert.match(fuzzyView, /function renderFuzzySlidePreview\(/);
  assert.match(fuzzyView, /function renderFuzzyQuizPreview\(/);
  assert.match(fuzzyView, /renderFuzzySlidePreview\(d\)/);
  assert.match(fuzzyView, /renderFuzzyQuizPreview\(d\)/);
  assert.match(fuzzyView, /pageType === "slides"/);
  assert.match(fuzzyView, /pageType === "quiz"/);
  assert.match(fuzzyView, /slideLayoutFor\(/);
  assert.match(fuzzyView, /parseQuizPage\(/);
  assert.match(previewFn, /renderFuzzySlidePreview\(/);
  assert.match(previewFn, /renderFuzzyQuizPreview\(/);
  assert.match(css, /\.fuzzy-pv-slide\s*\{/);
  assert.match(css, /\.fuzzy-pv-question\s*\{/);
  assert.match(css, /\.fuzzy-pv-answer\.correct\s*\{/);
});

test("fuzzy finder wires accessibility, caching, snippet highlighting and create-page fallback", () => {
  const openFn = /function openFuzzyFinder\(opts: FuzzyOptions = \{\}\)[\s\S]*?\n  \}/.exec(fuzzyView)?.[0] ?? "";
  const closeFn = /function closeFuzzyFinder\([\s\S]*?\n  \}/.exec(fuzzyView)?.[0] ?? "";
  assert.ok(openFn, "found openFuzzyFinder");
  assert.ok(closeFn, "found closeFuzzyFinder");
  assert.match(openFn, /role:\s*"dialog"/);
  assert.match(openFn, /"aria-modal":\s*"true"/);
  assert.match(openFn, /role:\s*"combobox"/);
  assert.match(openFn, /"aria-activedescendant"/);
  assert.match(openFn, /"aria-live":\s*"polite"/);
  assert.match(openFn, /e\.key === "Tab"/);
  assert.match(openFn, /setAttribute\("inert"/);
  assert.match(closeFn, /removeAttribute\("inert"/);
  assert.match(openFn, /previousFocus/);
  assert.match(closeFn, /previousFocus/);
  assert.match(fuzzyView, /previewCache/);
  assert.match(fuzzyView, /searchCache/);
  assert.match(fuzzyView, /highlightMatchSegments\(/);
  assert.match(fuzzyView, /orderEmptyHits\(/);
  assert.match(fuzzyView, /function fuzzyCreatePageFromQuery\(/);
  assert.match(fuzzyView, /fuzzy-create-btn/);
  assert.match(fuzzyView, /rankResults\([\s\S]{0,160}\{\s*recentIds/);
  assert.match(fuzzyView, /recentElements/);
  assert.match(guide, /recent/i);
  assert.match(guide, /favorite/i);
  assert.match(guide, /highlight/i);
});

test("fuzzy finder opens Ctrl/Cmd+Enter in a new tab and Shift+Enter in a new window", () => {
  const openFn = /function openFuzzyFinder\(opts: FuzzyOptions = \{\}\)[\s\S]*?\n  \}/.exec(fuzzyView)?.[0] ?? "";
  assert.ok(openFn, "found openFuzzyFinder");
  assert.match(openFn, /formatShortcut\("Enter", platform\)/);
  assert.match(openFn, /"Shift\+Enter"\),\s*" new window"/);
  const calls = fuzzyView.split("\n").filter((line) => line.includes("fuzzyOpen(hit"));
  assert.ok(calls.length >= 3, "found fuzzyOpen calls");
  assert.ok(calls.some((line) => /ctrlKey/.test(line) && /metaKey/.test(line) && /shiftKey/.test(line)), "modifiers passed to fuzzyOpen");
  const fn = /function fuzzyOpen\([^)]*\)[\s\S]*?\n  \}/.exec(fuzzyView)?.[0] ?? "";
  assert.ok(fn, "found fuzzyOpen");
  assert.match(fn, /api\.openWindow\?\./);
  assert.match(fn, /openElement\([\s\S]{0,160}newTab/);
  assert.match(guide, /Shift\s*\+\s*Enter/);
  assert.match(guide, /new window/i);
});
