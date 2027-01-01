import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readCssSource();
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const menu = /function renderBlockMenu\(\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";

test("block context menu items carry Tabler icons", () => {
  assert.ok(menu, "found renderBlockMenu");
  assert.match(menu, /block-menu-icon/);
  for (const icon of [
    "numbers", "eye-off", "player-play", "layout-cards", "link", "heading", "external-link",
    "crop", "rotate-clockwise", "indent-increase", "indent-decrease", "columns",
    "eye", "copy", "cut", "clipboard", "arrow-right", "copy-plus", "plus", "trash",
    "arrows-exchange", "arrow-left", "minus", "layout-rows", "layout-columns",
    "column-insert-left", "column-insert-right", "arrow-back-up", "check", "circle",
  ]) {
    assert.ok(menu.includes(`"${icon}"`), `block context menu uses ${icon}`);
  }
  assert.match(menu, /el\("span", \{ class: "block-menu-icon mi", "aria-hidden": "true" \}, iconName\)/);
  assert.match(menu, /el\("span", \{ class: "block-menu-label" \}, text\)/);
});

test("block context menu renders icons like the sidebar menu", () => {
  assert.match(css, /\.block-menu-item\s*\{[^}]*display:\s*flex/);
  assert.match(css, /\.block-menu-icon\s*\{/);
  assert.match(css, /\.block-menu-item\.disabled\s+\.block-menu-icon/);
});
