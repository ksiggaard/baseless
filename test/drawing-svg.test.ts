import assert from "node:assert/strict";
import { test } from "node:test";
import { renderDrawingSvg, svgExportBounds } from "../electron/renderer/drawing-svg.js";
import { emptyDrawing, addShape, addText, addFreehand, addArrow, addLink } from "../electron/renderer/drawing-model.js";

function sceneWithAll() {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { x: 40, y: 40, w: 140, h: 80 });
  const b = addShape(scene, "ellipse", { x: 320, y: 60, w: 120, h: 80 });
  addShape(scene, "diamond", { x: 40, y: 200, w: 100, h: 80 });
  addText(scene, { x: 360, y: 200, text: "Notes & ideas", fontSize: 20 });
  addFreehand(scene, { points: [[220, 220], [240, 230], [260, 215], [280, 240]] });
  addArrow(scene, { from: { id: a.id, side: "right" }, to: { id: b.id, side: "left" } });
  addLink(scene, { x: 450, y: 180, w: 180, h: 56, kind: "page", target: "DOC-1", label: "Fallback" });
  return scene;
}

test("SVG renderer draws shapes, text, freehand, bound arrows and link cards", () => {
  const scene = sceneWithAll();
  const svg = renderDrawingSvg(scene, {
    view: { x: 0, y: 0, w: 720, h: 420 },
    selectedId: null,
    resolveLink: (kind, id) => id === "DOC-1" ? { title: "Project map" } : null,
  });
  assert.match(svg, /^<svg[^>]*viewBox="0 0 720 420"/);
  assert.match(svg, /data-drawing-svg/);
  assert.match(svg, /data-element-id="el-/);
  assert.equal((svg.match(/data-element-id=/g) || []).length, 7);
  assert.match(svg, /Project map/, "link target title is resolved dynamically");
  assert.doesNotMatch(svg, /Fallback/);
  assert.match(svg, /Notes &amp; ideas/, "text is XML escaped");
  assert.match(svg, /stroke-linecap="round"/, "freehand uses rounded caps");
  assert.match(svg, /drawing-arrow-head/, "arrow has a hand-drawn head");
});

test("selected elements render selection outline + resize handles in edit mode, not in SVG export", () => {
  const scene = sceneWithAll();
  const shape = scene.elements[0]!;
  const editSvg = renderDrawingSvg(scene, { selectedId: shape.id, resolveLink: () => null });
  assert.match(editSvg, /data-selected="true"/);
  assert.match(editSvg, /data-handle="se"/);
  assert.match(editSvg, /class="drawing-selection"/);
  const exported = renderDrawingSvg(scene, { exportMode: true, selectedId: shape.id, resolveLink: () => null });
  assert.match(exported, /^<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.doesNotMatch(exported, /data-handle=/);
  assert.doesNotMatch(exported, /data-selected=/);
  assert.doesNotMatch(exported, /data-drawing-svg/, "export mode avoids app-only attributes");
  assert.match(exported, /<rect[^>]*fill="#fffdf8"/, "export includes a paper background");
});

test("export bounds wrap content with padding and handle empty drawings", () => {
  assert.deepEqual(svgExportBounds(emptyDrawing()), { x: 0, y: 0, w: 400, h: 240 });
  const b = svgExportBounds(sceneWithAll());
  assert.ok(b.x <= 40 && b.y <= 40);
  assert.ok(b.x + b.w >= 630 && b.y + b.h >= 280);
});
