import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { arrowDownCreatesBlock } from "../electron/renderer/block-nav.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const renderer = app + blockRowView;
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");

test("ArrowDown creates a block after a non-empty last block, but not after an empty one", () => {
  assert.equal(arrowDownCreatesBlock([{ type: "paragraph", text: "hello" }], 0), true);
  assert.equal(arrowDownCreatesBlock([{ type: "paragraph", text: "" }], 0), false);
  assert.equal(arrowDownCreatesBlock([{ type: "paragraph", text: "hello" }, { type: "paragraph", text: "world" }], 0), false);
  assert.equal(arrowDownCreatesBlock([{ type: "image", text: "![x](assets/a.png)" }], 0), true);
});

test("renderer handles ArrowDown at the end of the page by creating a new focused paragraph", () => {
  assert.match(app, /import \{[^}]*arrowDownCreatesBlock[^}]*\} from "\.\/block-nav\.js"/);
  assert.match(renderer, /if \(arrowDownCreatesBlock\(blocks, index\)\)/);
  assert.match(renderer, /insertBlockBelow\(block, blocks\)/);
  const code = /function onCodeKeydown\([^)]*\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";
  assert.match(code, /arrowDownCreatesBlock\(blocks, idx\)/);
  assert.match(guide, /ArrowDown/);
  assert.match(guide, /empty/i);
});
