import assert from "node:assert/strict";
import { test } from "node:test";
import { readCssSource } from "./css-source.ts";

test("New page menu items align left with labels stretched and shortcuts right-aligned", () => {
  const css = readCssSource();
  const item = /\.new-page-menu \.sidebar-menu-item\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(item, /align-items:\s*stretch/);
  assert.match(item, /text-align:\s*left/);
  const label = /\.new-page-menu \.new-page-item-label\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(label, /display:\s*flex/);
  assert.match(label, /justify-content:\s*space-between/);
});
