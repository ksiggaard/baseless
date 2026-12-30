import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock + appShell;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

test("drawing focus mode takes over the entire app frame", () => {
  assert.match(renderer, /const drawingFocusActive =/, "render computes active drawing focus");
  assert.match(renderer, /app\.classList\.toggle\("drawing-focus-active", drawingFocusActive\)/, "app frame gets focus class");
  assert.match(css, /#app\.drawing-focus-active > \.sidebar[\s\S]{0,500}display:\s*none/, "sidebar hidden while focused");
  assert.match(css, /#app\.drawing-focus-active[\s\S]{0,500}\.topstrip[\s\S]{0,500}display:\s*none/, "tab strip hidden while focused");
  assert.match(css, /#app\.drawing-focus-active[\s\S]{0,500}\.view-frame[\s\S]{0,500}display:\s*none/, "view topbar hidden while focused");
  assert.match(css, /#app\.drawing-focus-active[\s\S]{0,500}\.git-progress-dock/, "git dock hidden while focused");
  assert.match(css, /#app\.drawing-focus-active \.content[\s\S]{0,120}width:\s*100%/, "content spans full width");
  assert.match(css, /main\.main\.drawing-focus-main\s*\{[^}]*height:\s*100%/);
  assert.match(guide, /entire app frame|full window/i);
  assert.match(guide, /sidebar[\s\S]{0,80}hidden|hides the sidebar/i);
  assert.match(adr, /entire app frame|sidebar[\s\S]{0,80}hidden/i);
});
