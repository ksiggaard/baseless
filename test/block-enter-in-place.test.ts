import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const renderer = app + pageEditor + blockControls + blockRowView;

test("Enter splits and inserts blocks in place without rebuilding the whole page DOM", () => {
  assert.match(renderer, /function insertBlockRowInPlace\(/);
  assert.match(renderer, /function replaceBlockRowInPlace\(/);
  assert.match(renderer, /function appendBlockRowToEditor\(/);
  assert.match(renderer, /function refreshNumberedMarkers\(/);

  const enterStart = blockRowView.indexOf('if (e.key === "Enter" && !e.shiftKey) {');
  const enter = blockRowView.slice(enterStart, blockRowView.indexOf("\n    // Backspace/Delete:", enterStart) >= 0 ? blockRowView.indexOf("\n    // Backspace/Delete:", enterStart) : blockRowView.indexOf("\n      // Backspace/Delete:", enterStart));
  assert.match(enter, /replaceBlockRowInPlace\(block, blocks\)/, "split updates only the current row when its text changed");
  assert.match(enter, /insertBlockRowInPlace\(block, next, blocks\)/, "new block row is inserted next to the current row");
  assert.match(enter, /rerenderMain\(\)/, "complex/column layouts still have a full fallback");

  const insertBelow = /function insertBlockBelow\([^)]*\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(insertBelow, "found insertBlockBelow");
  assert.match(insertBelow, /insertBlockRowInPlace\(block, nb, blocks\)/);
  assert.match(insertBelow, /rerenderMain\(\)/);

  const addStart = renderer.indexOf('class: "block-add"');
  const add = renderer.slice(addStart, addStart + 1200);
  assert.match(add, /appendBlockRowToEditor\(nb, data\.blocks\)/);
  assert.match(add, /rerenderMain\(\)/);

  assert.match(renderer, /onkeydown: \(e(?:: any)?\) => onBlockKeydown\(e, block, blocks\.indexOf\(block\), blocks\)/, "row key handlers resolve block indexes dynamically after in-place inserts");
  assert.match(blockControls, /insertBlockRowInPlace[\s\S]*refreshNumberedMarkers\(/);
  assert.match(blockControls, /replaceBlockRowInPlace[\s\S]*refreshNumberedMarkers\(/);
});
