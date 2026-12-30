import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");
const drawingFn = drawingBlock.slice(drawingBlock.indexOf("function renderDrawingBlock("));

test("holding Space temporarily switches the drawing canvas to a pan hand without changing tools", () => {
  assert.match(drawingFn, /let spaceHeld = false/);
  assert.match(drawingFn, /ev\.code !== "Space"/);
  assert.match(drawingFn, /drawing-space-pan/);
  assert.match(drawingFn, /tool === "hand" \|\| ev\.button === 1 \|\| ev\.altKey \|\| spaceHeld/);
  assert.match(drawingFn, /tool === "hand" \|\| spaceHeld\) wrap\.classList\.add\("drawing-panning"\)/);
  assert.match(drawingFn, /addEventListener\("keydown", onSpaceDown\)/);
  assert.match(drawingFn, /addEventListener\("keyup", onSpaceUp\)/);
  assert.match(drawingFn, /input, textarea, select, \[contenteditable='true'\]/);
  assert.match(css, /\.drawing-block\.drawing-space-pan[^{]*\{[^}]*cursor:\s*grab/s);
  assert.match(guide, /Space[^.\n]*(drag|pan)|hold[^.\n]*Space/i);
  assert.match(adr, /Space[^.\n]*(pan|hand)|temporary hand/i);
});
