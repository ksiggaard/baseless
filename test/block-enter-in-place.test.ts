import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const renderer = app + pageEditor;

test("Enter splits and inserts blocks in place without rebuilding the whole page DOM", () => {
  assert.match(app, /function insertBlockRowInPlace\(/);
  assert.match(app, /function replaceBlockRowInPlace\(/);
  assert.match(app, /function appendBlockRowToEditor\(/);
  assert.match(app, /function refreshNumberedMarkers\(/);

  const enterStart = app.indexOf('if (e.key === "Enter" && !e.shiftKey) {');
  const enter = app.slice(enterStart, app.indexOf("\n  // Backspace/Delete:", enterStart));
  assert.match(enter, /replaceBlockRowInPlace\(block, blocks\)/, "split updates only the current row when its text changed");
  assert.match(enter, /insertBlockRowInPlace\(block, next, blocks\)/, "new block row is inserted next to the current row");
  assert.match(enter, /rerenderMain\(\)/, "complex/column layouts still have a full fallback");

  const insertBelow = /function insertBlockBelow\(block, blocks\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(insertBelow, "found insertBlockBelow");
  assert.match(insertBelow, /insertBlockRowInPlace\(block, nb, blocks\)/);
  assert.match(insertBelow, /rerenderMain\(\)/);

  const addStart = renderer.indexOf('class: "block-add"');
  const add = renderer.slice(addStart, addStart + 1200);
  assert.match(add, /appendBlockRowToEditor\(nb, data\.blocks\)/);
  assert.match(add, /rerenderMain\(\)/);

  assert.match(app, /onkeydown: \(e\) => onBlockKeydown\(e, block, blocks\.indexOf\(block\), blocks\)/, "row key handlers resolve block indexes dynamically after in-place inserts");
  assert.match(app, /insertBlockRowInPlace[\s\S]*refreshNumberedMarkers\(/);
  assert.match(app, /replaceBlockRowInPlace[\s\S]*refreshNumberedMarkers\(/);
});
