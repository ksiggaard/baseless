import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addShape, addText, addArrow, addLine,
  arrangeElements, bringToFront, bringForward, sendBackward, sendToBack,
  serializeDrawingBlock, parseDrawingBlock,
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

function ids(scene: any): string[] {
  return scene.elements.map((e: any) => e.type);
}

function sampleScene() {
  const scene = emptyDrawing();
  addShape(scene, "rect", { x: 0, y: 0, w: 80, h: 60 });
  addText(scene, { x: 100, y: 10, text: "Label" });
  addArrow(scene, { from: { x: 0, y: 80 }, to: { x: 120, y: 80 } });
  addLine(scene, { from: { x: 0, y: 120 }, to: { x: 120, y: 120 } });
  return scene;
}

test("shapes, text, arrows and lines can be arranged on the z-axis", () => {
  const scene = sampleScene();
  const rectId = scene.elements[0]!.id;
  const arrowId = scene.elements[2]!.id;
  assert.deepEqual(ids(scene), ["rect", "text", "arrow", "line"]);

  // Bring forward moves up exactly one step; Send backward moves down one.
  assert.equal(bringForward(scene, rectId), true);
  assert.deepEqual(ids(scene), ["text", "rect", "arrow", "line"]);
  assert.equal(sendBackward(scene, rectId), true);
  assert.deepEqual(ids(scene), ["rect", "text", "arrow", "line"]);
  assert.equal(sendBackward(scene, rectId), false, "bottom element cannot move further back");

  // Bring to front / send to back jump the whole stack.
  assert.equal(bringToFront(scene, arrowId), true);
  assert.deepEqual(ids(scene), ["rect", "text", "line", "arrow"]);
  assert.equal(bringToFront(scene, arrowId), false, "top element is already in front");
  assert.equal(sendToBack(scene, arrowId), true);
  assert.deepEqual(ids(scene), ["arrow", "rect", "text", "line"]);
  assert.equal(sendToBack(scene, arrowId), false, "bottom element is already at the back");

  // Last element cannot move forward; unknown ids are harmless no-ops.
  assert.equal(bringToFront(scene, rectId), true);
  assert.deepEqual(ids(scene), ["arrow", "text", "line", "rect"]);
  assert.equal(bringForward(scene, rectId), false, "top element cannot move further forward");
  assert.equal(arrangeElements(scene, ["missing"], "front"), false);
  assert.deepEqual(ids(scene), ["arrow", "text", "line", "rect"]);
});

test("multi-selection arrangement keeps the selected elements' relative order", () => {
  const scene = sampleScene();
  const [rect, text, arrow, line] = scene.elements.map((e) => e.id) as [string, string, string, string];

  assert.equal(bringForward(scene, [rect, arrow]), true);
  assert.deepEqual(ids(scene), ["text", "rect", "line", "arrow"], "both selected elements advance one step");

  assert.equal(sendBackward(scene, [rect, line]), true);
  assert.deepEqual(ids(scene), ["rect", "line", "text", "arrow"], "both selected elements retreat one step");

  assert.equal(bringToFront(scene, [rect, arrow]), true);
  assert.deepEqual(ids(scene), ["line", "text", "rect", "arrow"], "selection moves to top in original order");

  assert.equal(sendToBack(scene, [arrow, text]), true);
  assert.deepEqual(ids(scene), ["text", "arrow", "line", "rect"], "selection moves to back in current z-order");

  assert.equal(arrangeElements(scene, [line], "unknown"), false);
  assert.deepEqual(ids(scene), ["text", "arrow", "line", "rect"]);
});

test("arranged z-order round-trips through drawing storage and SVG rendering order", () => {
  const scene = sampleScene();
  bringToFront(scene, scene.elements[0]!.id);
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  assert.deepEqual(round.elements.map((e) => e.type), ["text", "arrow", "line", "rect"]);
  const svg = renderDrawingSvg(scene, { resolveLink: () => null });
  const order = [...svg.matchAll(/data-element-id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, scene.elements.map((e) => e.id), "SVG paints elements in z-order");
});

test("drawing canvas right-click menu exposes Arrange actions and commits z-order changes", () => {
  assert.match(renderer, /bringToFront.*bringForward.*sendBackward.*sendToBack|arrangeElements/, "drawing model arrangement helpers are imported");
  assert.match(drawingFn, /svgHost\.addEventListener\("contextmenu"/, "drawing canvas handles right-click");
  assert.match(drawingFn, /closeDrawingContextMenu|closeContextMenu|drawing-context-menu/);
  for (const label of ["Arrange", "Bring to Front", "Bring Forward", "Send Backward", "Send to Back", "Delete"]) {
    assert.ok(drawingFn.includes(`"${label}"`) || drawingFn.includes(label), `context menu includes ${label}`);
  }
  for (const icon of ["stack-front", "stack-forward", "stack-backward", "stack-back", "trash"]) {
    assert.ok(drawingFn.includes(`"${icon}"`), `context menu uses Tabler icon ${icon}`);
  }
  assert.match(drawingFn, /data-action": "delete"|data-arrange": "delete"/, "context menu has a Delete action");
  assert.match(drawingFn, /deleteSelected\(\)/, "context menu Delete removes the selected elements");
  assert.match(drawingFn, /drawing-context-backdrop/, "context menu renders a click-catching backdrop so outside clicks dismiss it");
  assert.match(drawingFn, /window\.addEventListener\("(?:pointer|mouse)down", onDown, true\)/, "outside clicks are caught before app handlers");
  assert.match(css, /\.drawing-context-backdrop\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /\.drawing-context-backdrop\s*\{[^}]*inset:\s*0/);
  assert.match(css, /\.drawing-context-item\.drawing-context-danger/);
  assert.match(drawingFn, /selectOnly\(hitId\)|selectOnly\(hit\.id\)/, "right-click selects an unselected element");
  assert.match(drawingFn, /data-arrange|arrangeElements|bringToFront\(scene|bringForward\(scene|sendBackward\(scene|sendToBack\(scene/);
  assert.match(css, /\.drawing-context-menu\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /\.drawing-context-item\s*\{/);
  assert.match(css, /\.drawing-context-item:hover/);
  assert.match(css, /\.drawing-context-head\s*\{/);
  assert.match(guide, /right-click/i);
  assert.match(guide, /Arrange/i);
  assert.match(guide, /Bring to Front/i);
  assert.match(guide, /Bring Forward/i);
  assert.match(guide, /Send Backward/i);
  assert.match(guide, /Send to Back/i);
  assert.match(adr, /z-order|z-axis|arrange/i);
});
