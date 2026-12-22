import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

test("updates are checked at startup and repeated every two hours", () => {
  assert.match(main, /UPDATE_CHECK_INTERVAL_MS\s*=\s*2\s*\*\s*60\s*\*\s*60\s*\*\s*1000/);
  assert.match(main, /function scheduleUpdateCheck\(/);
  assert.match(main, /setTimeout\([\s\S]{0,200}runUpdateCheck\(\)[\s\S]{0,200}scheduleUpdateCheck\(\)/);
  assert.match(main, /runUpdateCheck\(\)\.catch\(\(\) => \{\}\);\s*\n\s*scheduleUpdateCheck\(\);/);
  assert.match(guide, /every\s+(?:two|2)\s+hours/i);
});
