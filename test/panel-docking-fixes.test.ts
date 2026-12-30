import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const app = readRendererSource();
const welcomeCardModal = readFileSync(new URL("../electron/renderer/features/welcome-card-modal.ts", import.meta.url), "utf8");
const renderer = app + welcomeCardModal;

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
  const toolbar = /function renderCardModalToolbar\([\s\S]*?\n  \}/.exec(welcomeCardModal)?.[0] ?? "";
  assert.ok(toolbar, "found renderCardModalToolbar");
  assert.match(toolbar, /card-modal-open-page/);
  assert.match(toolbar, /Open as full page/);
  assert.match(toolbar, /card-modal-close/);
  assert.match(renderer, /function openCardAsPage\(/);
});

test("side-panel pages are flush with no rounded corners and a floating transparent toolbar over a top-aligned cover", () => {
  const panel = /\.card-modal-overlay\.panel \.card-modal-panel\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(panel, "found side-panel panel rule");
  assert.match(panel, /border-radius:\s*0/);
  assert.match(panel, /border-top:\s*0/);
  assert.match(panel, /border-bottom:\s*0/);
  const toolbar = /^\.card-modal-toolbar\s*\{[^}]*\}/m.exec(css)?.[0] ?? "";
  assert.ok(toolbar, "found floating modal/side-panel toolbar rule");
  assert.match(toolbar, /position:\s*absolute/);
  assert.match(toolbar, /background:\s*transparent/);
  assert.match(toolbar, /border-bottom:\s*0/);
  assert.doesNotMatch(toolbar, /var\(--panel-alt\)/);
  const main = /\.card-modal-body > main\.main\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(main, "found modal/side-panel main rule");
  assert.match(main, /padding-top:\s*0/);
  assert.match(css, /\.card-modal-body > main\.main:not\(:has\(\.view-cover\)\)\s*\{[^}]*padding-top:\s*\d+px/);
});

test("centered modal pages keep rounded corners while sharing the floating transparent toolbar and a top-aligned cover", () => {
  const panel = /^\.card-modal-panel\s*\{[^}]*\}/m.exec(css)?.[0] ?? "";
  assert.ok(panel, "found centered modal panel rule");
  assert.match(panel, /border-radius:\s*12px/);
  assert.doesNotMatch(panel, /border-radius:\s*0/);
  assert.match(panel, /border-top:\s*0/);
  assert.match(panel, /border-bottom:\s*0/);
  const toolbar = /^\.card-modal-toolbar\s*\{[^}]*\}/m.exec(css)?.[0] ?? "";
  assert.ok(toolbar, "found modal toolbar rule");
  assert.match(toolbar, /position:\s*absolute/);
  assert.match(toolbar, /background:\s*transparent/);
  assert.match(toolbar, /border-bottom:\s*0/);
  assert.doesNotMatch(toolbar, /var\(--panel-alt\)/);
  const main = /\.card-modal-body > main\.main\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(main, "found modal main rule");
  assert.match(main, /padding-top:\s*0/);
  assert.match(css, /\.card-modal-body > main\.main:not\(:has\(\.view-cover\)\)\s*\{[^}]*padding-top:\s*\d+px/);
});
