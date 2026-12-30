import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const editorCommands = readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");
const renderer = app + blockRowView + editorCommands;

test("collapsed caret line detection uses a real caret rect, not the block top fallback", () => {
  assert.match(renderer, /function caretClientRect\(/);
  assert.match(renderer, /function textOffsetIn\(/);
  assert.match(renderer, /marker\.getBoundingClientRect\(\)/);
  assert.doesNotMatch(renderer, /const caretTop = caret\.top \|\| box\.top;/, "zero rects must not be treated as the first line");
  assert.match(renderer, /if \(e\.key === "ArrowUp" && onFirstLine\)/);
  assert.match(renderer, /if \(e\.key === "ArrowDown" && onLastLine\)/);
});
