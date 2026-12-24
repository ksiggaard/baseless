import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");

test("page side panel stays at the right edge when the AI sidebar is closed", () => {
  const base = /\.card-modal-overlay\.panel \.card-modal-panel\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(base, "found base panel rule");
  assert.match(base, /right:\s*0/, "base panel is anchored to the right edge");
  // The right-offset-for-AI rule must only apply while the right AI panel is open.
  assert.match(css, /body:has\(\.card-modal-overlay\.panel\):has\(#app\[data-ai-placement="right"\] \.ai-panel\.open\) \.card-modal-overlay\.panel \.card-modal-panel\s*\{[^}]*right:\s*var\(--ai-panel-width/);
  assert.doesNotMatch(css, /body:has\(\.card-modal-overlay\.panel\) \.card-modal-overlay\.panel \.card-modal-panel\s*\{/, "no unconditional AI-width offset");
});

test("page side panel and AI sidebar start below the custom top bar", () => {
  assert.match(css, /body:has\(#app\.has-custom-topbar\)[^{]*\.card-modal-overlay\.panel \.card-modal-panel\s*\{[^}]*top:\s*36px/);
  assert.match(css, /body:has\(\.card-modal-overlay\.panel\) #app\.has-custom-topbar\[data-ai-placement="right"\] \.ai-panel\.open\s*\{[^}]*top:\s*36px/);
});

test("a side-panel page keeps its open-as-full-page and close controls available", () => {
  const toolbar = /function renderCardModalToolbar\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(toolbar, "found renderCardModalToolbar");
  assert.match(toolbar, /card-modal-open-page/);
  assert.match(toolbar, /Open as full page/);
  assert.match(toolbar, /card-modal-close/);
  assert.match(app, /function openCardAsPage\(/);
});
