import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const renderer = app + blockRowView;
const tableModel = readFileSync(new URL("../electron/renderer/table-block.js", import.meta.url), "utf8");
const inlineModel = readFileSync(new URL("../electron/renderer/inline-database.js", import.meta.url), "utf8");

test("table and inline database blocks have a remembered full-width toggle", () => {
  assert.match(app, /function blockIsFullWidth\(/);
  assert.match(app, /function toggleBlockFullWidth\(/);
  assert.ok(renderer.includes("block-full-width"));
  assert.match(renderer, /block\.type === "table"[\s\S]{0,500}full_width/);
  assert.match(renderer, /block\.type === "inlinedb"[\s\S]{0,500}full_width/);
  assert.match(blockControls, /Full width/);
  assert.match(tableModel, /full_width/);
  assert.match(inlineModel, /full_width/);
});

test("full-width blocks break out to almost the full content width while leaving room for block controls", () => {
  const rule = /\.block-row\.block-full-width\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(rule, "missing full-width block CSS");
  assert.match(rule, /width:\s*calc\(100cqw\s*-\s*40px\)/);
  assert.match(rule, /margin-left:\s*calc\(50%\s*-\s*50cqw\s*\+\s*32px\)/);
  assert.match(rule, /max-width:\s*calc\(100cqw\s*-\s*40px\)/);
});
