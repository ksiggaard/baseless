import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const css = readCssSource();

test("the active tab underline spans the full tab width", () => {
  const rule = /\.tab\.active::after\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(rule, "found active tab underline rule");
  assert.match(rule, /left:\s*0;/);
  assert.match(rule, /right:\s*0;/);
  assert.doesNotMatch(rule, /left:\s*[1-9]\d*px|right:\s*[1-9]\d*px/);
});
