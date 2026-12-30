import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const superMenuView = readFileSync(new URL("../electron/renderer/features/super-menu-view.ts", import.meta.url), "utf8");
const renderer = app + superMenuView;
const guide = readFileSync(new URL("../docs/guide/docs/01-getting-started.md", import.meta.url), "utf8");

test("theme picker live-previews arrow/hover selection, commits on Enter, and restores on Escape", () => {
  assert.match(renderer, /function previewSuperTheme\(/);
  assert.match(renderer, /function previewSelectedSuperTheme\(/);
  assert.match(renderer, /function restoreSuperThemePreview\(/);
  assert.match(renderer, /previewBaseTheme/);
  assert.match(renderer, /previewThemeId/);

  const previewFn = /function previewSuperTheme\(themeId(?:: any)?\)[\s\S]*?\n  \}/.exec(superMenuView)?.[0] ?? "";
  assert.ok(previewFn, "found previewSuperTheme");
  assert.match(previewFn, /previewBaseTheme/);
  assert.match(previewFn, /normalizeThemeSettings\(\{[\s\S]*general:\s*themeId/);
  assert.match(previewFn, /applyTheme\(/);
  assert.doesNotMatch(previewFn, /localStorage\.setItem/, "preview must not persist to storage");
  assert.doesNotMatch(previewFn, /render\(\)/, "previews update CSS variables live instead of rebuilding the app DOM");
  assert.match(previewFn, /classList\.add\("theme-previewing"\)/, "preview adds the theme transition class");

  const restoreFn = /function restoreSuperThemePreview\(\)[\s\S]*?\n  \}/.exec(superMenuView)?.[0] ?? "";
  assert.ok(restoreFn, "found restoreSuperThemePreview");
  assert.match(restoreFn, /previewBaseTheme/);
  assert.match(restoreFn, /state\.theme = normalizeThemeSettings\([\s\S]*previewBaseTheme/);
  assert.match(restoreFn, /applyTheme\(/);
  assert.doesNotMatch(restoreFn, /render\(\)/, "cancel restores CSS variables without rebuilding the app DOM");
  assert.doesNotMatch(restoreFn, /localStorage\.setItem/, "cancel must not persist the previewed theme");

  assert.match(renderer, /const keepPreview = [^;]*startsWith\("theme:"\)/);
  assert.match(renderer, /closeSuperMenu\(\{ keepPreview \}\)/);
  const closeFn = /function closeSuperMenu\(opts(?:: any)? = \{\}\)[\s\S]*?\n  \}/.exec(superMenuView)?.[0] ?? "";
  assert.match(closeFn, /keepPreview/);
  assert.match(closeFn, /restoreSuperThemePreview\(\)/);

  const superStart = superMenuView.indexOf("function openSuperMenu(");
  const keydownStart = superMenuView.indexOf('input.addEventListener("keydown"', superStart);
  const keydownBlock = superMenuView.slice(keydownStart, superMenuView.indexOf("document.body.append(overlay);", keydownStart));
  assert.match(keydownBlock, /ArrowDown" \|\| e\.key === "ArrowUp"[\s\S]{0,500}previewSelectedSuperTheme\(\)/);
  assert.match(keydownBlock, /Escape[\s\S]{0,300}restoreSuperThemePreview\(\)/);
  assert.match(keydownBlock, /Enter[\s\S]{0,160}runSuperItem\(item\)/);
  assert.match(renderer, /onmouseenter:[\s\S]{0,220}previewSelectedSuperTheme\(\)/, "hover also previews theme items");
  assert.match(renderer, /themeMenuItems\(themeSchemeList\([^)]*\),\s*superMenu\.previewBaseTheme\?\.general \|\| state\.theme\.general\)/);

  assert.match(guide, /Super tool menu/);
  assert.match(guide, /theme/i);
  assert.match(guide, /arrow keys[\s\S]{0,120}(preview|previews)/i);
  assert.match(guide, /Enter[\s\S]{0,100}(commit|apply|keep)/i);
  assert.match(guide, /Esc[^.\n]*(restore|original|cancel|previous)/i);
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  assert.match(css, /html\.theme-previewing[^{]*\{[^}]*transition:[^;]*background-color/s, "theme preview transitions colors smoothly");
});

test("theme picker groups schemes into just Dark and Light sections", async () => {
  const { themeMenuItems } = await import("../electron/renderer/super-menu.js");
  const items = themeMenuItems([
    { id: "dark-a", name: "Dark A", dark: true },
    { id: "light-a", name: "Light A", dark: false },
    { id: "dark-b", name: "Dark B", dark: true },
    { id: "light-b", name: "Light B", dark: false },
  ], "dark-a");
  assert.deepEqual(items.map((it: any) => it.group), ["Dark", "Dark", "Light", "Light"]);
  assert.deepEqual(items.map((it: any) => it.id), ["theme:dark-a", "theme:dark-b", "theme:light-a", "theme:light-b"]);
});
