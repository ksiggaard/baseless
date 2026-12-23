import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guidePages = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const guideCommands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

test("app imports the drawing model/SVG modules and wires the drawing block type", () => {
  assert.match(app, /from "\.\/drawing-model\.js"/);
  assert.match(app, /from "\.\/drawing-svg\.js"/);
  assert.match(app, /keywords: \[[^\]]*"inline-drawing"/);
  assert.match(app, /label: "Drawing"/);
  assert.match(app, /const NON_EDITABLE_BLOCKS = new Set\(\[[^\]]*"drawing"/);
  assert.match(app, /if \(type === "drawing"\) \{[\s\S]{0,300}serializeDrawingBlock\(emptyDrawing\(\)\)/);
  assert.match(app, /function renderDrawingBlock\(/);
  assert.match(app, /renderDrawingSvg\(/);
  assert.match(app, /addShape\(/);
  assert.match(app, /addFreehand\(/);
  assert.match(app, /addArrow\(/);
  assert.match(app, /addLink\(/);
  assert.match(app, /exportDrawingSvg|exportMode: true/);
  assert.match(app, /openDrawingLinkPicker|function openDrawingLinkPicker/);
});

test("New page menu can create a standalone drawing document", () => {
  const menu = /function openNewPageMenu\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(menu);
  assert.match(menu, /label: "Drawing"/);
  assert.match(menu, /choose\("drawing"\)/);
  assert.match(app, /async function createElement\(kind, opts = \{\}\)/);
  assert.match(app, /kind === "drawing"/);
});

test("drawing editor exposes tools, bound arrows, freehand, text, links and SVG export", () => {
  const fn = /function renderDrawingBlock\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(fn, "found renderDrawingBlock");
  for (const token of ["renderDrawingSvg", "hitTest", "moveElement", "resizeElement", "deleteDrawingElement", "addText"]) {
    assert.ok(fn.includes(token), `drawing block uses ${token}`);
  }
  assert.match(app, /class: "drawing-toolbar"/);
  assert.match(app, /table-block, \.drawing-block/);
  assert.match(app, /data-tool|setTool/);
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
