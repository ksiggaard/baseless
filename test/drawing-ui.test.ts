import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const editorCommands = readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");
const newPageCommands = readFileSync(new URL("../electron/renderer/features/new-page-commands.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock + blockRowView + editorCommands + newPageCommands;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guidePages = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const guideCommands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

test("app imports the drawing model/SVG modules and wires the drawing block type", () => {
  assert.match(renderer, /from "\.\.\/drawing-model\.js"/);
  assert.match(renderer, /from "\.\.\/drawing-svg\.js"/);
  assert.match(renderer, /keywords: \[[^\]]*"inline-drawing"/);
  assert.match(renderer, /label: "Drawing"/);
  assert.match(renderer, /const NON_EDITABLE_BLOCKS = new Set\(\[[^\]]*"drawing"/);
  assert.match(renderer, /if \(type === "drawing"\) \{[\s\S]{0,300}serializeDrawingBlock\(emptyDrawing\(\)\)/);
  assert.match(renderer, /function renderDrawingBlock\(/);
  assert.match(renderer, /renderDrawingSvg\(/);
  assert.match(renderer, /addShape\(/);
  assert.match(renderer, /addFreehand\(/);
  assert.match(renderer, /addArrow\(/);
  assert.match(renderer, /addLink\(/);
  assert.match(renderer, /exportDrawingSvg|exportMode: true/);
  assert.match(renderer, /openDrawingLinkPicker|function openDrawingLinkPicker/);
});

test("New page menu can create a standalone drawing document", () => {
  const menu = /function openNewPageMenu\([^)]*\)[\s\S]*?\n  \}/.exec(newPageCommands)?.[0] ?? "";
  assert.ok(menu);
  assert.match(menu, /label: "Drawing"/);
  assert.match(menu, /choose\("drawing"\)/);
  assert.match(renderer, /async function createElement\(kind(?:: any)?, opts(?:: any)? = \{\}\)/);
  assert.match(renderer, /kind === "drawing"/);
});

test("drawing editor exposes tools, bound arrows, freehand, text, links and SVG export", () => {
  const fn = /function renderDrawingBlock\([\s\S]*?\n\}/.exec(drawingBlock)?.[0] ?? "";
  assert.ok(fn, "found renderDrawingBlock");
  for (const token of ["renderDrawingSvg", "hitTest", "moveElement", "resizeElement", "deleteDrawingElement", "addText"]) {
    assert.ok(fn.includes(token), `drawing block uses ${token}`);
  }
  assert.match(renderer, /class: "drawing-toolbar"/);
  assert.match(renderer, /table-block, \.drawing-block/);
  assert.match(renderer, /data-tool|setTool/);
  assert.match(css, /\.drawing-block/);
  assert.match(css, /\.drawing-toolbar/);
  assert.match(css, /\.drawing-svg/);
  assert.match(css, /\.drawing-selection/);
  assert.match(css, /\.drawing-handle/);
  assert.match(css, /\.drawing-text-input/);
  assert.match(css, /\.block-drawing/);
});

test("guide and ADR document drawing blocks, /inline-drawing and standalone drawings", () => {
  assert.match(guidePages, /\/inline-drawing/);
  assert.match(guidePages, /Drawing/);
  assert.match(guideCommands, /baseless-drawing/);
  assert.match(adr, /Drawing/);
  assert.match(adr, /LZString/);
  assert.match(adr, /bound arrows/i);
});
