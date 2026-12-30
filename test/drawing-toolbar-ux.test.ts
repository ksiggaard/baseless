import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");
const drawingFn = drawingBlock.slice(drawingBlock.indexOf("function renderDrawingBlock("));

test("drawing toolbar uses a diamond icon and shows keyboard shortcut letter badges on icons", () => {
  const defs = /const toolDefs = \[([\s\S]*?)\];/.exec(drawingFn)?.[1] ?? "";
  assert.ok(defs, "found drawing tool definitions");
  assert.match(defs, /\["diamond", "Diamond", "D", "diamonds"\]/, "diamond tool uses the Tabler diamonds icon, not a triangle");
  assert.match(defs, /\["rect", "Rect", "R", "rectangle"\]/, "rect tool uses the Tabler rectangle icon, not the crop icon");
  assert.match(defs, /\["freehand", "Pen", "P", "ballpen"\]/, "pen tool uses the Tabler ballpen icon, not the panning hand icon");
  assert.doesNotMatch(defs, /\["freehand", "Pen", "P", "gesture"\]/, "pen tool no longer uses the panning-looking gesture icon");
  assert.doesNotMatch(drawingFn, /"change_history"/, "no triangle icon in drawing toolbar");
  for (const key of ["V", "H", "R", "O", "D", "A", "I", "T", "P", "L"]) {
    assert.match(defs, new RegExp(`"${key}"`), `tool definition includes shortcut ${key}`);
  }
  assert.match(drawingFn, /class: "drawing-tool-key"/, "each tool renders a shortcut letter badge");
  assert.match(drawingFn, /aria-hidden": "true"[\s\S]{0,80}key|el\("span", \{ class: "drawing-tool-key"/);
  assert.match(css, /\.drawing-tool-btn\s*\{[^}]*position:\s*relative/);
  assert.match(css, /\.drawing-tool-key\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.drawing-tool-key\s*\{[^}]*top:/);
  assert.match(guide, /shortcut.*(letter|badge)|(letter|badge).*shortcut/i);
  assert.match(adr, /shortcut (letter|badge)|keyboard shortcut badge/i);
});

test("active drawing tools set a visible canvas cursor so keyboard-selected tools show where to draw", () => {
  assert.match(drawingFn, /wrap\.dataset\.activeTool\s*=\s*tool|dataset\.activeTool\s*=\s*tool/);
  for (const tool of ["rect", "ellipse", "diamond", "arrow", "line", "freehand", "link"]) {
    assert.ok(css.includes(`[data-active-tool="${tool}"]`), `cursor rule exists for ${tool}`);
  }
  assert.match(css, /\[data-active-tool="(rect|ellipse|diamond|arrow|line|freehand|link)"\][^{]*\{[^}]*cursor:\s*crosshair/s);
  assert.match(css, /\[data-active-tool="text"\][^{]*\{[^}]*cursor:\s*text/s);
  assert.match(guide, /crosshair|cursor/i);
  assert.match(adr, /crosshair|cursor/i);
});


test("hand tool drags to pan the canvas and is wired with the H shortcut", () => {
  const defs = /const toolDefs = \[([\s\S]*?)\];/.exec(drawingFn)?.[1] ?? "";
  assert.match(defs, /\["hand", "Hand", "H", "pan_tool"\]/);
  assert.match(drawingFn, /tool === "hand" \|\| ev\.button === 1 \|\| ev\.altKey/, "hand tool shares the canvas pan drag");
  assert.match(drawingFn, /h: "hand"/, "H keyboard shortcut selects the hand tool");
  assert.match(css, /\[data-active-tool="hand"\][^{]*\{[^}]*cursor:\s*grab/s);
  assert.match(css, /\.drawing-panning[^{]*\{[^}]*cursor:\s*grabbing/s);
  assert.match(guide, /Hand[^\n]*`H`/, "guide documents the Hand tool shortcut");
  assert.match(guide, /pan/i);
  assert.match(adr, /hand tool/i);
});


test("canvas panning updates viewBox directly from drag start without per-frame re-render feedback", () => {
  const start = drawingFn.indexOf("// Pan: Hand tool");
  const end = drawingFn.indexOf("const pt = worldPoint(ev);", start);
  const panBlock = start >= 0 && end > start ? drawingFn.slice(start, end) : "";
  assert.ok(panBlock, "found pan branch");
  assert.match(panBlock, /startClient/);
  assert.match(panBlock, /startView/);
  assert.match(panBlock, /svg\.setAttribute\("viewBox"/);
  assert.doesNotMatch(panBlock, /worldPoint\(me\)/, "pan does not recompute world deltas through the moving CTM");
  assert.equal((panBlock.match(/updateSvg\(\)/g) || []).length, 1, "only syncs once when the pan ends");
});


test("Pen tool does not show a selection bounding box while drawing freehand strokes", () => {
  const start = drawingFn.indexOf('if (tool === "freehand")');
  const end = drawingFn.indexOf('if (tool === "link")', start);
  const freehandBlock = start >= 0 && end > start ? drawingFn.slice(start, end) : "";
  assert.ok(freehandBlock, "found freehand tool branch");
  assert.match(freehandBlock, /addFreehand\(/);
  assert.doesNotMatch(freehandBlock, /selectOnly\(|setSelection\(|toggleSelection\(/, "freehand strokes are not selected while drawing");
  assert.match(freehandBlock, /clearSelection\(\)/, "starting a Pen stroke ensures no previous selection box remains");
  assert.match(freehandBlock, /commit\(\)/);
  assert.match(guide, /Pen[^\n]*scroll|Pen[^\n]*selection|selection[^\n]*Pen/i);
  assert.match(guide, /Select[^\n]*click[^\n]*stroke|click[^\n]*stroke[^\n]*Select/i);
});

test("two-finger trackpad scrolling pans the canvas while pinch/ctrl-wheel zooms", () => {
  const start = drawingFn.indexOf("function onCanvasWheel(ev: any)");
  const end = drawingFn.indexOf("function onCanvasDblClick(ev: any)", start);
  const wheelBlock = start >= 0 && end > start ? drawingFn.slice(start, end) : "";
  assert.ok(wheelBlock, "found wheel handler");
  assert.match(wheelBlock, /ev\.ctrlKey/, "pinch-to-zoom gesture is detected");
  assert.match(wheelBlock, /ev\.deltaX/, "horizontal two-finger pan delta is used");
  assert.match(wheelBlock, /view\.x \+=|view\.x =/, "wheel pan moves the view horizontally");
  assert.match(wheelBlock, /view\.y \+=|view\.y =/, "wheel pan moves the view vertically");
  assert.match(wheelBlock, /scheduleViewSync|setTimeout/, "wheel pan syncs after the gesture instead of re-rendering every frame");
  assert.match(wheelBlock, /setAttribute\("viewBox"/, "wheel pan/zoom updates viewBox directly");
  assert.match(guide, /two-finger|trackpad/i);
  assert.match(guide, /pinch/i);
  assert.match(adr, /two-finger|trackpad/i);
});
