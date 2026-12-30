import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addArrow, addLine, connectorPoints, connectorArchHandle,
  setConnectorArchFromPoint, resetConnectorArch, serializeDrawingBlock, parseDrawingBlock,
} from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const svgSrc = readFileSync(new URL("../electron/renderer/drawing-svg.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0065-curved-connector-arch-steering.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("curved arrows and lines can steer their arch by dragging a handle point", () => {
  const scene = emptyDrawing();
  const arrow = addArrow(scene, { from: { x: 0, y: 0 }, to: { x: 300, y: 0 }, route: "curved" });
  const defaultHandle = connectorArchHandle(scene, arrow);
  assert.equal(defaultHandle.x, 150);
  assert.ok(defaultHandle.y < -20, `default arch handle sits above the chord: ${defaultHandle.y}`);
  assert.ok(connectorPoints(scene, arrow).some(([, y]) => y < -10), "default arch rises above the chord");

  // Drag the arch handle below the chord: arch flips side and passes through the point.
  assert.equal(setConnectorArchFromPoint(scene, arrow.id, { x: 150, y: 80 }), true);
  assert.equal((arrow as any).arch, -160);
  const lowPoints = connectorPoints(scene, arrow);
  assert.ok(lowPoints.some(([, y]) => y > 70), "steered arch bows below the chord");
  const lowHandle = connectorArchHandle(scene, arrow);
  assert.ok(Math.abs(lowHandle.x - 150) < 1e-6 && Math.abs(lowHandle.y - 80) < 1e-6, "handle follows the dragged point");

  // Steering above the chord with a shallower height works too.
  assert.equal(setConnectorArchFromPoint(scene, arrow.id, { x: 150, y: -40 }), true);
  assert.equal((arrow as any).arch, 80);
  const highHandle = connectorArchHandle(scene, arrow);
  assert.ok(Math.abs(highHandle.y + 40) < 1e-6);
  assert.ok(connectorPoints(scene, arrow).some(([, y]) => y < -25));

  // Reset restores the default arch; non-curved connectors are unaffected.
  assert.equal(resetConnectorArch(scene, arrow.id), true);
  assert.equal((arrow as any).arch, undefined);
  assert.equal(resetConnectorArch(scene, arrow.id), false);
  assert.ok(connectorArchHandle(scene, arrow).y < -20);

  const line = addLine(scene, { from: { x: 0, y: 100 }, to: { x: 200, y: 100 }, route: "curved", arch: 44 });
  assert.equal((line as any).arch, 44);
  assert.equal(setConnectorArchFromPoint(scene, line.id, { x: 100, y: 130 }), true);
  assert.equal((line as any).arch, -60);
  const straight = addArrow(scene, { from: { x: 0, y: 0 }, to: { x: 100, y: 0 } });
  assert.equal(setConnectorArchFromPoint(scene, straight.id, { x: 50, y: 20 }), false);
  assert.equal((straight as any).arch, undefined);
});

test("steered arch persists for curved connectors and updates SVG bounds and handle", () => {
  const scene = emptyDrawing();
  const arrow = addArrow(scene, { from: { x: 0, y: 0 }, to: { x: 300, y: 0 }, route: "curved" });
  setConnectorArchFromPoint(scene, arrow.id, { x: 150, y: 90 });
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  const roundArrow = round.elements.find((e: any) => e.id === arrow.id) as any;
  assert.equal(roundArrow.arch, -180);
  assert.ok(connectorPoints(round, roundArrow).some(([, y]) => y > 80));
  const svg = renderDrawingSvg(scene, { selectedId: arrow.id, resolveLink: () => null });
  assert.match(svg, /class="[^"]*drawing-arch-handle[^"]*" data-arch="1"[^>]*cy="90"/);
  assert.match(svg, /class="drawing-sketch drawing-connector/);

  // Arch does not leak into export selection handles and is only stored for curved routes.
  const exported = renderDrawingSvg(scene, { exportMode: true, selectedId: arrow.id, resolveLink: () => null });
  assert.doesNotMatch(exported, /data-arch|drawing-arch-handle/);
  const straightScene = emptyDrawing();
  const straight = addArrow(straightScene, { from: { x: 0, y: 0 }, to: { x: 300, y: 0 }, route: "straight", arch: 50 });
  assert.equal((straight as any).arch, undefined);
  const straightSvg = renderDrawingSvg(straightScene, { selectedId: straight.id, resolveLink: () => null });
  assert.doesNotMatch(straightSvg, /data-arch|drawing-arch-handle/);
});

test("UI exposes a draggable arch handle, Reset arch action and docs for steering arches", () => {
  for (const token of ["connectorArchHandle", "setConnectorArchFromPoint", "resetConnectorArch", "data-arch", "Reset arch"]) {
    assert.ok(renderer.includes(token), `app wires ${token}`);
  }
  for (const token of ["drawing-arch-handle", "data-arch", "connectorArchHandle"]) {
    assert.ok(svgSrc.includes(token), `drawing SVG renders ${token}`);
  }
  assert.match(css, /\.drawing-arch-handle/);
  assert.match(css, /\[data-arch\]/);
  assert.match(guide, /arch handle/i);
  assert.match(guide, /flip|other side/i);
  assert.match(guide, /Reset arch/);
  assert.match(adr, /arch/i);
  assert.match(adr, /data-arch|connectorArchHandle/);
  assert.match(adrIndex, /0065/);
});
