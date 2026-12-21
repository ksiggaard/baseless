import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_THEME_SETTINGS,
  GENERAL_SCHEMES,
  CODE_SCHEMES,
  THEME_HIGHLIGHT_COLORS,
  HIGHLIGHT_PALETTES,
  FONT_OPTIONS,
  normalizeThemeSettings,
  themeCssVars,
  normalizeSavedThemes,
  saveThemePreset,
  removeThemePreset,
  pickWelcomeThemes,
} from "../electron/renderer/themes.js";

test("theme defaults are stable and include editor favourites", () => {
  const n = normalizeThemeSettings(null);
  assert.deepEqual(n, DEFAULT_THEME_SETTINGS);
  assert.ok(GENERAL_SCHEMES.length >= 10);
  assert.ok(CODE_SCHEMES.length >= 10);
  for (const name of ["One Dark", "Dracula", "Nord", "Tokyo Night", "Catppuccin Mocha", "Gruvbox Dark", "Solarized Dark", "Monokai", "GitHub Dark", "Night Owl"]) {
    assert.ok(GENERAL_SCHEMES.some((s: any) => s.name === name), `general scheme ${name}`);
    assert.ok(CODE_SCHEMES.some((s: any) => s.name === name), `code scheme ${name}`);
  }
  assert.equal(GENERAL_SCHEMES[0]?.id, "baseless");
  assert.equal(CODE_SCHEMES[0]?.id, "baseless");
});

test("normalizeThemeSettings validates ids, colors and clamps font sizes", () => {
  const n = normalizeThemeSettings({
    general: "dracula",
    code: "nord",
    highlightColor: "green",
    monoFont: "jetbrains",
    monoSize: 99,
    serifFont: "lora",
    serifSize: 4.6,
    sansFont: "inter",
    sansSize: "17",
    contrast: 999,
    highlightPalette: "colorblind",
  });
  assert.equal(n.general, "dracula");
  assert.equal(n.code, "nord");
  assert.equal(n.highlightColor, "green");
  assert.equal(n.monoFont, "jetbrains");
  assert.equal(n.monoSize, 32);
  assert.equal(n.serifFont, "lora");
  assert.equal(n.serifSize, 8);
  assert.equal(n.sansFont, "inter");
  assert.equal(n.sansSize, 17);
  assert.equal(n.contrast, 140);
  assert.equal(n.highlightPalette, "colorblind");
  assert.equal(normalizeThemeSettings({ highlightPalette: "nope" }).highlightPalette, "default");
  const bad = normalizeThemeSettings({ general: "nope", code: "nope", highlightColor: "nope", monoFont: "nope", serifFont: "nope", sansFont: "nope", sansSize: "abc", contrast: "abc" });
  assert.deepEqual(bad, DEFAULT_THEME_SETTINGS);
  assert.equal(normalizeThemeSettings({ contrast: 5 }).contrast, 70);
  assert.equal(normalizeThemeSettings({ contrast: "112" }).contrast, 112);
  assert.equal(normalizeThemeSettings({ contrast: 101.4 }).contrast, 101);
  assert.equal(DEFAULT_THEME_SETTINGS.contrast, 100);
});

test("contrast adjusts foreground and code colors relative to the scheme background only", () => {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return ((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255);
  };
  const base = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "one-dark", code: "dracula" });
  assert.equal(base["--bg"], "#282c34");
  assert.equal(base["--text"], "#abb2bf");
  assert.equal(base["--code-keyword"], "#ff79c6");
  assert.equal(base["--font-size-sans"], "14px");
  const hi = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "one-dark", code: "dracula", contrast: 140 });
  const lo = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "one-dark", code: "dracula", contrast: 70 });
  assert.equal(hi["--bg"], base["--bg"], "background stays fixed");
  assert.equal(hi["--code-panel"], base["--code-panel"], "code panel stays fixed");
  assert.ok(lum(hi["--text"] as string) > lum(base["--text"] as string), "dark theme text gets brighter");
  assert.ok(lum(lo["--text"] as string) < lum(base["--text"] as string), "low contrast dark text gets dimmer");
  assert.ok(lum(hi["--code-keyword"] as string) > lum(base["--code-keyword"] as string), "dark code keyword gets brighter");
  assert.ok(lum(lo["--muted"] as string) < lum(base["--muted"] as string), "muted dims at low contrast");
  assert.notEqual(hi["--line"], base["--line"]);
  const lightBase = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "github-light", contrast: 140 });
  const lightDef = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "github-light" });
  assert.ok(lum(lightBase["--text"] as string) < lum(lightDef["--text"] as string), "light theme text gets darker for more contrast");
});

test("scheme palettes and font options are complete", () => {
  const generalKeys = ["bg", "panel", "line", "text", "muted", "accent", "chip", "hover", "selected", "topbar", "panelAlt", "lineStrong", "input", "lineSoft", "bgDeep"];
  const codeKeys = ["bg", "gutter", "text", "keyword", "string", "number", "comment", "func", "type", "tag", "attr", "params", "operator", "meta", "property", "deletion"];
  assert.equal(new Set(GENERAL_SCHEMES.map((s: any) => s.id)).size, GENERAL_SCHEMES.length);
  assert.equal(new Set(CODE_SCHEMES.map((s: any) => s.id)).size, CODE_SCHEMES.length);
  for (const s of GENERAL_SCHEMES) for (const k of generalKeys) assert.match(String(s[k]), /^#[0-9a-f]{6}$/i, `${s.id}.${k}`);
  for (const s of CODE_SCHEMES) for (const k of codeKeys) assert.match(String(s[k]), /^#[0-9a-f]{6}$/i, `${s.id}.${k}`);
  for (const kind of ["mono", "serif", "sans"] as const) {
    const opts = FONT_OPTIONS[kind];
    assert.ok(opts.length >= 8, `${kind} fonts`);
    assert.equal(new Set(opts.map((f: any) => f.id)).size, opts.length);
    for (const f of opts) assert.ok(f.label && f.stack);
  }
  assert.ok(THEME_HIGHLIGHT_COLORS.some((c: any) => c.id === "yellow" && /^#[0-9a-f]{6}$/i.test(c.hex)));
  assert.equal(HIGHLIGHT_PALETTES.default.length, 10);
  assert.equal(HIGHLIGHT_PALETTES.colorblind.length, 10);
  assert.deepEqual(HIGHLIGHT_PALETTES.colorblind.map((c: any) => c.id), HIGHLIGHT_PALETTES.default.map((c: any) => c.id));
  assert.equal(new Set(HIGHLIGHT_PALETTES.colorblind.map((c: any) => c.hex.toLowerCase())).size, 10);
});

test("welcome theme picker returns default + 3 random themes with at least one light", () => {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  for (let i = 0; i < 12; i++) {
    const picks = pickWelcomeThemes(rnd);
    assert.equal(picks.length, 4);
    assert.equal(picks[0].id, "baseless");
    assert.equal(new Set(picks.map((p: any) => p.id)).size, 4);
    assert.ok(picks.some((p: any) => p.dark === false), "at least one light theme");
  }
  // Degenerate RNG still produces a valid 4-theme set including a light theme.
  const extreme = pickWelcomeThemes(() => 0);
  assert.equal(extreme.length, 4);
  assert.ok(extreme.some((p: any) => p.dark === false));
});

test("themeCssVars applies general + code palettes, fonts, sizes and default highlight", () => {
  const vars = themeCssVars({
    ...DEFAULT_THEME_SETTINGS,
    general: "one-dark",
    code: "dracula",
    highlightColor: "green",
    monoFont: "jetbrains",
    monoSize: 15,
    serifFont: "lora",
    serifSize: 18,
    sansFont: "inter",
    sansSize: 13,
  });
  assert.equal(vars["--bg"], "#282c34");
  assert.equal(vars["--accent"], "#61afef");
  assert.equal(vars["--code-text"], "#f8f8f2");
  assert.equal(vars["--code-keyword"], "#ff79c6");
  assert.equal(vars["--hl-default-bg"], "#8fe39a");
  assert.equal(vars["--font-size-mono"], "15px");
  assert.equal(vars["--font-size-serif"], "18px");
  assert.equal(vars["--font-size-sans"], "13px");
  assert.match(String(vars["--font-mono"]), /JetBrains Mono/);
  assert.match(String(vars["--font-serif"]), /Lora/);
  assert.match(String(vars["--font-sans"]), /Inter/);
  assert.equal(vars["--hl-yellow"], "#ffe57a");
  const cb = themeCssVars({ ...DEFAULT_THEME_SETTINGS, highlightPalette: "colorblind", highlightColor: "green" });
  assert.equal(cb["--hl-yellow"], "#f0e442");
  assert.equal(cb["--hl-default-bg"], "#009e73");
  assert.equal(cb["--hl-green"], "#009e73");
});

test("saved theme presets normalize, save (overwrite by name), load settings and remove", () => {
  assert.deepEqual(normalizeSavedThemes(null), []);
  const list = normalizeSavedThemes([
    { name: "  My Theme ", settings: { general: "nord", monoSize: 16 } },
    { name: "", settings: {} },
    { name: "my theme", settings: { general: "dracula" } },
    null,
  ]);
  assert.deepEqual(list.map((p: any) => p.name), ["My Theme"]);
  assert.equal(list[0]?.settings.general, "nord");
  assert.equal(list[0]?.settings.monoSize, 16);

  let saved = saveThemePreset([], "Work", { ...DEFAULT_THEME_SETTINGS, general: "github-dark" });
  assert.deepEqual(saved.map((p: any) => p.name), ["Work"]);
  assert.equal(saved[0]?.settings.general, "github-dark");
  saved = saveThemePreset(saved, "Play", { ...DEFAULT_THEME_SETTINGS, general: "dracula" });
  assert.deepEqual(saved.map((p: any) => p.name), ["Play", "Work"]);
  saved = saveThemePreset(saved, "work", { ...DEFAULT_THEME_SETTINGS, general: "nord" });
  assert.deepEqual(saved.map((p: any) => p.name), ["work", "Play"]);
  assert.equal(saved[0]?.settings.general, "nord");
  saved = saveThemePreset(saved, "   ", {});
  assert.equal(saved.length, 2);
  assert.deepEqual(removeThemePreset(saved, "PLAY").map((p: any) => p.name), ["work"]);
});
