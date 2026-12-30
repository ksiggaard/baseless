import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { emptyDrawing, addShape, addText } from "../electron/renderer/drawing-model.js";
import {
  DRAWING_DEFAULT_VIEW, drawingZoomPercent, zoomDrawingView, fitDrawingView,
  selectionBounds, resetDrawingView,
} from "../electron/renderer/drawing-view.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");
const drawingFn = drawingBlock.slice(drawingBlock.indexOf("function renderDrawingBlock("));

test("drawing view helpers compute zoom percent, anchored zoom, reset and fit", () => {
  assert.deepEqual(resetDrawingView(), { x: 0, y: 0, w: 1000, h: 620 });
  assert.equal(drawingZoomPercent(DRAWING_DEFAULT_VIEW), 100);
  assert.equal(drawingZoomPercent({ x: 0, y: 0, w: 500, h: 310 }), 200);
  assert.equal(drawingZoomPercent({ x: 0, y: 0, w: 2000, h: 1240 }), 50);

  const zoomed = zoomDrawingView({ x: 0, y: 0, w: 1000, h: 620 }, 0.5, { x: 200, y: 100 });
  assert.equal(zoomed.w, 500);
  assert.equal(zoomed.h, 310);
  assert.equal(zoomed.x, 100);
  assert.equal(zoomed.y, 50);
  assert.equal(zoomDrawingView({ x: 0, y: 0, w: 1000, h: 620 }, 0.0001).w, 180, "zoom in clamps");
  assert.equal(zoomDrawingView({ x: 0, y: 0, w: 1000, h: 620 }, 1000).w, 8000, "zoom out clamps");

  const fit = fitDrawingView({ x: 100, y: 50, w: 400, h: 200 }, 1000 / 620);
  assert.ok(fit.x < 100 && fit.y < 50);
  assert.ok(fit.x + fit.w > 500 && fit.y + fit.h > 250);
  assert.ok(Math.abs(fit.w / fit.h - 1000 / 620) < 1e-6, "fit preserves view aspect");
  assert.equal(fit.x + fit.w / 2, 300);
  assert.equal(fit.y + fit.h / 2, 150);
});

test("selection bounds cover the union of selected shapes and text", () => {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { x: 10, y: 20, w: 100, h: 60 });
  const t = addText(scene, { x: 200, y: 120, text: "Hi", fontSize: 18 });
  addShape(scene, "rect", { x: 600, y: 600, w: 40, h: 40 });
  const b = selectionBounds(scene, [a.id, t.id]);
  assert.ok(b);
  assert.ok(b!.x <= 10 && b!.y <= 20);
  assert.ok(b!.x + b!.w >= 200 + Number(t.w));
  assert.ok(b!.y + b!.h >= 120 + Number(t.h));
  assert.equal(selectionBounds(scene, ["missing"]), null);
});

test("drawing mode shows bottom-left zoom controls with all requested actions", () => {
  assert.match(renderer, /from "\.\.\/drawing-view\.js"/);
  assert.match(drawingFn, /class: "drawing-zoom-controls"/);
  assert.match(drawingFn, /class: "drawing-zoom-btn"/);
  assert.match(drawingFn, /drawingZoomPercent\(view\)/);
  assert.match(drawingFn, /zoomDrawingView\(/);
  assert.match(drawingFn, /fitDrawingView\(/);
  assert.match(drawingFn, /selectionBounds\(/);
  assert.match(drawingFn, /resetDrawingView\(/);
  for (const label of ["Zoom in", "Zoom out", "Zoom to fit", "Zoom to selection", "Reset zoom to 100%"]) {
    assert.ok(drawingFn.includes(label), `zoom menu includes ${label}`);
  }
  assert.match(drawingFn, /zoomSelectionBtn\.disabled\s*=\s*[^;]*selectedIds\.size/);
  assert.match(css, /\.drawing-zoom-controls\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.drawing-zoom-controls\s*\{[^}]*left:/);
  assert.match(css, /\.drawing-zoom-controls\s*\{[^}]*bottom:/);
  assert.match(css, /\.drawing-zoom-menu/);
  assert.match(guide, /zoom to fit/i);
  assert.match(guide, /zoom to selection/i);
  assert.match(guide, /100%/);
  assert.match(adr, /zoom to fit|zoom controls/i);
});

test("embedded drawings are non-interactive previews and gain editing/pan/zoom only in drawing mode", () => {
  assert.match(drawingFn, /const preview = !isFocused/);
  assert.match(drawingFn, /const ro = [^;]*preview/);
  const pointerStart = drawingFn.indexOf("function onCanvasPointerDown(ev: any)");
  const pointerBlock = drawingFn.slice(pointerStart, drawingFn.indexOf("function onCanvasWheel(ev: any)", pointerStart));
  assert.ok(pointerBlock.indexOf("if (preview)") >= 0);
  assert.ok(pointerBlock.indexOf("if (preview)") < pointerBlock.indexOf('tool === "hand"'), "preview exits before hand/pan handling");
  assert.match(pointerBlock, /if \(preview\)[\s\S]{0,240}return;/, "preview ignores pointer edits");
  const wheelStart = drawingFn.indexOf("function onCanvasWheel(ev: any)");
  const wheelBlock = drawingFn.slice(wheelStart, drawingFn.indexOf("function onCanvasDblClick(ev: any)", wheelStart));
  const previewIndex = wheelBlock.indexOf("if (preview) return;");
  const preventIndex = wheelBlock.indexOf("ev.preventDefault()");
  assert.ok(previewIndex >= 0 && preventIndex > previewIndex, "preview lets the page scroll instead of zooming");
  assert.match(drawingFn, /toolbar\.style\.display = "none"/);
  assert.match(css, /\.drawing-preview[^{]*\.drawing-svg/);
  assert.match(guide, /drawing mode[^.\n]*full[- ]screen|full[- ]screen[^.\n]*drawing mode/i);
  assert.match(guide, /embedded[^.\n]*(not|non|cannot|preview|read-only)/i);
  assert.match(adr, /embedded[^.\n]*preview|preview[^.\n]*embedded/i);
});
