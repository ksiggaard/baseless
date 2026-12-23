import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDrawing, addShape, addArrow, addLine } from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";

function pathPoints(d: string): Array<[number, number]> {
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  const out: Array<[number, number]> = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i]!, nums[i + 1]!]);
  return out;
}
function maxRectBoundaryDeviation(points: Array<[number, number]>, x: number, y: number, w: number, h: number): number {
  let max = 0;
  for (const [px, py] of points) {
    const d = Math.min(Math.abs(px - x), Math.abs(px - (x + w)), Math.abs(py - y), Math.abs(py - (y + h)));
    if (d > max) max = d;
  }
  return max;
}
function maxLineDeviation(points: Array<[number, number]>, x1: number, y1: number, x2: number, y2: number): number {
  const len = Math.hypot(x2 - x1, y2 - y1);
  let max = 0;
  for (const [px, py] of points) {
    const d = Math.abs((py - y1) * (x2 - x1) - (px - x1) * (y2 - y1)) / len;
    if (d > max) max = d;
  }
  return max;
}

test("hand-drawn shapes, arrows and lines use a subtle Excalidraw-like roughness", () => {
  const scene = emptyDrawing();
  addShape(scene, "rect", { x: 20, y: 20, w: 180, h: 100 });
  addArrow(scene, { from: { x: 40, y: 220 }, to: { x: 360, y: 240 } });
  addLine(scene, { from: { x: 40, y: 320 }, to: { x: 360, y: 340 } });
  const svg = renderDrawingSvg(scene, { resolveLink: () => null });
  const groups = [...svg.matchAll(/<g data-element-id="[^"]+">([\s\S]*?)<\/g>/g)].map((m) => m[1]!);
  const rectGroup = groups.find((g) => g.includes("drawing-sketch") && !g.includes("drawing-connector"))!;
  const arrowGroup = groups.find((g) => g.includes("drawing-arrow-head"))!;
  const lineGroup = groups.find((g) => g.includes("drawing-line-stroke"))!;
  const ds = (group: string) => [...group.matchAll(/d="([^"]+)"/g)].map((m) => m[1]!);

  const rectDev = Math.max(...ds(rectGroup).flatMap((d) => pathPoints(d).map(([px, py]) => {
    return Math.min(Math.abs(px - 20), Math.abs(px - 200), Math.abs(py - 20), Math.abs(py - 120));
  })));
  assert.ok(rectDev <= 2.8, `shape sketch deviation is subtle: ${rectDev}`);
  assert.ok(rectDev > 0.15, "still visibly hand-drawn, not perfectly straight");

  const arrowShaftDs = [...arrowGroup.matchAll(/class="[^"]*drawing-arrow-shaft[^"]*"[^>]*d="([^"]+)"/g)].map((m) => m[1]!);
  assert.equal(arrowShaftDs.length, 2, "two arrow shaft strokes");
  const arrowDev = Math.max(...arrowShaftDs.map((d) => maxLineDeviation(pathPoints(d), 40, 220, 360, 240)));
  assert.ok(arrowDev <= 2.0, `arrow shaft deviation is subtle: ${arrowDev}`);
  const lineDev = Math.max(...ds(lineGroup).map((d) => maxLineDeviation(pathPoints(d), 40, 320, 360, 340)));
  assert.ok(lineDev <= 2.0, `line shaft deviation is subtle: ${lineDev}`);
  assert.ok(Math.max(arrowDev, lineDev) > 0.1, "connectors still have a hand-drawn wobble");
  // Still double-stroked for the sketch feel, just subtler.
  assert.ok((arrowGroup.match(/class="drawing-sketch/g) || []).length >= 2);
  assert.ok((lineGroup.match(/class="drawing-sketch/g) || []).length >= 2);
});
