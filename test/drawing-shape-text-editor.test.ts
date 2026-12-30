import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

test("shape text editing uses an invisible, correctly-placed hand-font overlay over the live SVG text", () => {
  const fn = /function editShapeText\(shapeEl: any\)[\s\S]*?\n    \}/.exec(drawingBlock)?.[0] ?? "";
  assert.ok(fn, "found editShapeText");
  assert.match(fn, /positionShapeTextInput\(/, "positions overlay from shape text layout");
  assert.match(fn, /fontFamily.*Architects Daughter|drawing-text-input drawing-shape-text-input/, "uses hand font");
  assert.match(fn, /fitShapeText\(shapeEl\)[\s\S]{0,160}positionShapeTextInput\(ta, shapeEl\)[\s\S]{0,160}updateSvg\(\)/, "live input refits shape and reposition overlay");
  const helper = /function positionShapeTextInput\([\s\S]*?\n    \}/.exec(drawingBlock)?.[0] ?? "";
  assert.ok(helper, "found positionShapeTextInput helper");
  assert.match(helper, /shapeTextLayout\(shapeEl\)/);
  assert.match(helper, /screenPointForWorld\(/);
  assert.match(helper, /lineHeight/);
  assert.match(helper, /textAlign = "center"|textAlign/);
  assert.match(helper, /ta\.style\.transform = shapeEl\.rotation \? `rotate\(\$\{shapeEl\.rotation\}deg\)` : "none"/, "rotates overlay with the shape");

  const rule = /\.drawing-shape-text-input\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(rule, "shape text input CSS");
  assert.match(rule, /background:\s*transparent/);
  assert.match(rule, /border:\s*(0|none)/);
  assert.match(rule, /color:\s*transparent/);
  assert.match(rule, /caret-color:/);
  assert.match(rule, /font-family:\s*["']Architects Daughter["']|var\(--font-hand\)/);
  assert.match(rule, /text-align:\s*center/);
  assert.match(rule, /resize:\s*none/);
  assert.match(css, /\.drawing-shape-text-input::placeholder\s*\{[^}]*(transparent)/);
});
