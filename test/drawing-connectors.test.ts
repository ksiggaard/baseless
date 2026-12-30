import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addShape, addArrow, addLine, setConnectorEndpoint, resolveArrow,
} from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

test("connector endpoints can be detached to free points and re-bound to shapes", () => {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { x: 0, y: 0, w: 100, h: 60 });
  const b = addShape(scene, "ellipse", { x: 300, y: 0, w: 120, h: 80 });
  const arrow = addArrow(scene, { from: { id: a.id, side: "right" }, to: { id: b.id, side: "left" } });
  const line = addLine(scene, { from: { id: a.id, side: "right" }, to: { id: b.id, side: "left" } });
  assert.equal(setConnectorEndpoint(scene, arrow.id, "from", { x: 50, y: 50 }), true);
  assert.deepEqual(arrow.from, { x: 50, y: 50 });
  assert.equal(resolveArrow(scene, arrow).x1, 50);
  assert.equal(setConnectorEndpoint(scene, arrow.id, "from", { id: b.id, side: "auto" }), true);
  assert.equal((arrow.from as { id?: string }).id, b.id);
  assert.equal(setConnectorEndpoint(scene, line.id, "to", { x: 420, y: 140 }), true);
  assert.deepEqual(line.to, { x: 420, y: 140 });
  assert.equal(setConnectorEndpoint(scene, a.id, "from", { x: 0, y: 0 }), false, "non-connectors reject");
  assert.equal(setConnectorEndpoint(scene, line.id, "middle", { x: 0, y: 0 }), false, "unknown end rejects");
});

test("selected arrows and lines show draggable endpoint handles and hand-drawn arrowheads", () => {
  const scene = emptyDrawing();
  const a = addShape(scene, "rect", { x: 40, y: 40, w: 100, h: 60 });
  const arrow = addArrow(scene, { from: { id: a.id, side: "right" }, to: { x: 360, y: 80 } });
  const line = addLine(scene, { from: { x: 40, y: 200 }, to: { x: 360, y: 240 } });
  const arrowSvg = renderDrawingSvg(scene, { selectedId: arrow.id, resolveLink: () => null });
  assert.match(arrowSvg, /data-endpoint="start"/);
  assert.match(arrowSvg, /data-endpoint="end"/);
  assert.match(arrowSvg, /class="[^"]*drawing-endpoint-handle[^"]*" data-endpoint="start"/);
  assert.doesNotMatch(arrowSvg, /class="drawing-selection"/, "connectors do not paint a bounding box");
  assert.match(arrowSvg, /class="[^"]*drawing-endpoint-handle[^"]*"[^>]*r="8"/, "endpoint handles are larger and visible");
  assert.match(arrowSvg, /class="[^"]*drawing-endpoint-hit[^"]*" data-endpoint="start"[^>]*r="16"/, "large invisible hit target for easy clicking");
  assert.match(arrowSvg, /class="drawing-endpoint-halo"/, "soft halo makes endpoint handles stand out");
  assert.match(arrowSvg, /class="drawing-connector-hit"[^>]*stroke-width="18"/, "wide invisible hit stroke for selecting the arrow");
  assert.match(arrowSvg, /class="drawing-arrow-head-hit"[^>]*stroke-width="14"/, "arrowhead has its own hit area");
  assert.match(arrowSvg, /class="drawing-sketch[^"]*drawing-arrow-head"/, "arrowhead arms are hand-drawn sketch strokes");
  assert.match(arrowSvg, /class="drawing-sketch[^"]*drawing-arrow-head-second"/, "arrowhead is double-stroked");
  assert.doesNotMatch(arrowSvg, /<polygon class="drawing-arrow-head"/, "no solid geometric arrowhead triangle");
  // Arrowhead strokes are not part of the main shaft classes.
  const lineOnly = { ...emptyDrawing(), elements: [line] };
  const lineSvg = renderDrawingSvg(lineOnly, { selectedId: line.id, resolveLink: () => null });
  assert.match(lineSvg, /data-endpoint="start"/);
  assert.match(lineSvg, /data-endpoint="end"/);
  assert.doesNotMatch(lineSvg, /class="drawing-selection"/, "lines do not paint a bounding box");
  assert.doesNotMatch(lineSvg, /drawing-arrow-head/);
  // Endpoints are positioned at the resolved anchors.
  const r = resolveArrow(scene, arrow);
  assert.ok(arrowSvg.includes(`cx="${r.x1}" cy="${r.y1}"`) || arrowSvg.includes(`cx="${r.x1.toFixed(1)}"`));
  // Endpoint handles are not in SVG export.
  const exported = renderDrawingSvg(scene, { exportMode: true, selectedId: arrow.id, resolveLink: () => null });
  assert.doesNotMatch(exported, /data-endpoint=|drawing-endpoint-handle/);
});

test("UI wires endpoint handles to free/rebind connectors and styles/document behaviour", () => {
  assert.match(renderer, /setConnectorEndpoint/);
  assert.match(renderer, /data-endpoint/);
  assert.match(renderer, /const endpointEl = target && target\.closest \? target\.closest\("\[data-endpoint\]"\) : null/);
  assert.match(renderer, /const endpoint = which === "start" \? "from" : which === "end" \? "to" : null/);
  assert.match(renderer, /setConnectorEndpoint\(scene, conn\.id, endpoint, targetEl \? \{ id: targetEl\.id, side: "auto" \} : \{ x: p\.x, y: p\.y \}\)/);
  assert.match(renderer, /hitTest\(scene, pt\.x, pt\.y, 11 \/ Math\.max\(0\.1, svgScale\(\)\)\)|hitTest\(scene, pt\.x, pt\.y,/);
  assert.match(css, /\.drawing-endpoint-handle/);
  assert.match(css, /\[data-endpoint\]/);
  assert.match(guide, /endpoint handle/i);
  assert.match(guide, /hand-drawn.*arrowhead|arrowhead.*hand-drawn/i);
  assert.match(adr, /endpoint handle/i);
  assert.match(adr, /arrowhead/i);
});
