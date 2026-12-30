import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addShape, wrapDrawingText, shapeTextLayout, fitShapeText,
  setShapeText, resizeElementFromHandle, serializeDrawingBlock, parseDrawingBlock, setRotation,
} from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

test("wrapping shapes text to the available width with explicit newlines and long words", () => {
  const lines = wrapDrawingText("one two three four five six", 70, 16);
  assert.ok(lines.length >= 2, `expected wrapping: ${JSON.stringify(lines)}`);
  assert.equal(lines.join(" "), "one two three four five six");
  assert.deepEqual(wrapDrawingText("line one\nline two", 400, 16), ["line one", "line two"]);
  const long = wrapDrawingText("supercalifragilisticexpialidocious", 60, 16);
  assert.ok(long.length >= 2);
  assert.equal(long.join(""), "supercalifragilisticexpialidocious");
  assert.deepEqual(wrapDrawingText("", 100, 16), []);
});

test("shape text grows the shape downwards to fit wrapped lines without scaling text", () => {
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", { x: 100, y: 120, w: 160, h: 45 });
  setShapeText(scene, rect.id, "A long label that needs several wrapped lines inside the shape", { fontSize: 20, fontWeight: "bold" });
  assert.equal(rect.text, "A long label that needs several wrapped lines inside the shape");
  assert.equal(rect.fontSize, 20);
  assert.equal(rect.fontWeight, "bold");
  const layout = shapeTextLayout(rect);
  assert.ok(layout.lines.length >= 3, `wrapped lines: ${JSON.stringify(layout.lines)}`);
  assert.ok(Number(rect.h) >= layout.requiredHeight, `shape grew to fit: ${rect.h} vs ${layout.requiredHeight}`);
  assert.ok(Number(rect.h) > 45, "shape height increased");
  assert.equal(rect.x, 100); assert.equal(rect.y, 120); assert.equal(rect.w, 160, "width and top-left stay fixed when growing downwards");
  // Shrinking the shape wider/narrower never scales the font size; text stays 20px.
  resizeElementFromHandle(scene, rect.id, "w", { x: 80, y: 120 }, { x: 100, y: 120, w: 160, h: rect.h, rotation: 0 });
  assert.equal(rect.fontSize, 20);
  assert.equal(rect.w, 180);
  // No auto-shrink below the current height, but fitShapeText grows if necessary.
  const before = Number(rect.h);
  rect.h = 20;
  assert.equal(fitShapeText(rect), true);
  assert.ok(rect.h >= before, "re-fits after manual height reduction");
});

test("shape text round-trips in compact drawing storage and renders wrapped/centered inside the rotated group", () => {
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", { x: 50, y: 60, w: 180, h: 80 });
  setShapeText(scene, rect.id, "Wrapped shape text that spans a few lines", { fontSize: 18, fontWeight: "bold" });
  setRotation(scene, rect.id, 15);
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  const parsed = round.elements[0]!;
  assert.equal(parsed.text, rect.text);
  assert.equal(parsed.fontSize, 18);
  assert.equal(parsed.fontWeight, "bold");
  assert.equal(parsed.rotation, 15);
  const svg = renderDrawingSvg(round, { resolveLink: () => null });
  assert.match(svg, /transform="rotate\(15 /);
  assert.match(svg, /<text class="drawing-shape-text" text-anchor="middle"/);
  const tspans = svg.match(/<tspan /g) || [];
  assert.ok(tspans.length >= 2, "wrapped lines rendered as tspans");
  assert.match(svg, /font-weight="700"/);
});

test("double-clicking a shape edits its owned textbox and toolbar styles apply to shape text", () => {
  assert.match(renderer, /function editShapeText|editShapeText\(/);
  assert.match(renderer, /Double-click|dblclick|onCanvasDblClick/);
  assert.match(renderer, /fitShapeText/);
  assert.match(renderer, /setShapeText|shapeTextLayout/);
  assert.match(renderer, /el\.type === "rect" \|\| el\.type === "ellipse" \|\| el\.type === "diamond"|isShapeType/);
  assert.match(renderer, /sel && sel\.type === "text"[\s\S]{0,180}sel\.type === "rect"|sel\.type === "text" \|\|/);
  assert.ok(css.includes(".drawing-shape-text"));
  assert.match(guide, /Double-click.*shape|shape.*Double-click/i);
  assert.match(guide, /wrap/i);
  assert.match(adr, /shape text|text inside a shape|textbox/i);
});
