import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addShape, addText, setDrawingColorMode, normalizeDrawingColorMode,
  setDrawingGrid, setDrawingSnap, snapToGrid, snapPointToGrid, DRAWING_GRID_SIZE,
  serializeDrawingBlock, parseDrawingBlock, canonicalScene,
} from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");
const drawingFn = drawingBlock.slice(drawingBlock.indexOf("function renderDrawingBlock("));

test("drawing scenes persist color mode, grid and snap settings and snap points to the grid", () => {
  assert.equal(DRAWING_GRID_SIZE, 20);
  assert.equal(normalizeDrawingColorMode("light"), "light");
  assert.equal(normalizeDrawingColorMode("dark"), "dark");
  assert.equal(normalizeDrawingColorMode("theme"), "theme");
  assert.equal(normalizeDrawingColorMode("nope"), "theme");
  assert.equal(snapToGrid(29), 20);
  assert.equal(snapToGrid(31), 40);
  assert.equal(snapToGrid(-9), 0);
  assert.deepEqual(snapPointToGrid(31, 49), { x: 40, y: 40 });
  assert.deepEqual(snapPointToGrid({ x: 9, y: 11 }), { x: 0, y: 20 });

  const scene = emptyDrawing();
  assert.equal(scene.colorMode, undefined);
  assert.equal(scene.grid, undefined);
  assert.equal(scene.snap, undefined);
  assert.equal(setDrawingColorMode(scene, "theme"), "theme");
  assert.equal(scene.colorMode, undefined, "theme is the default and omitted");
  assert.equal(setDrawingColorMode(scene, "dark"), "dark");
  assert.equal(setDrawingColorMode(scene, "light"), "light");
  setDrawingGrid(scene, true);
  setDrawingSnap(scene, true);
  assert.equal(scene.grid, true);
  assert.equal(scene.snap, true);
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  assert.equal(round.colorMode, "light");
  assert.equal(round.grid, true);
  assert.equal(round.snap, true);
  assert.deepEqual(
    { colorMode: canonicalScene(scene).colorMode, grid: canonicalScene(scene).grid, snap: canonicalScene(scene).snap },
    { colorMode: "light", grid: true, snap: true },
  );
  setDrawingGrid(scene, false);
  setDrawingSnap(scene, false);
  setDrawingColorMode(scene, "theme");
  const clean = parseDrawingBlock(serializeDrawingBlock(scene))!;
  assert.equal(clean.colorMode, undefined);
  assert.equal(clean.grid, undefined);
  assert.equal(clean.snap, undefined);
});

test("renderer draws a subtle blueprint-style fine grid when scene grid is enabled", () => {
  const scene = emptyDrawing();
  addShape(scene, "rect", { x: 20, y: 20, w: 80, h: 60 });
  setDrawingGrid(scene, true);
  const svg = renderDrawingSvg(scene, { view: { x: 0, y: 0, w: 400, h: 300 }, ink: "#111111", background: "#ffffff", resolveLink: () => null });
  assert.match(svg, /class="drawing-grid"/);
  assert.match(svg, /data-grid-size="20"/);
  assert.match(svg, /class="drawing-grid-minor"[^>]*opacity="0\.10"/);
  assert.match(svg, /class="drawing-grid-major"[^>]*opacity="0\.16"/);
  assert.match(svg, /class="drawing-grid-marks"/);
  const plain = emptyDrawing();
  assert.doesNotMatch(renderDrawingSvg(plain, { resolveLink: () => null }), /class="drawing-grid"/);
  const exported = renderDrawingSvg(scene, { exportMode: true, ink: "#111111", background: "#ffffff", resolveLink: () => null });
  assert.match(exported, /class="drawing-grid"/);
});

test("app exposes light/dark/theme canvas modes, grid and snap toggles, and snaps shapes/connectors/text", () => {
  assert.match(renderer, /DRAWING_GRID_SIZE|snapPointToGrid|snapToGrid/);
  assert.match(renderer, /normalizeDrawingColorMode/);
  assert.match(renderer, /setDrawingColorMode/);
  assert.match(renderer, /setDrawingGrid/);
  assert.match(renderer, /setDrawingSnap/);
  assert.match(drawingFn, /const optionsBtn = el\("button"/);
  assert.match(drawingFn, /class: "drawing-options-menu"/);
  for (const label of ["Light", "Dark", "Theme", "Grid", "Snap to grid"]) {
    assert.ok(drawingFn.includes(label), `drawing options includes ${label}`);
  }
  assert.match(drawingFn, /data-color-mode/);
  assert.match(drawingFn, /data-grid-toggle/);
  assert.match(drawingFn, /data-snap-toggle/);
  // Canvas themes resolve fixed light/dark plus current app theme.
  assert.match(renderer, /mode === "light"[\s\S]{0,120}#ffffff/);
  assert.match(renderer, /mode === "dark"[\s\S]{0,120}#12141a/);
  // Snapping wired into creation, text, moving/resizing and connector endpoints.
  assert.match(drawingFn, /scene\.snap/);
  assert.match(drawingFn, /snapPointToGrid\(pt\.x, pt\.y\)|snapPointToGrid\(/);
  assert.match(drawingFn, /snapToGrid\(/);
  assert.match(drawingFn, /beginTextAt\(/);
  assert.match(css, /--drawing-bg/);
  assert.match(css, /--drawing-ink/);
  assert.match(css, /\.drawing-canvas-wrap\s*\{[^}]*background:\s*var\(--drawing-bg/);
  assert.match(css, /\.drawing-svg\s*\{[^}]*background:\s*var\(--drawing-bg/);
  assert.match(guide, /color mode|Light.*Dark.*Theme/i);
  assert.match(guide, /grid/i);
  assert.match(guide, /snap/i);
  assert.match(commands, /colorMode|color mode/i);
  assert.match(adr, /grid/i);
  assert.match(adr, /snap/i);
});
