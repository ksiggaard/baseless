import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDrawing, addShape, addText, addFreehand, addArrow, addLine, addLink, setShapeText, connectorPoints } from "../electron/renderer/drawing-model.js";
import { excalidrawToDrawing, drawingToExcalidraw, serializeExcalidraw } from "../electron/renderer/excalidraw-format.js";

test("Excalidraw import converts shapes, text, connectors, freehand and links", () => {
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", { x: 20, y: 30, w: 140, h: 90, stroke: "#ff0000", fill: "#ffeeaa", strokeWidth: 4, strokeStyle: "dashed", sloppiness: 0, opacity: 0.5, rotation: 15, rounded: true });
  const text = addText(scene, { x: 200, y: 40, text: "Hello", fontSize: 24, fontWeight: "bold", stroke: "#123456" });
  const free = addFreehand(scene, { points: [[10, 10], [30, 40], [60, 20]], stroke: "#00aa00", strokeWidth: 3 });
  const arrow = addArrow(scene, { from: { x: 20, y: 150 }, to: { x: 180, y: 190 }, stroke: "#0000ff", route: "curved", headStart: true });
  const line = addLine(scene, { from: { x: 20, y: 220 }, to: { x: 120, y: 260 }, strokeStyle: "dotted" });
  const link = addLink(scene, { kind: "page", target: "DOC-1", label: "Page link", x: 240, y: 120, w: 180, h: 60 });

  const ex = drawingToExcalidraw(scene);
  assert.equal(ex.type, "excalidraw");
  assert.equal(ex.version, 2);
  const parsed = JSON.parse(serializeExcalidraw(scene));
  assert.equal(parsed.elements.length, ex.elements.length);

  const imported = excalidrawToDrawing(serializeExcalidraw(scene));
  assert.ok(imported);
  assert.equal(imported.skipped, 0);
  const out = imported.scene;
  const r: any = out.elements.find((e: any) => e.id === rect.id);
  assert.equal(r.type, "rect");
  assert.equal(r.x, 20); assert.equal(r.y, 30); assert.equal(r.w, 140); assert.equal(r.h, 90);
  assert.equal(r.fill, "#ffeeaa"); assert.equal(r.stroke, "#ff0000");
  assert.equal(r.strokeWidth, 4); assert.equal(r.strokeStyle, "dashed");
  assert.equal(r.sloppiness, 0); assert.equal(r.opacity, 0.5); assert.equal(r.rotation, 15); assert.equal(r.rounded, true);
  const t: any = out.elements.find((e: any) => e.id === text.id);
  assert.equal(t.type, "text"); assert.equal(t.text, "Hello"); assert.equal(t.fontSize, 24); assert.equal(t.fontWeight, "bold"); assert.equal(t.stroke, "#123456");
  const f: any = out.elements.find((e: any) => e.id === free.id);
  assert.equal(f.type, "freehand"); assert.deepEqual(f.points, [[10, 10], [30, 40], [60, 20]]); assert.equal(f.stroke, "#00aa00");
  const a: any = out.elements.find((e: any) => e.id === arrow.id);
  assert.equal(a.type, "arrow"); assert.deepEqual(a.from, { x: 20, y: 150 }); assert.deepEqual(a.to, { x: 180, y: 190 }); assert.equal(a.headStart, true); assert.equal(a.headEnd, true); assert.equal(a.route, "curved");
  const l: any = out.elements.find((e: any) => e.id === line.id);
  assert.equal(l.type, "line"); assert.equal(l.strokeStyle, "dotted");
  const lk: any = out.elements.find((e: any) => e.id === link.id);
  assert.equal(lk.type, "link"); assert.equal(lk.kind, "page"); assert.equal(lk.target, "DOC-1"); assert.equal(lk.label, "Page link");
});

test("Excalidraw import handles bound text, supports raw Excalidraw JSON and rejects invalid input", () => {
  const raw = {
    type: "excalidraw", version: 2,
    elements: [
      { id: "sh1", type: "rectangle", x: 10, y: 20, width: 120, height: 60, strokeColor: "#1e1e1e", backgroundColor: "transparent", strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100, angle: 0, roundness: { type: 3 }, boundElements: [{ type: "text", id: "tx1" }] },
      { id: "tx1", type: "text", x: 20, y: 35, width: 80, height: 24, text: "Box", originalText: "Box", fontSize: 20, fontWeight: 700, fontFamily: 1, textAlign: "center", verticalAlign: "middle", containerId: "sh1", opacity: 100 },
      { id: "txt2", type: "text", x: 200, y: 20, width: 100, height: 24, text: "Free text", fontSize: 18, fontWeight: 400, textAlign: "left", opacity: 100, angle: Math.PI / 2 },
      { id: "del", type: "rectangle", x: 0, y: 0, width: 10, height: 10, isDeleted: true },
      { id: "img", type: "image", x: 0, y: 0, width: 10, height: 10 },
    ],
    appState: { viewBackgroundColor: "#ffffff" },
  };
  const imported = excalidrawToDrawing(raw);
  assert.ok(imported);
  assert.equal(imported.skipped, 1);
  assert.equal(imported.scene.colorMode, "light");
  const box: any = imported.scene.elements.find((e: any) => e.id === "sh1");
  assert.equal(box.text, "Box");
  assert.equal(box.textAlign || "center", "center");
  assert.equal(box.rounded, true);
  assert.equal(imported.scene.elements.some((e: any) => e.id === "tx1"), false);
  const free: any = imported.scene.elements.find((e: any) => e.id === "txt2");
  assert.equal(free.text, "Free text");
  assert.equal(free.rotation, 90);
  assert.equal(excalidrawToDrawing("not json"), null);
  assert.equal(excalidrawToDrawing({ type: "other", elements: [] }), null);
});

test("Excalidraw export keeps connector points and styled shapes readable", () => {
  const scene = emptyDrawing();
  const s = addShape(scene, "diamond", { x: 5, y: 6, w: 80, h: 50, stroke: "#333", fill: "#eee" });
  setShapeText(scene, s.id, "Decision", { fontSize: 16, fontWeight: "bold", textAlign: "right" });
  const arrow = addArrow(scene, { from: { x: s.id, side: "right" }, to: { x: 200, y: 60 }, waypoints: [[100, 60]], route: "orthogonal" });
  const ex = drawingToExcalidraw(scene);
  const diamond: any = ex.elements.find((e: any) => e.id === s.id);
  assert.equal(diamond.type, "diamond");
  assert.equal(diamond.backgroundColor, "#eee");
  const tx: any = ex.elements.find((e: any) => e.containerId === s.id);
  assert.equal(tx.text, "Decision");
  assert.equal(tx.fontWeight, 700);
  assert.equal(tx.textAlign, "right");
  const ar: any = ex.elements.find((e: any) => e.id === arrow.id);
  assert.equal(ar.type, "arrow");
  assert.equal(ar.endArrowhead, "arrow");
  const pts: any = connectorPoints(scene, arrow);
  assert.equal(ar.x, pts[0][0]); assert.equal(ar.y, pts[0][1]);
  assert.deepEqual(ar.points[0], [0, 0]);
});
