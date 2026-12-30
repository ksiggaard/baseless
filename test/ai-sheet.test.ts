import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  AI_SHEET_BREAKPOINT, AI_SHEET_MAX_FRACTION, AI_SHEET_DEFAULT_FRACTION,
  isNarrowAiViewport, resolveAiPanelPlacement, clampAiSheetHeight, aiSheetHeightToFraction,
} from "../electron/renderer/ai-sheet.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const renderer = app + aiPanel + appShell;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");

test("ai sheet geometry clamps between a usable minimum and 75% of the viewport", () => {
  assert.equal(AI_SHEET_BREAKPOINT, 900);
  assert.equal(AI_SHEET_MAX_FRACTION, 0.75);
  assert.equal(AI_SHEET_DEFAULT_FRACTION, 0.6);
  assert.equal(isNarrowAiViewport(900), true);
  assert.equal(isNarrowAiViewport(901), false);
  assert.equal(resolveAiPanelPlacement("auto", 1200), "right");
  assert.equal(resolveAiPanelPlacement("auto", 700), "bottom");
  assert.equal(resolveAiPanelPlacement("right", 700), "right", "forced right ignores narrow width");
  assert.equal(resolveAiPanelPlacement("bottom", 1600), "bottom", "forced bottom works on wide windows");
  assert.equal(clampAiSheetHeight(1000, 800), 600, "caps at 75% viewport height");
  assert.equal(clampAiSheetHeight(10, 800), 240, "keeps a usable minimum");
  assert.equal(clampAiSheetHeight(420, 800), 420);
  assert.equal(aiSheetHeightToFraction(600, 800), 0.75);
  assert.equal(aiSheetHeightToFraction(1000, 800), 0.75);
  assert.equal(aiSheetHeightToFraction(10, 800), 0.3);
});

test("bottom placement renders the assistant as a draggable bottom sheet with a floating trigger", () => {
  assert.match(aiPanel, /import \{[^}]*clampAiSheetHeight[^}]*\} from "\.\.\/ai-sheet\.js"/);
  assert.match(aiPanel, /import \{[^}]*resolveAiPanelPlacement[^}]*\} from "\.\.\/ai-sheet\.js"/);
  assert.match(renderer, /class: "ai-sheet-handle"/);
  assert.match(renderer, /function startAiSheetDrag\(/);
  assert.match(renderer, /function aiPanelPlacement\(/);
  assert.match(renderer, /app\.dataset\.aiPlacement = aiPanelPlacement\(\)/);
  assert.match(renderer, /addEventListener\("pointerdown"/);
  assert.match(renderer, /state\.ai\.sheetHeight/);
  const bottomPanel = /#app\[data-ai-placement="bottom"\] \.ai-panel \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";
  assert.ok(bottomPanel, "found bottom placement rules");
  assert.match(bottomPanel, /position:\s*fixed/);
  assert.match(bottomPanel, /left:\s*0;\s*right:\s*0;\s*bottom:\s*0/);
  assert.match(bottomPanel, /height:\s*var\(--ai-sheet-height,\s*60vh\)/);
  assert.match(bottomPanel, /max-height:\s*75vh/);
  assert.match(bottomPanel, /transform:\s*translateY\(100%\)/);
  assert.match(bottomPanel, /transition:[^;]*transform/);
  assert.match(css, /#app\[data-ai-placement="bottom"\] \.ai-panel\.open\s*\{[^}]*transform:\s*translateY\(0\)/);
  assert.match(css, /\.ai-sheet-handle\s*\{[^}]*display:\s*none/);
  const handle = /#app\[data-ai-placement="bottom"\] \.ai-sheet-handle\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(handle, /display:\s*flex/);
  assert.match(handle, /touch-action:\s*none/);
  const trigger = /#app\[data-ai-placement="bottom"\] \.ai-toggle-btn\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(trigger, /position:\s*fixed/);
  assert.match(trigger, /bottom:/);
  assert.match(trigger, /right:/);
  assert.match(
    css,
    /#app\[data-ai-placement="bottom"\]:has\(\.ai-panel[^)]*\)[^{]*\.ai-toggle-btn\s*\{[^}]*display:\s*none[^}]*\}/,
    "the floating trigger hides while the bottom sheet is visible so it cannot cover the send button",
  );
});

test("assistant panel position is a persisted setting with adaptive, right and bottom choices", () => {
  assert.match(renderer, /"Assistant panel"/);
  assert.match(renderer, /value: "auto"\s*\},\s*"Adapt to window width"/);
  assert.match(renderer, /value: "right"\s*\},\s*"Always on the right"/);
  assert.match(renderer, /value: "bottom"\s*\},\s*"Always bottom sheet"/);
  assert.match(renderer, /panelPosition:\s*panelSel\.value/);
  assert.match(renderer, /prefs\.panelPosition/);
});

test("guide mentions the bottom-sheet assistant on narrow windows", () => {
  assert.match(guide, /bottom sheet/i);
  assert.match(guide, /drag/i);
  assert.match(guide, /75%/);
});
