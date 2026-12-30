import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  emptyDrawing, setDrawingRef, normalizeDrawingRef, drawingRefKey,
  serializeDrawingBlock, parseDrawingBlock, canonicalScene, addShape,
} from "../electron/renderer/drawing-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const editorCommands = readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock + editorCommands;
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

test("drawing scenes can store a compact reference to an existing drawing block", () => {
  const scene = emptyDrawing();
  assert.equal(normalizeDrawingRef(null), null);
  assert.equal(normalizeDrawingRef({ pageId: "" }), null);
  assert.deepEqual(normalizeDrawingRef({ pageId: " DOC-1 ", blockIndex: 2.9 }), { pageId: "DOC-1", blockIndex: 2 });
  assert.deepEqual(normalizeDrawingRef({ pageId: "DOC-1", blockIndex: -4 }), { pageId: "DOC-1", blockIndex: 0 });
  assert.equal(drawingRefKey({ pageId: "DOC-1", blockIndex: 2 }), "DOC-1:2");

  const ref = setDrawingRef(scene, { pageId: "DOC-DRAW", blockIndex: 1 });
  assert.deepEqual(ref, { pageId: "DOC-DRAW", blockIndex: 1 });
  assert.deepEqual(scene.ref, ref);
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  assert.deepEqual(round.ref, { pageId: "DOC-DRAW", blockIndex: 1 });
  assert.deepEqual(round.elements, []);
  assert.deepEqual(canonicalScene(scene).ref, ref);
  assert.equal(setDrawingRef(scene, null), null);
  assert.equal(scene.ref, undefined);

  // Ordinary drawings still round-trip normally and have no ref.
  const normal = emptyDrawing();
  addShape(normal, "rect", { x: 1, y: 2, w: 30, h: 40 });
  const normalRound = parseDrawingBlock(serializeDrawingBlock(normal))!;
  assert.equal(normalRound.ref, undefined);
  assert.equal(normalRound.elements.length, 1);
});

test("slash command can inline an existing drawing and live-resolve its source page", () => {
  assert.match(renderer, /normalizeDrawingRef|setDrawingRef|drawingRefKey/);
  assert.match(renderer, /__drawingembed/);
  assert.match(renderer, /label: "Existing drawing"|Inline existing drawing/);
  assert.match(renderer, /function openExistingDrawingChooser|openExistingDrawingChooser\(/);
  assert.match(renderer, /function insertEmbeddedDrawingBlock|insertEmbeddedDrawingBlock\(/);
  assert.match(renderer, /function loadDrawingRef|loadDrawingRef\(/);
  assert.match(renderer, /state\.drawingRefs/);
  assert.match(renderer, /api\.request\("page", \{ id: ref\.pageId \}\)|api\.request\("page", \{ id: [^}]*pageId/);
  assert.match(renderer, /setDrawingRef\(/);
  assert.match(renderer, /function openDrawingSourceFocus|openDrawingSourceFocus\(/);
  assert.match(renderer, /parseDrawingBlock\(/);
  assert.match(renderer, /if \(type === "drawing"\)/);
});

test("guide and ADR document inlining an existing drawing", () => {
  assert.match(guide, /Existing drawing|existing drawing/i);
  assert.match(guide, /live|linked|source drawing/i);
  assert.match(guide, /crop/i);
  assert.match(commands, /drawing/i);
  assert.match(adr, /ref|reference/i);
  assert.match(adr, /existing drawing/i);
});
