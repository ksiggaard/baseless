import assert from "node:assert/strict";
import { test } from "node:test";
import { navKind, moveBlock } from "../electron/renderer/block-nav.js";

const B = (type: string) => ({ type });

test("navKind classifies blocks: text and selectable non-text (including dividers and inline databases)", () => {
  for (const t of ["paragraph", "h1", "h2", "h3", "h4", "bullet", "numbered", "todo", "quote", "code", "raw"]) {
    assert.equal(navKind(t), "text", t);
  }
  for (const t of ["pagelink", "image", "link", "table", "inlinedb", "divider", "step"]) assert.equal(navKind(t), "select", t);
});

test("ArrowDown from a text block moves to the next text block (caret at start)", () => {
  const blocks = [B("paragraph"), B("paragraph")];
  assert.deepEqual(moveBlock(blocks, 0, "down"), { index: 1, mode: "focus", caret: "start" });
});

test("ArrowDown into a page-link selects it instead of skipping; next ArrowDown continues", () => {
  const blocks = [B("paragraph"), B("pagelink"), B("paragraph")];
  assert.deepEqual(moveBlock(blocks, 0, "down"), { index: 1, mode: "select" });
  assert.deepEqual(moveBlock(blocks, 1, "down"), { index: 2, mode: "focus", caret: "start" });
});

test("ArrowDown selects divider and non-text blocks so they can be deleted from the keyboard", () => {
  const blocks = [B("paragraph"), B("divider"), B("link"), B("divider"), B("h2")];
  assert.deepEqual(moveBlock(blocks, 0, "down"), { index: 1, mode: "select" });
  assert.deepEqual(moveBlock(blocks, 1, "down"), { index: 2, mode: "select" });
  assert.deepEqual(moveBlock(blocks, 2, "down"), { index: 3, mode: "select" });
  assert.deepEqual(moveBlock(blocks, 3, "down"), { index: 4, mode: "focus", caret: "start" });
});

test("ArrowUp moves to the previous text block with the caret at the end, or selects a non-text block", () => {
  const blocks = [B("paragraph"), B("image"), B("paragraph")];
  assert.deepEqual(moveBlock(blocks, 2, "up"), { index: 1, mode: "select" });
  assert.deepEqual(moveBlock(blocks, 1, "up"), { index: 0, mode: "focus", caret: "end" });
});

test("ArrowUp from the first block returns to the title", () => {
  assert.deepEqual(moveBlock([B("paragraph"), B("paragraph")], 0, "up"), { index: -1, mode: "title" });
  assert.deepEqual(moveBlock([B("pagelink"), B("paragraph")], 0, "up"), { index: -1, mode: "title" });
});

test("ArrowDown at the last block yields null; dividers are selected rather than skipped", () => {
  assert.deepEqual(moveBlock([B("paragraph"), B("divider")], 0, "down"), { index: 1, mode: "select" });
  assert.equal(moveBlock([B("paragraph")], 0, "down"), null);
  assert.deepEqual(moveBlock([B("paragraph"), B("divider"), B("paragraph")], 2, "up"), { index: 1, mode: "select" });
  assert.deepEqual(moveBlock([B("paragraph"), B("divider"), B("paragraph")], 1, "down"), { index: 2, mode: "focus", caret: "start" });
});

test("ArrowDown from the title goes to the first meaningful block (text focus, non-text select)", () => {
  // fromIndex -1 = title
  assert.deepEqual(moveBlock([B("paragraph"), B("paragraph")], -1, "down"), { index: 0, mode: "focus", caret: "start" });
  assert.deepEqual(moveBlock([B("pagelink"), B("paragraph")], -1, "down"), { index: 0, mode: "select" });
  assert.deepEqual(moveBlock([B("divider"), B("paragraph")], -1, "down"), { index: 0, mode: "select" });
  assert.equal(moveBlock([], -1, "down"), null);
});

import { moveBlockForSelection } from "../electron/renderer/block-nav.js";

test("Shift+Arrow selection jumps to the next/previous TEXT block (skipping non-text)", () => {
  const blocks = [B("paragraph"), B("pagelink"), B("image"), B("paragraph"), B("divider"), B("h2")];
  assert.equal(moveBlockForSelection(blocks, 0, "down"), 3);
  assert.equal(moveBlockForSelection(blocks, 3, "up"), 0);
  assert.equal(moveBlockForSelection(blocks, 3, "down"), 5);
  assert.equal(moveBlockForSelection(blocks, 0, "up"), null, "no block above the first");
  assert.equal(moveBlockForSelection(blocks, 5, "down"), null, "no block below the last");
});
