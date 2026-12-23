import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compressToBase64,
  decompressFromBase64,
} from "../electron/renderer/lz-string.js";
import {
  emptyDrawing,
  parseDrawingBlock,
  serializeDrawingBlock,
  addShape,
  addText,
  addFreehand,
  addArrow,
  addLink,
  moveElement,
  resizeElement,
  deleteElement,
  resolveArrow,
  elementBounds,
  hitTest,
  DRAWING_SCHEMA_VERSION,
} from "../electron/renderer/drawing-model.js";

test("LZString base64 compression round-trips and matches the standard lz-string alphabet", () => {
  const samples = [
    "",
    "hello",
    JSON.stringify({ v: 1, type: "drawing", elements: [{ id: "a", type: "rect", x: 10, y: 20, w: 100, h: 60 }] }),
    "unicode: café — drawing ✏️",
  ];
  for (const s of samples) {
    const packed = compressToBase64(s);
    assert.match(packed, /^[A-Za-z0-9+/=]+$/, packed);
    assert.equal(decompressFromBase64(packed), s);
  }
  // Known output from pieroxy/lz-string 1.4.5 compressToBase64.
  assert.equal(compressToBase64("Hello, world!"), "BIUwNmD2A0AEDukBOYAmBCIA");
});

test("drawing scene serializes to a compact chunked markdown block and round-trips", () => {
  const scene = emptyDrawing();
  assert.equal(scene.v, DRAWING_SCHEMA_VERSION);
  assert.equal(scene.type, "drawing");
  assert.deepEqual(scene.elements, []);
  const shape = addShape(scene, "rect", { x: 10.12345, y: 20, w: 120, h: 80 });
  addText(scene, { x: 30, y: 40, text: "Hello", fontSize: 18 });
  addFreehand(scene, { points: [[0, 0], [10.5, 4.25], [20, 10]] });
  const link = addLink(scene, { x: 300, y: 80, kind: "page", target: "DOC-ABC", label: "Notes" });
  assert.ok(shape.id.startsWith("el-"));
  assert.equal(link.target, "DOC-ABC");

  const packed = serializeDrawingBlock(scene);
  assert.ok(packed.length > 0);
  assert.ok(!packed.includes("\n\n\n"));
  // Lengthy scenes are chunked on blank lines every <=256 chars.
  const long = emptyDrawing();
  for (let i = 0; i < 20; i++) addShape(long, i % 2 ? "ellipse" : "rect", { x: i * 20, y: i * 10, w: 60, h: 40 });
  const packedLong = serializeDrawingBlock(long);
  assert.ok(packedLong.includes("\n\n"), "chunked payload has blank lines");
  for (const chunk of packedLong.split("\n\n")) assert.ok(chunk.length <= 256, `chunk too long: ${chunk.length}`);

  const back = parseDrawingBlock(packed)!;
  assert.equal(back.v, 1);
  assert.equal(back.elements.length, 4);
  assert.equal(back.elements[0]!.x, 10.1, "coordinates are rounded for compact storage");
  assert.equal(back.elements[2]!.points![1]![1], 4.3);
  assert.equal(back.elements[3]!.target, "DOC-ABC");
  // Raw JSON is also accepted as a fallback.
  assert.equal(parseDrawingBlock(JSON.stringify({ v: 1, type: "drawing", elements: [] }))!.elements.length, 0);
  assert.equal(parseDrawingBlock("not a drawing"), null);
});

test("moving a shape makes bound arrows follow without rewriting arrow endpoints", () => {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { x: 0, y: 0, w: 100, h: 60 });
  const b = addShape(scene, "ellipse", { x: 300, y: 0, w: 120, h: 80 });
  const arrow = addArrow(scene, { from: { id: a.id, side: "right" }, to: { id: b.id, side: "left" } });
  assert.equal(arrow.type, "arrow");
  const before = resolveArrow(scene, arrow);
  assert.deepEqual(before, { x1: 100, y1: 30, x2: 300, y2: 40 });
  moveElement(scene, a.id, 40, 20);
  const after = resolveArrow(scene, arrow);
  assert.deepEqual(after, { x1: 140, y1: 50, x2: 300, y2: 40 }, "arrow follows moved shape");
  assert.equal(arrow.from!.id, a.id);
  // Auto side chooses the facing sides based on relative centers.
  const auto = addArrow(scene, { from: { id: a.id, side: "auto" }, to: { id: b.id, side: "auto" } });
  const r = resolveArrow(scene, auto);
  assert.ok(r.x1 >= 140 && r.x1 <= 240, "starts on moved shape");
  assert.ok(r.x2 >= 300 && r.x2 <= 420, "ends on target shape");
});

test("resize, bounds, hit testing and delete cascade to bound arrows", () => {
  const scene = emptyDrawing();
  const a = addShape(scene, "diamond", { x: 10, y: 10, w: 80, h: 60 });
  const t = addText(scene, { x: 200, y: 20, text: "Note", fontSize: 20 });
  const arrow = addArrow(scene, { from: { id: a.id, side: "right" }, to: { id: t.id, side: "left" } });
  resizeElement(scene, a.id, { x: 10, y: 10, w: 120, h: 90 });
  assert.deepEqual(elementBounds(scene, a.id), { x: 10, y: 10, w: 120, h: 90 });
  assert.equal(hitTest(scene, 20, 20)?.id, a.id);
  assert.equal(hitTest(scene, 1000, 1000), null);
  deleteElement(scene, a.id);
  assert.ok(!scene.elements.some((e) => e.id === a.id));
  assert.ok(!scene.elements.some((e) => e.id === arrow.id), "bound arrow is removed with its shape");
  assert.ok(scene.elements.some((e) => e.id === t.id));
});

test("freehand strokes move as a whole and keep compact point arrays", () => {
  const scene = emptyDrawing();
  const f = addFreehand(scene, { points: [[0, 0], [10, 5], [20, 2]] });
  assert.deepEqual(elementBounds(scene, f.id), { x: 0, y: 0, w: 20, h: 5 });
  moveElement(scene, f.id, 5, 7);
  assert.deepEqual(f.points![0], [5, 7]);
  assert.deepEqual(elementBounds(scene, f.id), { x: 5, y: 7, w: 20, h: 5 });
  assert.equal(hitTest(scene, 15, 10.5)?.id, f.id);
});
