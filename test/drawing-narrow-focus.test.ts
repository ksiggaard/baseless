import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const drawingFn = drawingBlock.slice(drawingBlock.indexOf("function renderDrawingBlock("));

test("narrow drawing focus view fills the available canvas instead of leaving an auto-height SVG box", () => {
  const wrapRule = /\.drawing-focus-body \.drawing-canvas-wrap\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(wrapRule, /display:\s*flex/);
  assert.match(wrapRule, /flex-direction:\s*column/);
  assert.match(wrapRule, /flex:\s*1/);
  assert.match(wrapRule, /min-height:\s*0/);
  const hostRule = /\.drawing-focus-body \.drawing-svg-host\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(hostRule, /flex:\s*1/);
  assert.match(hostRule, /min-height:\s*0/);
  assert.match(hostRule, /display:\s*flex/);
  const svgRule = /\.drawing-focus-body \.drawing-svg\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(svgRule, /height:\s*100%/);
  const hintRule = /\.drawing-focus-body \.drawing-hint\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(hintRule, /flex:\s*none/);
});

test("focused drawing view adapts its viewBox aspect to the available canvas at narrow viewports", () => {
  assert.match(drawingFn, /function withCanvasAspect/);
  assert.match(drawingFn, /function syncViewAspect/);
  assert.match(drawingFn, /new ResizeObserver/);
  assert.match(drawingFn, /observe\(canvas\)/);
  assert.match(drawingFn, /const fitted = withCanvasAspect\(/);
  assert.match(drawingFn, /requestAnimationFrame\(\(\) => syncViewAspect\(\)\)/);
});
