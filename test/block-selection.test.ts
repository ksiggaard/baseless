import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const blockInteractions = readFileSync(new URL("../electron/renderer/features/block-interactions.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");

test("Shift-click extends the existing text selection instead of collapsing it", () => {
  assert.match(blockInteractions, /function extendCaretSelection\([^)]*\)/);
  const fn = /function extendCaretSelection\([^)]*\)[\s\S]*?\n  \}/.exec(blockInteractions)?.[0] ?? "";
  assert.ok(fn, "found extendCaretSelection");
  assert.match(fn, /sel\.anchorNode/);
  assert.match(fn, /sel\.anchorOffset/);
  assert.match(fn, /setBaseAndExtent\(anchorNode, anchorOffset, pos\.node, pos\.offset\)/);
  assert.match(blockRowView, /onmousedown:[\s\S]*?e\.shiftKey[\s\S]*?extendCaretSelection\(e\)/);
});
