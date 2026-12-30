import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addShape, addText, addArrow, addLine, setRotation,
  elementsInRect, serializeDrawingBlock, parseDrawingBlock,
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

test("elementsInRect finds shapes, text, arrows and lines intersecting a marquee rectangle", () => {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { x: 10, y: 10, w: 100, h: 60 });
  const b = addShape(scene, "ellipse", { x: 200, y: 20, w: 80, h: 80 });
  const t = addText(scene, { x: 30, y: 120, text: "Hello", fontSize: 18 });
  const arrow = addArrow(scene, { from: { x: 300, y: 150 }, to: { x: 420, y: 150 } });
  const line = addLine(scene, { from: { x: 10, y: 220 }, to: { x: 300, y: 220 } });
  addShape(scene, "rect", { x: 600, y: 600, w: 40, h: 40 });
  assert.deepEqual(new Set(elementsInRect(scene, { x: 0, y: 0, w: 150, h: 100 })), new Set([a.id]));
  assert.deepEqual(new Set(elementsInRect(scene, { x: 0, y: 0, w: 150, h: 160 })), new Set([a.id, t.id]));
  assert.deepEqual(new Set(elementsInRect(scene, { x: 50, y: 0, w: 260, h: 100 })), new Set([a.id, b.id]));
  assert.deepEqual(new Set(elementsInRect(scene, { x: 320, y: 140, w: 30, h: 20 })), new Set([arrow.id]));
  assert.deepEqual(new Set(elementsInRect(scene, { x: 180, y: 215, w: 20, h: 10 })), new Set([line.id]));
  // Rotated elements use their world bounds.
  const r = addShape(scene, "rect", { x: 700, y: 20, w: 100, h: 20 });
  setRotation(scene, r.id, 90);
  assert.ok(elementsInRect(scene, { x: 720, y: 60, w: 20, h: 20 }).includes(r.id));
});

test("renderer marks all selected elements and draws a group selection box in edit mode only", () => {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { x: 20, y: 20, w: 80, h: 50 });
  const b = addText(scene, { x: 150, y: 30, text: "Two", fontSize: 18 });
  const arrow = addArrow(scene, { from: { x: 20, y: 120 }, to: { x: 200, y: 120 } });
  const svg = renderDrawingSvg(scene, { selectedIds: [a.id, b.id, arrow.id], resolveLink: () => null });
  assert.equal((svg.match(/data-selected="true"/g) || []).length, 3);
  assert.match(svg, /class="drawing-selection drawing-selection-group"[^>]*data-selection-group="true"|data-selection-group="true"[^>]*class="drawing-selection/);
  const exported = renderDrawingSvg(scene, { exportMode: true, selectedIds: [a.id, b.id], resolveLink: () => null });
  assert.doesNotMatch(exported, /data-selected=|data-selection-group|drawing-selection/);
  // Serialization stays single-string compatible and is unaffected by selection state.
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  assert.equal(round.elements.length, 3);
});

test("app wires marquee selection, shift-click toggling and group move/delete", () => {
  assert.match(drawingFn, /selectedIds\s*=\s*new Set/);
  assert.match(drawingFn, /elementsInRect\(scene,/);
  assert.match(renderer, /elementsInRect/, "model helper imported");
  assert.match(drawingFn, /shiftKey/, "shift-click toggling");
  assert.match(drawingFn, /function toggleSelection|toggleSelection\(/);
  assert.match(drawingFn, /class: "drawing-marquee"/);
  assert.match(drawingFn, /drawing-marquee/);
  assert.match(drawingFn, /selectedIds[\s\S]{0,160}moveElement\(scene,|for \(const id of [^)]*selectedIds/);
  assert.match(drawingFn, /deleteSelected[\s\S]{0,300}selectedIds/);
  assert.match(css, /\.drawing-marquee\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.drawing-marquee\s*\{[^}]*border:[^;]*dashed/);
  assert.match(guide, /multi[- ]select|multiple elements|marquee|selection square/i);
  assert.match(guide, /Shift.*(toggle|deselect|click)/i);
  assert.match(adr, /multi[- ]select|multiple elements/i);
});
