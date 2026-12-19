import assert from "node:assert/strict";
import { test } from "node:test";
import { clamp01, clampPoint, layerBounds, hitTestLayer, arrowHeadPoints, drawLayers, strokePx, wrapText, textFont, drawTextLayer } from "../electron/renderer/annotate.js";

test("clamp01 clamps and coerces", () => {
  assert.equal(clamp01(-1), 0);
  assert.equal(clamp01(2), 1);
  assert.equal(clamp01(0.5), 0.5);
  assert.equal(clamp01("x"), 0);
});

test("clampPoint normalizes and clamps to the rect", () => {
  const rect = { left: 100, top: 50, width: 200, height: 100 };
  assert.deepEqual(clampPoint(150, 100, rect), { x: 0.25, y: 0.5 });
  assert.deepEqual(clampPoint(0, 0, rect), { x: 0, y: 0 });
  assert.deepEqual(clampPoint(999, 999, rect), { x: 1, y: 1 });
});

test("layerBounds covers every kind", () => {
  const br = layerBounds({ kind: "rect", x: 0.4, y: 0.3, w: -0.2, h: 0.1 }); assert.ok(Math.abs(br.x0 - 0.2) < 1e-9 && Math.abs(br.y0 - 0.3) < 1e-9 && Math.abs(br.x1 - 0.4) < 1e-9 && Math.abs(br.y1 - 0.4) < 1e-9);
  const be = layerBounds({ kind: "ellipse", x: 0.1, y: 0.2, w: 0.3, h: 0.1 });
  assert.ok(Math.abs(be.x0 - 0.1) < 1e-9 && Math.abs(be.y0 - 0.2) < 1e-9 && Math.abs(be.x1 - 0.4) < 1e-9 && Math.abs(be.y1 - 0.3) < 1e-9);
  const bl = layerBounds({ kind: "line" as const, x0: 0.8, y0: 0.2, x1: 0.1, y1: 0.9 });
  assert.ok(Math.abs(bl.x0 - 0.1) < 1e-9 && Math.abs(bl.y0 - 0.2) < 1e-9 && Math.abs(bl.x1 - 0.8) < 1e-9 && Math.abs(bl.y1 - 0.9) < 1e-9);
  const ba = layerBounds({ kind: "arrow" as const, x0: 0.1, y0: 0.5, x1: 0.3, y1: 0.2 });
  assert.ok(Math.abs(ba.x0 - 0.1) < 1e-9 && Math.abs(ba.y0 - 0.2) < 1e-9 && Math.abs(ba.x1 - 0.3) < 1e-9 && Math.abs(ba.y1 - 0.5) < 1e-9);
  assert.deepEqual(layerBounds({ kind: "pen", points: [[0.5, 0.1], [0.2, 0.6], [0.7, 0.8]] }), { x0: 0.2, y0: 0.1, x1: 0.7, y1: 0.8 });
  const bt = layerBounds({ kind: "text", x: 0.1, y: 0.2, w: 0.2, h: 0.05 }); assert.ok(Math.abs(bt.x0 - 0.1) < 1e-9 && Math.abs(bt.y0 - 0.2) < 1e-9 && Math.abs(bt.x1 - 0.3) < 1e-9 && Math.abs(bt.y1 - 0.25) < 1e-9);
});

test("hitTestLayer for shapes, lines and text", () => {
  assert.equal(hitTestLayer({ kind: "rect", x: 0.1, y: 0.1, w: 0.2, h: 0.2 }, 0.2, 0.2), true);
  assert.equal(hitTestLayer({ kind: "rect", x: 0.1, y: 0.1, w: 0.2, h: 0.2 }, 0.5, 0.5), false);
  const line = { kind: "line" as const, x0: 0, y0: 0, x1: 1, y1: 1 };
  assert.equal(hitTestLayer(line, 0.5, 0.5, 0.02), true);
  assert.equal(hitTestLayer(line, 0.5, 0.6, 0.02), false);
  assert.equal(hitTestLayer({ kind: "text", x: 0.1, y: 0.1, w: 0.2, h: 0.1 }, 0.15, 0.15), true);
  assert.equal(hitTestLayer({ kind: "text", x: 0.1, y: 0.1, w: 0.2, h: 0.1 }, 0.4, 0.15), false);
  assert.equal(hitTestLayer({ kind: "pen", points: [[0, 0], [1, 0]] }, 0.5, 0.01, 0.02), true);
});

test("arrowHeadPoints are behind the tip at the spread angle", () => {
  const [a, b] = arrowHeadPoints(0, 0, 100, 0, 10);
  assert.ok(Math.abs(a[0] - (100 - 10 * Math.cos(Math.PI / 7))) < 1e-9);
  assert.ok(Math.abs(a[1] - (10 * Math.sin(Math.PI / 7))) < 1e-9);
  assert.ok(Math.abs(b[1] + 10 * Math.sin(Math.PI / 7)) < 1e-9);
});

test("strokePx is an absolute pixel width (min 1)", () => {
  assert.equal(strokePx(1, 1000, 500), 1);
  assert.equal(strokePx(8), 8);
  assert.equal(strokePx(0.2), 1);
});

test("drawLayers maps normalized coords into pixels", () => {
  const calls: any[] = [];
  const ctx = {
    save(){}, restore(){}, beginPath(){ calls.push(["beginPath"]); },
    moveTo(x: number, y: number){ calls.push(["moveTo", x, y]); }, lineTo(x: number, y: number){ calls.push(["lineTo", x, y]); },
    stroke(){ calls.push(["stroke"]); }, strokeRect(x: number, y: number, w: number, h: number){ calls.push(["strokeRect", x, y, w, h]); },
    ellipse(...a: number[]){ calls.push(["ellipse", ...a]); }, fillText(t: string, x: number, y: number){ calls.push(["fillText", t, x, y]); },
    setDashes(){},
  };
  drawLayers(ctx as unknown as CanvasRenderingContext2D, [{ kind: "rect", x: 0.1, y: 0.2, w: 0.3, h: 0.1, color: "#ff0000", stroke: 2 }], 200, 100);
  assert.deepEqual(calls.find((c) => c[0] === "strokeRect"), ["strokeRect", 20, 20, 60, 10]);
  drawLayers(ctx as unknown as CanvasRenderingContext2D, [{ kind: "text", x: 0.5, y: 0.5, text: "hi", size: 0.1, color: "#fff" }], 200, 100);
  assert.deepEqual(calls.find((c) => c[0] === "fillText"), ["fillText", "hi", 100, 50]);
  drawLayers(ctx as unknown as CanvasRenderingContext2D, [{ kind: "line", x0: 0, y0: 0, x1: 1, y1: 1, stroke: 1 }], 100, 100);
  assert.deepEqual(calls.find((c) => c[0] === "moveTo"), ["moveTo", 0, 0]);
  assert.deepEqual(calls.find((c) => c[0] === "lineTo"), ["lineTo", 100, 100]);
});

test("wrapText breaks lines to fit maxWidth and honours explicit newlines", () => {
  const ctx = { measureText: (t: string) => ({ width: t.length * 10 }) };
  assert.deepEqual(wrapText(ctx, "aa bb cc", 60), ["aa bb", "cc"]);
  assert.deepEqual(wrapText(ctx, "aaaaaaaa", 30), ["aaa", "aaa", "aa"]);
  assert.deepEqual(wrapText(ctx, "one\ntwo", 100), ["one", "two"]);
});

test("textFont applies weight/style/mono options", () => {
  assert.match(textFont({ bold: true }, 20), /^700 20px system-ui/);
  assert.match(textFont({ italic: true, bold: true, mono: true }, 12), /^italic 700 12px ui-monospace/);
  assert.match(textFont({}, 12), /^400 12px/);
});

test("drawTextLayer wraps boxed text and uses top baseline", () => {
  const drawn: any[] = [];
  const ctx: any = {
    save(){}, restore(){}, measureText: (t: string) => ({ width: t.length * 10 }),
    fillText(t: string, x: number, y: number) { drawn.push([t, x, y]); },
  };
  drawTextLayer(ctx, { kind: "text", text: "aa bb cc", x: 0.5, y: 0.5, w: 0.3, color: "#fff", size: 0.1 }, 100, 50, 10, 200, 100);
  assert.equal(drawn.length, 2);
  assert.deepEqual(drawn[0], ["aa bb", 100, 50]);
  assert.equal(drawn[1][2], 50 + 12.5);
  assert.equal(ctx.textBaseline, "top");
});

test("bent line passes through its midpoint offset and hit-tests along the curve", async () => {
  const { linePoints, lineMidpoint } = await import("../electron/renderer/annotate.js");
  const L = { kind: "line" as const, x0: 0, y0: 0.5, x1: 1, y1: 0.5, bend: 200 };
  const mid = lineMidpoint(L);
  assert.ok(Math.abs(mid[0] - 0.5) < 1e-6);
  assert.ok(Math.abs(mid[1] - 0.7) < 1e-3); // bend 200 → +0.2 perpendicular offset
  const pts = linePoints(L, 24);
  const m = pts[12]!;
  assert.ok(Math.abs(m[1] - 0.7) < 1e-3);
  assert.equal(hitTestLayer(L, 0.5, 0.7, 0.02), true);
  assert.equal(hitTestLayer({ ...L, bend: 0 }, 0.5, 0.7, 0.02), false);
});

test("rotatePoint rotates around a center", async () => {
  const { rotatePoint } = await import("../electron/renderer/annotate.js");
  const [x, y] = rotatePoint(1, 0, 0, 0, Math.PI / 2) as [number, number];
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y - 1) < 1e-9);
});

test("resizeLayerFromHandle moves the dragged edge only", async () => {
  const { resizeLayerFromHandle } = await import("../electron/renderer/annotate.js");
  const orig = { kind: "rect" as const, x: 0.2, y: 0.2, w: 0.4, h: 0.3 };
  const L = { ...orig };
  resizeLayerFromHandle(L, orig, "se", 0.1, 0.1);
  assert.ok(Math.abs(L.x - 0.2) < 1e-9 && Math.abs(L.y - 0.2) < 1e-9);
  assert.ok(Math.abs(L.w - 0.5) < 1e-9 && Math.abs(L.h - 0.4) < 1e-9);
  resizeLayerFromHandle(L, orig, "n", 0, -0.05);
  assert.ok(Math.abs(L.y - 0.15) < 1e-9 && Math.abs(L.h - 0.35) < 1e-9);
  // Never collapses below a tiny minimum.
  resizeLayerFromHandle(L, orig, "e", -1, 0);
  assert.ok(L.w >= 0.01);
});

test("resizeRotatedLayer keeps rotation and opposite edge fixed", async () => {
  const { resizeRotatedLayer, rotatePoint } = await import("../electron/renderer/annotate.js");
  const orig = { kind: "rect" as const, x: 0.2, y: 0.2, w: 0.2, h: 0.2, rot: 90 };
  const L = { ...orig };
  // Handle "e" is at local +x; with rot=90 the world direction is +y.
  resizeRotatedLayer(L, orig, "e", 0, 0.1);
  assert.equal(L.rot, 90);
  assert.ok(Math.abs(L.w - 0.3) < 1e-9, `w=${L.w}`);
  // The "w" edge should have stayed where it was (rotated world point).
  const ocx = orig.x + orig.w / 2, ocy = orig.y + orig.h / 2;
  const [wx, wy] = rotatePoint(orig.x - ocx, orig.y - ocy, 0, 0, Math.PI / 2) as [number, number];
  const wEdgeOld = [ocx + wx, ocy + wy];
  const ncx = L.x! + L.w! / 2, ncy = L.y! + L.h! / 2;
  const [wx2, wy2] = rotatePoint(L.x! - ncx, L.y! - ncy, 0, 0, Math.PI / 2) as [number, number];
  const wEdgeNew = [ncx + wx2, ncy + wy2];
  assert.ok(Math.hypot(wEdgeOld[0]! - wEdgeNew[0]!, wEdgeOld[1]! - wEdgeNew[1]!) < 1e-6);
});
