import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");

test("collapsed caret line detection uses a real caret rect, not the block top fallback", () => {
  assert.match(app, /function caretClientRect\(/);
  assert.match(app, /function textOffsetIn\(/);
  assert.match(app, /marker\.getBoundingClientRect\(\)/);
  assert.doesNotMatch(app, /const caretTop = caret\.top \|\| box\.top;/, "zero rects must not be treated as the first line");
  assert.match(app, /if \(e\.key === "ArrowUp" && onFirstLine\)/);
  assert.match(app, /if \(e\.key === "ArrowDown" && onLastLine\)/);
});
