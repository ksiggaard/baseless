import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { navKind, deleteBlockAt, backspaceIntent, deleteIntent } from "../electron/renderer/block-nav.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const renderer = app + blockRowView;
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");

test("every non-text block, including inline databases and dividers, can be keyboard selected", () => {
  for (const type of ["image", "link", "table", "inlinedb", "pagelink", "divider"]) {
    assert.equal(navKind(type), "select", `${type} must be selectable by arrow keys`);
  }
});

test("deleting the first or only block leaves a usable focus target", () => {
  const blocks = [
    { type: "bullet", text: "" },
    { type: "paragraph", text: "after" },
  ];
  const first = deleteBlockAt(blocks, 0);
  assert.equal(first.blocks.length, 1);
  assert.equal(first.blocks[0]!.text, "after");
  assert.deepEqual(first.focus, { index: 0, caret: "start" });

  const only = deleteBlockAt([{ type: "table", text: "{}" }], 0);
  assert.equal(only.blocks.length, 1);
  assert.equal(only.blocks[0]!.type, "paragraph");
  assert.equal(only.blocks[0]!.text, "");
  assert.deepEqual(only.focus, { index: 0, caret: "start" });
});

test("empty text/list blocks and non-text blocks delete directly with Backspace/Delete", () => {
  const emptyList = { type: "bullet", text: "" };
  assert.equal(backspaceIntent(emptyList, 0, [emptyList, { type: "paragraph", text: "x" }], true), "delete");
  assert.equal(backspaceIntent({ type: "image", text: "![x](assets/a.png)" }, 0, [{ type: "image", text: "" }], true), "delete");
  assert.equal(deleteIntent({ type: "inlinedb", text: "{}" }, 0, [{ type: "inlinedb", text: "{}" }], false), "delete");
  assert.equal(backspaceIntent({ type: "paragraph", text: "" }, 0, [{ type: "paragraph", text: "" }], true), "delete");
});

test("Backspace at the start of non-empty text merges lists as well as paragraphs; Delete merges the next text block", () => {
  const prev = { type: "paragraph", text: "one" };
  const cur = { type: "bullet", text: "two" };
  assert.equal(backspaceIntent(cur, 1, [prev, cur], true), "merge-prev");
  assert.equal(backspaceIntent({ type: "bullet", text: "child", depth: 1 }, 1, [{ type: "bullet", text: "root" }, { type: "bullet", text: "child", depth: 1 }], true), "outdent");
  const a = { type: "paragraph", text: "a" };
  const b = { type: "bullet", text: "b" };
  assert.equal(deleteIntent(a, 0, [a, b], true), "merge-next");
});

test("renderer wires keyboard deletion for text blocks and all non-text block rows", () => {
  assert.match(renderer, /from "\.\.\/block-nav\.js"/);
  assert.match(renderer, /backspaceIntent\(block, index, blocks, atStart\)/);
  assert.match(renderer, /e\.key === "Delete"/);
  assert.match(renderer, /selectBlockForKeyboard\(uid\)/);
  const row = /const selectableAttrs = \(\) => \(\{[\s\S]*?\}\);/.exec(blockRowView)?.[0] ?? "";
  assert.match(row, /onkeydown: \(e(?:: any)?\) => \{/);
  assert.match(guide, /Backspace/);
  assert.match(guide, /Delete/);
});
