import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");

test("Shift-click extends the existing text selection instead of collapsing it", () => {
  assert.match(app, /function extendCaretSelection\(e\)/);
  const fn = /function extendCaretSelection\(e\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(fn, "found extendCaretSelection");
  assert.match(fn, /sel\.anchorNode/);
  assert.match(fn, /sel\.anchorOffset/);
  assert.match(fn, /setBaseAndExtent\(anchorNode, anchorOffset, pos\.node, pos\.offset\)/);
  assert.match(app, /onmousedown:[\s\S]*?e\.shiftKey[\s\S]*?extendCaretSelection\(e\)/);
});
