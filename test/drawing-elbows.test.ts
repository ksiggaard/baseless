import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing,
  addArrow,
  addLine,
  connectorPoints,
  ensureConnectorWaypoints,
  setConnectorWaypoint,
  insertConnectorWaypoint,
  clearConnectorWaypoints,
  serializeDrawingBlock,
  parseDrawingBlock,
} from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const svgSrc = readFileSync(new URL("../electron/renderer/drawing-svg.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0058-multi-elbow-connectors.md", import.meta.url), "utf8");

function assertOrthogonal(pts: Array<[number, number]>) {
  assert.ok(pts.length >= 2, "path has points");
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!;
    assert.ok(Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6, `segment ${i - 1} is horizontal or vertical: ${JSON.stringify([a, b])}`);
  }
}

test("elbow connectors materialize default elbows and can add as many drag waypoints as needed", () => {
  const scene = emptyDrawing();
  const arrow = addArrow(scene, { from: { x: 0, y: 0 }, to: { x: 200, y: 200 }, route: "orthogonal" });
  const defaults = connectorPoints(scene, arrow);
  assert.equal(defaults.length, 4, "default elbow has two bends");
  const waypoints = ensureConnectorWaypoints(scene, arrow.id)!;
  assert.deepEqual(waypoints, [[100, 0], [100, 200]]);
  assert.deepEqual(connectorPoints(scene, arrow), defaults, "materializing does not change geometry");

  assert.equal(setConnectorWaypoint(scene, arrow.id, 0, { x: 50, y: 50 }), true);
  const points = connectorPoints(scene, arrow);
  assertOrthogonal(points);
  assert.ok(points.length >= 6, "dragging one elbow off-axis adds more elbows");
  assert.ok(points.some(([x, y]) => x === 50 && y === 50), "path still passes through dragged waypoint");

  const line = addLine(scene, { from: { x: 0, y: 0 }, to: { x: 240, y: 120 }, route: "orthogonal" });
  ensureConnectorWaypoints(scene, line.id);
  const before = connectorPoints(scene, line);
  const addedIndex = insertConnectorWaypoint(scene, line.id, 1, { x: 120, y: 60 });
  assert.equal(addedIndex, 1);
  assert.equal((line as any).waypoints.length, 3);
  setConnectorWaypoint(scene, line.id, addedIndex, { x: 170, y: 30 });
  const withExtra = connectorPoints(scene, line);
  assertOrthogonal(withExtra);
  assert.ok(withExtra.length > before.length, "new drag waypoint creates extra elbows");
  assert.ok(withExtra.some(([x, y]) => x === 170 && y === 30));

  // Waypoints survive compact serialization.
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  const roundArrow = round.elements.find((e: any) => e.id === arrow.id) as any;
  assert.deepEqual(roundArrow.waypoints, [[50, 50], [100, 200]]);
  const roundLine = round.elements.find((e: any) => e.id === line.id) as any;
  assert.equal(roundLine.waypoints.length, 3);
  assert.equal(clearConnectorWaypoints(scene, arrow.id), true);
  assert.equal((arrow as any).waypoints, undefined);
  assert.deepEqual(connectorPoints(scene, arrow), defaults, "clearing elbows restores automatic elbow route");
});

test("selected elbow connectors expose draggable elbow and add-elbow handles, not in export", () => {
  const scene = emptyDrawing();
  const arrow = addArrow(scene, { from: { x: 0, y: 0 }, to: { x: 200, y: 200 }, route: "orthogonal" });
  const svg = renderDrawingSvg(scene, { selectedId: arrow.id, resolveLink: () => null });
  assert.match(svg, /class="[^"]*drawing-elbow-handle[^"]*" data-elbow="0"/);
  assert.match(svg, /class="[^"]*drawing-elbow-handle[^"]*" data-elbow="1"/);
  assert.match(svg, /class="[^"]*drawing-elbow-add[^"]*" data-add-elbow="0"/);
  const exported = renderDrawingSvg(scene, { exportMode: true, selectedId: arrow.id, resolveLink: () => null });
  assert.doesNotMatch(exported, /data-elbow|data-add-elbow|drawing-elbow-handle|drawing-elbow-add/);

  const straight = addArrow(scene, { from: { x: 0, y: 0 }, to: { x: 200, y: 200 } });
  const straightSvg = renderDrawingSvg(scene, { selectedId: straight.id, resolveLink: () => null });
  assert.doesNotMatch(straightSvg, /data-elbow|data-add-elbow/);
});

test("UI wires elbow dragging, adding elbows by dragging segment handles, clearing and docs", () => {
  for (const token of ["ensureConnectorWaypoints", "setConnectorWaypoint", "insertConnectorWaypoint", "clearConnectorWaypoints", "data-elbow", "data-add-elbow", "Reset elbows"]) {
    assert.ok(renderer.includes(token), `app wires ${token}`);
  }
  for (const token of ["drawing-elbow-handle", "drawing-elbow-add", "data-elbow", "data-add-elbow"]) {
    assert.ok(svgSrc.includes(token), `drawing SVG renders ${token}`);
  }
  assert.match(css, /\.drawing-elbow-handle/);
  assert.match(css, /\.drawing-elbow-add/);
  assert.match(css, /\[data-elbow\]/);
  assert.match(guide, /elbow handle/i);
  assert.match(guide, /add.*elbow|more elbows/i);
  assert.match(adr, /waypoint|elbow/i);
});
