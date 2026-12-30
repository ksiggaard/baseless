import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const css = readCssSource();

function zIndex(selector: string) {
  const start = css.indexOf(selector + " {");
  assert.ok(start >= 0, `missing CSS rule: ${selector}`);
  const block = css.slice(start, css.indexOf("}", start));
  const m = /z-index:\s*(\d+)/.exec(block);
  return m ? Number(m[1]) : 0;
}

test("option color palette sits above the edit-options dialog overlay", () => {
  assert.ok(zIndex(".opt-color-pop") > zIndex(".confirm-overlay"), "color palette must be clickable above the overlay");
});
