import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addShape, addFreehand, addArrow, addLink,
  setRotation, resizeElementFromHandle, resolveArrow, hitTest, elementBounds, elementWorldBounds,
} from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg, svgExportBounds } from "../electron/renderer/drawing-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock + pageEditor;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

test("rotation affects anchors, hit testing and world bounds", () => {
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", { x: 0, y: 0, w: 100, h: 60 });
  assert.equal(setRotation(scene, rect.id, 90), true);
  assert.equal(rect.rotation, 90);
  // Right anchor rotates to the bottom (50,60) for a 90° turn around center.
  const arrow = addArrow(scene, { from: { id: rect.id, side: "right" }, to: { x: 200, y: 200 } });
  const r = resolveArrow(scene, arrow);
  assert.deepEqual([r.x1, r.y1], [50, 80]);
  // Hit testing uses the rotated geometry.
  const thin = addShape(scene, "rect", { x: 0, y: 0, w: 100, h: 20 });
  setRotation(scene, thin.id, 90);
  assert.equal(hitTest(scene, 50, 50)?.id, thin.id, "inside rotated box");
  assert.equal(hitTest(scene, 10, 10)?.id, undefined, "outside rotated box");
  const wb = elementWorldBounds(scene, thin);
  assert.ok(wb.x <= 41 && wb.x + wb.w >= 59, `world bounds rotate width: ${JSON.stringify(wb)}`);
  assert.ok(wb.y <= -39 && wb.y + wb.h >= 59, `world bounds rotate height: ${JSON.stringify(wb)}`);
  assert.deepEqual(elementBounds(scene, thin), { x: 0, y: 0, w: 100, h: 20 }, "local bounds remain unrotated");
});

test("resize handles keep the opposite corner fixed on rotated elements", () => {
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", { x: 0, y: 0, w: 100, h: 60 });
  setRotation(scene, rect.id, 90);
  const start = { x: 0, y: 0, w: 100, h: 60, rotation: 90 };
  assert.equal(resizeElementFromHandle(scene, rect.id, "se", { x: 20, y: 100 }, start), true);
  assert.deepEqual(
    { x: rect.x, y: rect.y, w: rect.w, h: rect.h, rotation: rect.rotation },
    { x: -10, y: 10, w: 120, h: 60, rotation: 90 },
    "se resize on a 90° rotated rect matches local-frame geometry",
  );
  // East edge handle only changes width.
  const scene2 = emptyDrawing();
  const r2 = addShape(scene2, "rect", { x: 10, y: 20, w: 80, h: 40 });
  resizeElementFromHandle(scene2, r2.id, "e", { x: 140, y: 999 }, { x: 10, y: 20, w: 80, h: 40, rotation: 0 });
  assert.deepEqual({ x: r2.x, y: r2.y, w: r2.w, h: r2.h }, { x: 10, y: 20, w: 130, h: 40 });
  // Freehand resizes by scaling its points.
  const scene3 = emptyDrawing();
  const f = addFreehand(scene3, { points: [[0, 0], [10, 5], [20, 10]] });
  resizeElementFromHandle(scene3, f.id, "se", { x: 40, y: 20 }, { x: 0, y: 0, w: 20, h: 10, rotation: 0, points: f.points!.map((p) => [...p]) });
  assert.equal(f.w, 40); assert.equal(f.h, 20);
  assert.deepEqual(f.points![2], [40, 20]);
});

test("SVG renders rotated elements with eight resize handles and a rotate handle", () => {
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", { x: 80, y: 80, w: 160, h: 90 });
  setRotation(scene, rect.id, 25);
  const svg = renderDrawingSvg(scene, { selectedId: rect.id, resolveLink: () => null });
  assert.match(svg, /transform="rotate\(25 /);
  for (const h of ["nw", "n", "ne", "e", "se", "s", "sw", "w"]) {
    assert.match(svg, new RegExp(`data-handle="${h}"`), `missing handle ${h}`);
  }
  assert.match(svg, /data-rotate="1"/, "rotate handle");
  assert.match(svg, /class="drawing-rotate-handle"/);
  // Export mode also includes rotated geometry in its bounds, without handles.
  const exported = renderDrawingSvg(scene, { exportMode: true, selectedId: rect.id, resolveLink: () => null });
  assert.doesNotMatch(exported, /data-handle=|data-rotate=/);
  const b = svgExportBounds(scene);
  assert.ok(b.w >= 170 && b.h >= 170, `rotated bounds grow: ${JSON.stringify(b)}`);
});

test("hand-drawn shapes use sketchy double strokes", () => {
  const scene = emptyDrawing();
  addShape(scene, "rect", { x: 20, y: 20, w: 160, h: 90 });
  addShape(scene, "ellipse", { x: 220, y: 30, w: 120, h: 80 });
  const svg = renderDrawingSvg(scene, { resolveLink: () => null });
  assert.ok((svg.match(/class="drawing-sketch(?:\s|")/g) || []).length >= 4, "each shape has at least two rough stroke paths");
});

test("drawing blocks have a full-app focused view with icons and rotation/resize wiring", () => {
  assert.match(renderer, /drawingFocus/);
  assert.match(renderer, /function openDrawingFocus|openDrawingFocus\(/);
  assert.match(renderer, /drawing-focus-main/);
  assert.match(renderer, /drawing-focus-body/);
  assert.match(renderer, /Back to page/);
  assert.match(renderer, /open_in_full/);
  assert.match(renderer, /data-rotate/);
  assert.match(renderer, /resizeElementFromHandle/);
  assert.match(renderer, /setRotation/);
  for (const icon of ["near_me", "rectangle", "circle", "diamond", "arrow_forward", "title", "ballpen", "link", "delete", "download"]) {
    assert.ok(renderer.includes(`"${icon}"`), `toolbar uses icon ${icon}`);
  }
  assert.match(renderer, /class: "mi"/);
  assert.match(css, /\.drawing-focus-main/);
  assert.match(css, /\.drawing-focus-body/);
  assert.match(css, /\.drawing-tool-btn \.mi/);
  assert.match(css, /\.drawing-rotate-handle/);
  assert.match(css, /data-handle="nw"/);
  assert.match(css, /data-handle="n"/);
});

test("guide and ADR cover focus view, icons, hand-drawn look and rotate/resize handles", () => {
  assert.match(guide, /Open/);
  assert.match(guide, /full app|app frame|full view/i);
  assert.match(guide, /rotate/i);
  assert.match(adr, /rotation|rotate/i);
  assert.match(adr, /hand-drawn|sketch/i);
});
