import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addShape, addText, setDrawingCrop, normalizeCrop,
  serializeDrawingBlock, parseDrawingBlock, canonicalScene,
} from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");
const drawingFn = drawingBlock.slice(drawingBlock.indexOf("function renderDrawingBlock("));

test("drawing scenes persist an optional rounded crop frame in the compact block payload", () => {
  const scene = emptyDrawing();
  addShape(scene, "rect", { x: 10, y: 10, w: 100, h: 60 });
  addShape(scene, "ellipse", { x: 600, y: 600, w: 80, h: 60 });
  assert.equal(scene.crop, undefined);
  const crop = setDrawingCrop(scene, { x: 12.345, y: 20, w: 220.67, h: 140.22 });
  assert.deepEqual(crop, { x: 12.3, y: 20, w: 220.7, h: 140.2 });
  assert.deepEqual(scene.crop, crop);
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  assert.deepEqual(round.crop, crop);
  assert.deepEqual(canonicalScene(scene).crop, crop);
  // Tiny/invalid crops are rejected and null clears the frame.
  assert.equal(normalizeCrop({ x: 0, y: 0, w: 0, h: 20 }), null);
  assert.equal(setDrawingCrop(scene, { x: 0, y: 0, w: 0, h: 0 }), null);
  assert.equal(scene.crop, undefined);
  setDrawingCrop(scene, { x: 5, y: 6, w: 70, h: 50 });
  assert.equal(setDrawingCrop(scene, null), null);
  assert.equal(scene.crop, undefined);
});

test("renderer draws a crop frame guide in editor mode and uses a crop view for inline framing", () => {
  const scene = emptyDrawing();
  addShape(scene, "rect", { x: 20, y: 20, w: 120, h: 80 });
  addShape(scene, "rect", { x: 500, y: 400, w: 120, h: 80 });
  setDrawingCrop(scene, { x: 10, y: 10, w: 280, h: 200 });
  const full = renderDrawingSvg(scene, {
    view: { x: 0, y: 0, w: 1000, h: 620 },
    cropFrame: scene.crop,
    resolveLink: () => null,
  });
  assert.match(full, /class="drawing-crop-frame"/);
  assert.match(full, /data-crop-frame="true"/);
  assert.match(full, /class="drawing-crop-dim"[^>]*fill-rule="evenodd"/);
  const inline = renderDrawingSvg(scene, { view: scene.crop, resolveLink: () => null });
  assert.match(inline, /viewBox="10 10 280 200"/, "inline view is the crop frame");
  assert.doesNotMatch(inline, /data-crop-frame/, "inline crop view is clean without edit guides");
  assert.doesNotMatch(renderDrawingSvg(scene, { exportMode: true, cropFrame: scene.crop, resolveLink: () => null }), /drawing-crop-frame/);
});

test("app wires the Crop tool, draft drag, inline cropped view, focus guide and clear action", () => {
  const defs = /const toolDefs = \[([\s\S]*?)\];/.exec(drawingFn)?.[1] ?? "";
  assert.match(defs, /\["crop", "Crop", "C", "crop"\]/);
  assert.match(drawingFn, /c: "crop"/, "C shortcut selects the crop tool");
  assert.match(renderer, /setDrawingCrop/);
  assert.match(drawingFn, /setDrawingCrop\(scene,/);
  assert.match(drawingFn, /class: "drawing-crop-draft"/);
  assert.match(drawingFn, /data-crop-frame|cropFrame:/);
  assert.match(drawingFn, /isInlineCropView|scene\.crop \? scene\.crop : view|scene\.crop &&/);
  assert.match(drawingFn, /Clear crop/);
  assert.match(css, /\[data-active-tool="crop"\][^{]*\{[^}]*cursor:\s*crosshair/s);
  assert.match(css, /\.drawing-crop-draft\s*\{[^}]*position:\s*absolute/);
  assert.match(guide, /Crop.*`C`|`C`.*Crop/);
  assert.match(guide, /inline[^.]*crop|crop[^.]*inline/i);
  assert.match(adr, /crop/i);
  assert.match(adr, /inline/i);
});
