import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addShape, addArrow, addLine, moveElement, deleteElement, hitTest,
  resolveArrow, serializeDrawingBlock, parseDrawingBlock,
} from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

test("lines bind to shapes like arrows and move/delete with them", () => {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { x: 0, y: 0, w: 100, h: 60 });
  const b = addShape(scene, "ellipse", { x: 300, y: 0, w: 120, h: 80 });
  const line = addLine(scene, { from: { id: a.id, side: "right" }, to: { id: b.id, side: "left" } });
  assert.equal(line.type, "line");
  assert.deepEqual(resolveArrow(scene, line), { x1: 100, y1: 30, x2: 300, y2: 40 });
  moveElement(scene, a.id, 20, 10);
  assert.deepEqual(resolveArrow(scene, line), { x1: 120, y1: 40, x2: 300, y2: 40 });
  assert.equal(hitTest(scene, 200, 40)?.id, line.id);
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  assert.ok(round.elements.some((e) => e.id === line.id && e.type === "line"));
  deleteElement(scene, a.id);
  assert.ok(!scene.elements.some((e) => e.id === line.id), "bound line is removed with its shape");
});

test("arrows and lines render as hand-drawn double strokes", () => {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { x: 40, y: 60, w: 100, h: 60 });
  addArrow(scene, { from: { id: a.id, side: "right" }, to: { x: 320, y: 100 } });
  addLine(scene, { from: { x: 40, y: 200 }, to: { x: 320, y: 230 } });
  const svg = renderDrawingSvg(scene, { resolveLink: () => null });
  const arrow = /<g data-element-id="[^"]+">([\s\S]*?)<\/g>/g;
  const groups = [...svg.matchAll(arrow)].map((m) => m[1]!);
  assert.equal(groups.length, 3);
  const arrowGroup = groups.find((g) => g.includes("drawing-arrow-head"))!;
  const lineGroup = groups.find((g) => g.includes("drawing-line-stroke") && !g.includes("drawing-arrow-head"))!;
  assert.ok(arrowGroup, "arrow group rendered");
  assert.ok(lineGroup, "line group rendered");
  assert.ok((arrowGroup.match(/class="drawing-sketch/g) || []).length >= 2, "arrow shaft is double-stroked");
  assert.ok((lineGroup.match(/class="drawing-sketch/g) || []).length >= 2, "line is double-stroked");
  assert.doesNotMatch(lineGroup, /drawing-arrow-head/, "plain lines have no arrowhead");
  // The shafts are wobbly polylines, not a single straight L segment.
  assert.match(arrowGroup, /d="M [^"]* L [^"]* L /);
  assert.match(lineGroup, /d="M [^"]* L [^"]* L /);
});

test("line tool is wired with its own icon and shortcut, and docs/ADR mention hand-drawn connectors", () => {
  assert.match(renderer, /import \{[^}]*addLine[^}]*\} from "\.\.\/drawing-model\.js"/);
  assert.match(renderer, /\["line", "Line", "I", "horizontal_rule"\]/);
  assert.match(renderer, /i: "line"/);
  assert.match(renderer, /tool === "arrow" \|\| tool === "line"/);
  assert.match(guide, /Line.*\(`I`\)/);
  assert.match(guide, /hand-drawn|double stroke/i);
  assert.match(adr, /`line`/);
  assert.match(adr, /double stroke|double-stroke/i);
});
