import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const app = readRendererSource();
const settingsSources = [
  "../electron/renderer/features/settings-view.ts",
  "../electron/renderer/features/settings-regional-card.ts",
  "../electron/renderer/features/settings-theme-panel.ts",
  "../electron/renderer/features/settings-application-card.ts",
  "../electron/renderer/features/settings-updates.ts",
].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  return m?.[1] ?? "";
}

test("settings rows and controls can wrap/shrink on narrow viewports", () => {
  assert.match(css, /\.welcome-card\s*\{[^}]*min-width:\s*0/, "cards must not force the settings column wider");
  assert.match(rule(".settings-regional-row"), /flex-wrap:\s*wrap/, "settings rows wrap instead of overflowing");
  assert.match(rule(".settings-regional-label"), /min-width:\s*0/, "labels can shrink");
  assert.match(rule(".settings-select"), /max-width:\s*100%/, "selects never exceed their card");
  assert.match(css, /\.git-field-row\s*\{[^}]*flex-wrap:\s*wrap/, "icon/author/API-key rows wrap");
  assert.match(css, /\.settings-mcp-json\s*\{[^}]*min-width:\s*0/, "MCP config fits its card and scrolls rather than stretching it");
  assert.match(css, /\.settings-mcp-json\s*\{[^}]*max-width:\s*100%/);
  assert.match(css, /\.theme-contrast-slider\s*\{[^}]*max-width:\s*100%/, "contrast sliders shrink on narrow cards");
  assert.match(css, /\.theme-font-controls\s*\{[^}]*max-width:\s*100%/, "font pickers fit narrow cards");
  assert.match(css, /\.ai-workspace-grid\s*\{[^}]*minmax\(min\(260px,\s*100%\)/, "AI workspace grid avoids fixed 260px overflow");
});

test("narrow window reduces the settings page gutter", () => {
  assert.match(css, /@media \(max-width:\s*720px\)\s*\{[\s\S]*?\.main:has\(\.welcome\)\s*\{[^}]*padding:\s*16px 14px/, "settings pages get a compact gutter in narrow windows");
});

test("narrow container query stacks settings controls and makes inputs full width", () => {
  const block = /@container main \(max-width:\s*560px\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[0] ?? "";
  assert.ok(block, "narrow settings container query exists");
  assert.match(block, /\.settings-regional-row\s*\{[^}]*flex-direction:\s*column/, "settings rows stack vertically on narrow widths");
  assert.match(block, /\.settings-select[\s\S]*?width:\s*100%/, "selects fill the card width on narrow screens");
  assert.match(block, /\.theme-contrast-slider[\s\S]*?max-width:\s*none|\.theme-contrast-slider[\s\S]*?width:\s*auto/, "slider uses available width");
  assert.match(block, /\.settings-mcp-json\s*\{[^}]*white-space:\s*pre-wrap/, "MCP config wraps on narrow screens");
  assert.match(block, /\.git-field-row\s+\.form-input[\s\S]*?flex:\s*1 1 100%/, "field rows put inputs on their own line");
  assert.match(block, /\.main > \.page-container\s*\{[^}]*padding-left:\s*0/, "double page padding is removed in narrow main columns");
  assert.match(block, /\.settings-update-banner-text/, "update banner text adapts to narrow cards");
});

test("settings markup keeps the responsive wrappers/classes", () => {
  for (const cls of ["settings-regional-row", "settings-select", "settings-select-wrap", "theme-contrast-control", "theme-font-controls", "settings-mcp-json", "git-field-row", "settings-panel"]) {
    assert.ok(settingsSources.includes(cls), `settings markup uses ${cls}`);
  }
});
