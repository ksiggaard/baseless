import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { emptyDrawing, addShape } from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";

const cssGuide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

function roundedPath(svg: string): string {
  return /<path class="drawing-sketch" d="([^"]+)"/.exec(svg)?.[1] ?? "";
}

test("rounded rectangle strokes draw real curved corners instead of diagonal chamfers", () => {
  const scene = emptyDrawing();
  addShape(scene, "rect", {
    id: "el-rounded-corners", x: 40, y: 40, w: 160, h: 100,
    rounded: true, sloppiness: 0, fill: "blue",
  });
  const svg = renderDrawingSvg(scene, { resolveLink: () => null });
  const d = roundedPath(svg);
  assert.ok(d, "found rounded rectangle sketch path");
  assert.match(d, /Q|[CA]/, "rounded corners use curved SVG path commands");
  assert.ok((d.match(/Q/g) || []).length >= 8, "all four corners and edges are curved smoothly");
  assert.match(svg, /<rect[^>]*rx="18"[^>]*fill="/, "rounded fill uses matching corner radius");

  // Sample the curve: no point should jump across a square corner as a diagonal chamfer.
  // A chamfer from (182,40) to (200,58) would pass exactly through (191,49); a true
  // rounded corner curves closer to the corner and leaves the straight-edge run short.
  const numbers = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  assert.ok(numbers.length > 20, "rounded outline has dense corner samples");
  // Wait, the fill radius is 18, so the top-right arc is centered at (182, 58).
  // Verify at least one sampled curve point lies in the corner band close to the arc.
  const curvePoints: Array<[number, number]> = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) curvePoints.push([numbers[i]!, numbers[i + 1]!]);
  const inTopRightCorner = curvePoints.some(([x, y]) => x > 172 && x < 200 && y > 40 && y < 68 && x + y < 240);
  assert.ok(inTopRightCorner, "curve follows the top-right rounded corner arc");
});

test("rounded rectangle corners stay rounded at every sloppiness level and in export mode", () => {
  for (const sloppiness of [0, 1, 2]) {
    const scene = emptyDrawing();
    addShape(scene, "rect", {
      id: `el-round-${sloppiness}`, x: 20, y: 20, w: 180, h: 100,
      rounded: true, sloppiness,
    });
    const svg = renderDrawingSvg(scene, { resolveLink: () => null });
    const d = roundedPath(svg);
    assert.match(d, /Q|[CA]/, `sloppiness ${sloppiness} keeps curved corners`);
    assert.ok(d.endsWith("Z"), "rounded outline closes cleanly");
    const exported = renderDrawingSvg(scene, { exportMode: true, resolveLink: () => null });
    assert.match(roundedPath(exported), /Q|[CA]/);
  }
  assert.match(cssGuide, /rounded/i);
  assert.match(adr, /rounded rectangle corners/i);
});
