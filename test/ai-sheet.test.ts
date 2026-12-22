import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  AI_SHEET_BREAKPOINT, AI_SHEET_MAX_FRACTION, AI_SHEET_DEFAULT_FRACTION,
  isNarrowAiViewport, clampAiSheetHeight, aiSheetHeightToFraction,
} from "../electron/renderer/ai-sheet.js";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");

test("ai sheet geometry clamps between a usable minimum and 75% of the viewport", () => {
  assert.equal(AI_SHEET_BREAKPOINT, 900);
  assert.equal(AI_SHEET_MAX_FRACTION, 0.75);
  assert.equal(AI_SHEET_DEFAULT_FRACTION, 0.6);
  assert.equal(isNarrowAiViewport(900), true);
  assert.equal(isNarrowAiViewport(901), false);
  assert.equal(clampAiSheetHeight(1000, 800), 600, "caps at 75% viewport height");
  assert.equal(clampAiSheetHeight(10, 800), 240, "keeps a usable minimum");
  assert.equal(clampAiSheetHeight(420, 800), 420);
  assert.equal(aiSheetHeightToFraction(600, 800), 0.75);
  assert.equal(aiSheetHeightToFraction(1000, 800), 0.75);
  assert.equal(aiSheetHeightToFraction(10, 800), 0.3);
});

test("narrow viewports render the assistant as a draggable bottom sheet with a floating trigger", () => {
  assert.match(app, /import \{[^}]*clampAiSheetHeight[^}]*\} from "\.\/ai-sheet\.js"/);
  assert.match(app, /class: "ai-sheet-handle"/);
  assert.match(app, /function startAiSheetDrag\(/);
  assert.match(app, /addEventListener\("pointerdown"/);
  assert.match(app, /state\.ai\.sheetHeight/);
  const media = /@media \(max-width: 900px\) \{[\s\S]*?\.ai-panel \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
  assert.ok(media, "found narrow AI sheet media rules");
  assert.match(media, /position:\s*fixed/);
  assert.match(media, /left:\s*0;\s*right:\s*0;\s*bottom:\s*0/);
  assert.match(media, /height:\s*var\(--ai-sheet-height,\s*60vh\)/);
  assert.match(media, /max-height:\s*75vh/);
  assert.match(media, /transform:\s*translateY\(100%\)/);
  assert.match(media, /transition:[^;]*transform/);
  assert.match(media, /\.ai-panel\.open\s*\{[^}]*transform:\s*translateY\(0\)/);
  assert.match(css, /\.ai-sheet-handle\s*\{[^}]*display:\s*none/);
  assert.match(media, /\.ai-sheet-handle\s*\{[^}]*display:\s*flex/);
  assert.match(media, /\.ai-sheet-handle\s*\{[^}]*touch-action:\s*none/);
  assert.match(media, /\.ai-toggle-btn\s*\{[^}]*position:\s*fixed/);
  assert.match(media, /\.ai-toggle-btn\s*\{[^}]*bottom:/);
  assert.match(media, /\.ai-toggle-btn\s*\{[^}]*right:/);
});

test("guide mentions the bottom-sheet assistant on narrow windows", () => {
  assert.match(guide, /bottom sheet/i);
  assert.match(guide, /drag/i);
  assert.match(guide, /75%/);
});
