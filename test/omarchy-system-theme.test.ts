import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parseOmarchyColors, omarchyThemeSchemes } from "../electron/omarchy-theme.js";
import {
  DEFAULT_THEME_SETTINGS, GENERAL_SCHEMES, CODE_SCHEMES, SYSTEM_THEME_ID, setSystemThemeSchemes, normalizeThemeSettings,
  themeCssVars, generalScheme, codeScheme, themeForSlot, themeHighlightPalette,
} from "../electron/renderer/themes.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const settingsThemePanel = readFileSync(new URL("../electron/renderer/features/settings-theme-panel.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const renderer = app + appShell;
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const catppuccin = `
mode = "dark"

accent = "#89b4fa"
selection = "#45475a"
muted = "#585b70"
background = "#1e1e2e"
foreground = "#cdd6f4"
red = "#f38ba8"
yellow = "#f9e2af"
orange = "#f6b6ab"
green = "#a6e3a1"
cyan = "#94e2d5"
blue = "#89b4fa"
magenta = "#f5c2e7"
`;

test("parseOmarchyColors reads simple colors.toml values and ignores comments", () => {
  const colors = parseOmarchyColors(`# comment\nmode = "dark"\naccent='#89b4fa'\nbackground = "#1e1e2e" # trailing\n`);
  assert.equal(colors.mode, "dark");
  assert.equal(colors.accent, "#89b4fa");
  assert.equal(colors.background, "#1e1e2e");
});

test("omarchyThemeSchemes maps an Omarchy palette into complete general and code schemes", () => {
  const schemes = omarchyThemeSchemes(parseOmarchyColors(catppuccin));
  assert.ok(schemes, "schemes produced");
  assert.equal(schemes.general.id, "system");
  assert.equal(schemes.general.name, "System (Omarchy)");
  assert.equal(schemes.general.dark, true);
  assert.equal(schemes.general.bg, "#1e1e2e");
  assert.equal(schemes.general.text, "#cdd6f4");
  assert.equal(schemes.general.accent, "#89b4fa");
  assert.equal(schemes.general.muted, "#585b70");
  assert.equal(schemes.code.id, "system");
  assert.equal(schemes.code.name, "System (Omarchy)");
  assert.equal(schemes.code.keyword, "#f5c2e7");
  assert.equal(schemes.code.string, "#a6e3a1");
  assert.equal(schemes.code.tag, "#f38ba8");
  assert.equal(schemes.code.deletion, "#f38ba8");
  const generalKeys = ["bg", "panel", "line", "text", "muted", "accent", "chip", "hover", "selected", "topbar", "panelAlt", "lineStrong", "input", "lineSoft", "bgDeep"];
  const codeKeys = ["bg", "gutter", "text", "keyword", "string", "number", "comment", "func", "type", "tag", "attr", "params", "operator", "meta", "property", "deletion"];
  for (const k of generalKeys) assert.match(String(schemes.general[k]), /^#[0-9a-f]{6}$/i, `general.${k}`);
  for (const k of codeKeys) assert.match(String(schemes.code[k]), /^#[0-9a-f]{6}$/i, `code.${k}`);
  const light = omarchyThemeSchemes(parseOmarchyColors(`mode = "light"\nbackground = "#eff1f5"\nforeground = "#4c4f69"\naccent = "#8839ef"\n`));
  assert.ok(light);
  assert.equal(light.general.dark, false);
  assert.equal(light.general.bg, "#eff1f5");
  const minimal = omarchyThemeSchemes(parseOmarchyColors(`background = "#101010"\nforeground = "#eeeeee"\n`));
  assert.ok(minimal, "minimal palette still resolves fallbacks");
  assert.equal(omarchyThemeSchemes(parseOmarchyColors("")), null);
});

test("the system theme id follows the registered Omarchy palette and falls back to Baseless", () => {
  const schemes = omarchyThemeSchemes(parseOmarchyColors(catppuccin));
  assert.ok(schemes);
  assert.equal(SYSTEM_THEME_ID, "system");
  setSystemThemeSchemes(schemes);
  try {
    assert.equal(normalizeThemeSettings({ general: "system" }).general, "system");
    assert.equal(generalScheme("system").name, "System (Omarchy)");
    assert.equal(generalScheme("system").dark, true);
    assert.equal(codeScheme("system").id, "system");
    const vars = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "system" });
    assert.equal(vars["--bg"], "#1e1e2e");
    assert.equal(vars["--accent"], "#89b4fa");
    assert.equal(vars["--code-keyword"], "#f5c2e7");
    assert.equal(themeForSlot({ ...DEFAULT_THEME_SETTINGS, general: "system" }, "drawing").general, "system");
    assert.equal(themeForSlot({ ...DEFAULT_THEME_SETTINGS, general: "system" }, "graph").general, "system");
    const palDark = themeHighlightPalette("system").map((c: any) => c.hex);
    const lightSchemes = omarchyThemeSchemes(parseOmarchyColors(`mode = "light"\nbackground = "#eff1f5"\nforeground = "#4c4f69"\naccent = "#8839ef"\n`));
    setSystemThemeSchemes(lightSchemes);
    assert.equal(themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "system" })["--bg"], "#eff1f5");
    const palLight = themeHighlightPalette("system").map((c: any) => c.hex);
    assert.notDeepEqual(palDark, palLight, "system highlight palette refreshes with the Omarchy scheme");
  } finally {
    setSystemThemeSchemes(null);
  }
  assert.equal(themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "system" })["--bg"], "#12141a", "falls back to Baseless when unavailable");
});

const retro82 = `
mode = "dark"
accent = "#faa968"
selection_background = "#faa968"
muted = "#57898a"
background = "#00172e"
foreground = "#f6dcac"
red = "#f85525"
yellow = "#e97b3c"
orange = "#e97b3c"
green = "#028391"
cyan = "#8cbfb8"
blue = "#faa968"
magenta = "#3f8f8a"
`;

test("Retro 82 is a built-in theme with the mapped Omarchy retro-82 palette", () => {
  const mapped = omarchyThemeSchemes(parseOmarchyColors(retro82));
  assert.ok(mapped);
  const general = GENERAL_SCHEMES.find((s: any) => s.id === "retro-82");
  const code = CODE_SCHEMES.find((s: any) => s.id === "retro-82");
  assert.ok(general, "general Retro 82 scheme exists");
  assert.ok(code, "code Retro 82 scheme exists");
  assert.equal(general.name, "Retro 82");
  assert.equal(code.name, "Retro 82");
  assert.equal(general.dark, true);
  const generalKeys = ["bg", "panel", "line", "text", "muted", "accent", "chip", "hover", "selected", "topbar", "panelAlt", "lineStrong", "input", "lineSoft", "bgDeep"];
  const codeKeys = ["bg", "gutter", "text", "keyword", "string", "number", "comment", "func", "type", "tag", "attr", "params", "operator", "meta", "property", "deletion"];
  for (const k of generalKeys) assert.equal((general as any)[k], (mapped.general as any)[k], `Retro 82 general.${k}`);
  for (const k of codeKeys) assert.equal((code as any)[k], (mapped.code as any)[k], `Retro 82 code.${k}`);
  const normalized = normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, general: "retro-82", code: "same" });
  assert.equal(normalized.general, "retro-82");
  const vars = themeCssVars(normalized);
  assert.equal(vars["--bg"], "#00172e");
  assert.equal(vars["--accent"], "#faa968");
  assert.equal(vars["--code-keyword"], "#3f8f8a");
  assert.match(guide, /Retro 82/);
});

test("Omarchy support is detected and watched in main, exposed to the renderer, and hidden when unavailable", () => {
  assert.match(main, /parseOmarchyColors/);
  assert.match(main, /omarchyThemeSchemes/);
  assert.match(main, /colors\.toml/);
  assert.match(main, /\.local["',\s/]+state["',\s/]+omarchy/);
  assert.match(main, /ipcMain\.handle\("omarchy:theme"/);
  assert.match(main, /omarchy:theme-changed/);
  assert.match(main, /watch\(/);
  assert.ok(preload.includes("omarchyTheme"), "preload exposes omarchyTheme");
  assert.ok(preload.includes("onOmarchyThemeChanged"), "preload exposes onOmarchyThemeChanged");
  assert.match(renderer, /api\.omarchyTheme\?\./);
  assert.match(renderer, /api\.onOmarchyThemeChanged\?\./);
  assert.match(app, /setSystemThemeSchemes\(/);
  assert.match(settingsThemePanel, /"System \(Omarchy\)"/);
  assert.match(settingsThemePanel, /system:\s*state\.omarchy\.available/);
  assert.match(settingsThemePanel, /state\.omarchy\.available/);
  assert.match(guide, /System \(Omarchy\)/);
  assert.match(guide, /Omarchy/);
  assert.match(adrIndex, /0052/);
});
