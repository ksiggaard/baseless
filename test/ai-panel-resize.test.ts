import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  AI_PANEL_DEFAULT_WIDTH, AI_PANEL_MIN_WIDTH, AI_PANEL_MAX_WIDTH, clampAiPanelWidth,
} from "../electron/renderer/ai-sheet.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
const renderer = app + aiPanel;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/09-ai.md", import.meta.url), "utf8");
const dbGuide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("AI sidebar width clamps between a usable minimum and a viewport-aware maximum", () => {
  assert.equal(AI_PANEL_DEFAULT_WIDTH, 360);
  assert.equal(AI_PANEL_MIN_WIDTH, 260);
  assert.equal(AI_PANEL_MAX_WIDTH, 760);
  assert.equal(clampAiPanelWidth(360, 1400), 360);
  assert.equal(clampAiPanelWidth(100, 1400), 260, "minimum width");
  assert.equal(clampAiPanelWidth(1200, 1400), 760, "absolute max width");
  assert.equal(clampAiPanelWidth(1200, 900), 540, "60% of viewport");
  assert.equal(clampAiPanelWidth(1200, 320), 220, "never wider than tiny viewport allows");
  assert.equal(clampAiPanelWidth(NaN, 1400), 360);
});

test("right AI sidebar has a drag handle on its left edge that resizes and persists width", () => {
  assert.match(aiPanel, /import \{[^}]*clampAiPanelWidth[^}]*\} from "\.\.\/ai-sheet\.js"/);
  assert.match(renderer, /function startAiPanelResize\(/);
  assert.match(renderer, /class: "ai-panel-resizer"/);
  assert.match(renderer, /aria-orientation": "vertical"/);
  assert.match(renderer, /baseless\.aiPanelWidth/);
  assert.match(renderer, /state\.ai\.panelWidth/);
  assert.match(renderer, /startAiPanelResize\(panel, resizeHandle/);
  assert.match(renderer, /--ai-panel-width/);
  const resize = /function startAiPanelResize\([^)]*\)[\s\S]*?\n  \}/.exec(aiPanel)?.[0] ?? "";
  assert.ok(resize, "found startAiPanelResize");
  assert.match(resize, /clampAiPanelWidth\(/);
  const persist = /function persistAiPanelWidth\([^)]*\)[\s\S]*?\n  \}/.exec(aiPanel)?.[0] ?? "";
  assert.ok(persist, "found persistAiPanelWidth");
  assert.match(persist, /localStorage\.setItem\("baseless\.aiPanelWidth"/);
  assert.match(css, /\.ai-panel-resizer\s*\{/);
  assert.match(css, /\.ai-panel-resizer\s*\{[^}]*left:\s*0/);
  assert.match(css, /\.ai-panel-resizer\s*\{[^}]*cursor:\s*col-resize/);
  assert.match(css, /#app\[data-ai-placement="bottom"\] \.ai-panel-resizer\s*\{[^}]*display:\s*none/);
  assert.match(guide, /drag[^.\n]*resize|resize[^.\n]*drag/i);
  assert.match(guide, /drag the (?:panel edge|left edge|handle)/i);
});

test("page side panel docks beside the AI sidebar instead of being overlapped or pushed off its side", () => {
  assert.match(css, /body:has\(\.card-modal-overlay\.panel\) #app\[data-ai-placement="right"\] \.ai-panel\.open\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /body:has\(\.card-modal-overlay\.panel\) #app\[data-ai-placement="right"\] \.ai-panel\.open\s*\{[^}]*right:\s*0/);
  assert.match(css, /body:has\(\.card-modal-overlay\.panel\) #app\[data-ai-placement="right"\] \.ai-panel\.open\s*\{[^}]*z-index:\s*1[1-9]\d/);
  assert.match(css, /body:has\(\.card-modal-overlay\.panel\)[^{]*\.card-modal-overlay\.panel \.card-modal-panel\s*\{[^}]*right:\s*var\(--ai-panel-width/);
  assert.match(css, /\.card-modal-overlay\.panel \.card-modal-panel\s*\{[^}]*transition:\s*right/);
  assert.match(renderer, /document\.documentElement\.style\.setProperty\("--ai-panel-width"/);
  assert.match(renderer, /state\.ai\.panelWidth/);
  assert.match(dbGuide, /AI sidebar/i);
  assert.match(dbGuide, /side-by-side|beside|stuck/i);
});
