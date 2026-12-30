import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, addShape, canonicalScene, parseDrawingBlock, serializeDrawingBlock, setDrawingFullWidth,
} from "../electron/renderer/drawing-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock + blockControls;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0040-inline-drawing-full-width-and-size.md", import.meta.url), "utf8");

test("drawing scenes persist an optional full_width flag; default is not full width", () => {
  const scene = emptyDrawing();
  assert.equal(scene.full_width, undefined);
  addShape(scene, "rect", { x: 0, y: 0, w: 40, h: 30 });
  assert.equal(parseDrawingBlock(serializeDrawingBlock(scene))!.full_width, undefined);
  assert.equal(canonicalScene(scene).full_width, undefined);

  assert.equal(setDrawingFullWidth(scene, true), true);
  assert.equal(scene.full_width, true);
  assert.equal(canonicalScene(scene).full_width, true);
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  assert.equal(round.full_width, true);
  assert.equal(round.elements.length, 1);

  assert.equal(setDrawingFullWidth(scene, false), false);
  assert.equal(scene.full_width, undefined);
  assert.equal(parseDrawingBlock(serializeDrawingBlock(scene))!.full_width, undefined);
  // Raw JSON fallback accepts the flag too.
  const raw = parseDrawingBlock(JSON.stringify({ v: 1, type: "drawing", elements: [], full_width: true }))!;
  assert.equal(raw.full_width, true);
});

test("drawing blocks are not forced full width and have a Full width block-menu toggle", () => {
  assert.match(renderer, /import \{[^}]*setDrawingFullWidth[^}]*\} from "\.\.\/drawing-model\.js"/);
  assert.doesNotMatch(renderer, /if \(block\.type === "drawing"\) return true;/);
  assert.match(renderer, /block\.type === "drawing"\) return parseDrawingBlock\(block\.text\)\?\.full_width === true/);
  assert.match(renderer, /block\.type === "drawing"\)[\s\S]{0,220}setDrawingFullWidth\(scene[\s\S]{0,180}serializeDrawingBlock\(scene\)/);
  const menu = /if \(!multi && block\.type === "drawing"\) \{[\s\S]*?\n    \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(menu, "drawing block menu section exists");
  assert.match(menu, /Full width/);
  assert.match(menu, /toggleBlockFullWidth\(block, blocks\)/);
});

test("drawing blocks fit narrow page and column widths with compact controls", () => {
  const blockRule = /\.block-drawing\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(blockRule, /width:\s*100%/);
  assert.match(blockRule, /min-width:\s*0/);
  const drawingRule = /\.drawing-block\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(drawingRule, /container-type:\s*inline-size/);
  assert.match(drawingRule, /min-width:\s*0/);
  const compact = /@container drawing \(max-width:\s*\d+px\)\s*\{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
  assert.ok(compact, "narrow drawing container rules exist");
  assert.match(compact, /\.drawing-canvas-actions/);
  assert.match(compact, /\.drawing-tool-btn/);
  assert.match(compact, /\.drawing-options-menu/);
  assert.match(compact, /\.drawing-properties-panel/);
});

test("guide and ADR document optional drawing full width and smaller inline sizes", () => {
  assert.match(guide, /Full width/);
  assert.match(guide, /columns|column/i);
  assert.match(guide, /smaller|narrow/i);
  assert.match(commands, /full_width/);
  assert.match(adr, /full_width/);
  assert.match(adr, /default/i);
});
