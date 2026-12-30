import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { extractHeadings, activeHeadingIndex } from "../electron/renderer/toc.js";
import { readRendererSource } from "./renderer-source.ts";

test("extractHeadings maps h1-h4 blocks with uid, level, text and skips empty", () => {
  const blocks = [
    { __uid: 1, type: "paragraph", text: "intro" },
    { __uid: 2, type: "h1", text: "Title" },
    { __uid: 3, type: "h3", text: "  " },
    { __uid: 4, type: "h2", text: "Setup" },
    { __uid: 5, type: "h4", text: "Deep" },
    { __uid: 6, type: "bullet", text: "list" },
    { __uid: 7, type: "h3", text: "Steps" },
  ];
  assert.deepEqual(extractHeadings(blocks), [
    { uid: 2, level: 1, text: "Title" },
    { uid: 4, level: 2, text: "Setup" },
    { uid: 5, level: 4, text: "Deep" },
    { uid: 7, level: 3, text: "Steps" },
  ]);
});

test("extractHeadings tolerates missing blocks", () => {
  assert.deepEqual(extractHeadings(null), []);
  assert.deepEqual(extractHeadings([]), []);
});

test("activeHeadingIndex returns the last heading above the threshold", () => {
  const tops = [100, 300, 600];
  assert.equal(activeHeadingIndex(tops, 50), -1);
  assert.equal(activeHeadingIndex(tops, 100), 0);
  assert.equal(activeHeadingIndex(tops, 299), 0);
  assert.equal(activeHeadingIndex(tops, 450), 1);
  assert.equal(activeHeadingIndex(tops, 2000), 2);
  assert.equal(activeHeadingIndex([], 100), -1);
});

test("full app render tears down the previous page TOC listener", () => {
  const app = readRendererSource();
  const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
  const renderFn = /function render\(\) \{[\s\S]*?\n  \}/.exec(appShell)?.[0] ?? "";
  assert.ok(renderFn, "found render()");
  assert.match(renderFn, /teardownPageToc\(\)/, "render() releases the old TOC scroll listener/DOM");
});

test("Ctrl+A state machine: text first, blocks second, blocks immediately on empty", async () => {
  const { nextCtrlAStep } = await import("../electron/renderer/selection.js");
  let r = nextCtrlAStep(null, 5, 1000, true);
  assert.equal(r.step, "selectText");
  const again = nextCtrlAStep(r.state, 5, 1300, true);
  assert.equal(again.step, "selectBlocks");
  assert.equal(again.state, null);
  // stale: more than window later → text again
  assert.equal(nextCtrlAStep({ uid: 5, time: 1000 }, 5, 5000, true).step, "selectText");
  // other block → text again
  assert.equal(nextCtrlAStep({ uid: 5, time: 1000 }, 6, 1100, true).step, "selectText");
  // empty block → blocks immediately
  assert.equal(nextCtrlAStep(null, 5, 1000, false).step, "selectBlocks");
});
