import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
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
  themeHighlightPalette,
  highlightPaletteFor,
  resolveRandomTheme,
  themeForSlot,
  generalScheme,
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

test("additional editor themes are available in general and code palettes", () => {
  const expected: Array<[string, string, boolean]> = [
    ["Kanagawa Wave", "kanagawa-wave", true],
    ["One Light", "one-light", false],
    ["Rosé Pine Dawn", "rose-pine-dawn", false],
    ["Everforest Light", "everforest-light", false],
    ["Ayu Light", "ayu-light", false],
    ["SynthWave '84", "synthwave-84", true],
    ["Poimandres", "poimandres", true],
    ["Cobalt2", "cobalt2", true],
    ["Moonfly", "moonfly", true],
    ["Andromeda", "andromeda", true],
    ["Palenightfall", "palenightfall", true],
    ["Vitesse Dark", "vitesse-dark", true],
    ["Light Owl", "light-owl", false],
    ["Melange Light", "melange-light", false],
    ["PaperColor Light", "papercolor-light", false],
    ["Nord Light", "nord-light", false],
    ["Retro 82", "retro-82", true],
  ];
  for (const [name, id, dark] of expected) {
    const general = GENERAL_SCHEMES.find((s: any) => s.id === id);
    assert.ok(general, `general scheme ${name}`);
    assert.equal(general.name, name);
    assert.equal(general.dark, dark, `${name} light/dark`);
    assert.ok(CODE_SCHEMES.some((s: any) => s.id === id && s.name === name), `code scheme ${name}`);
  }
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  assert.match(guide, /Kanagawa\s+Wave/);
  assert.match(guide, /One Light/);
  assert.match(guide, /SynthWave '84/);
  assert.match(guide, /Retro 82/);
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

test("random main theme options resolve within their light/dark grouping", () => {
  assert.equal(DEFAULT_THEME_SETTINGS.generalRandom, "");
  assert.equal(DEFAULT_THEME_SETTINGS.code, "same");
  assert.equal(DEFAULT_THEME_SETTINGS.drawingTheme, "same");
  assert.equal(DEFAULT_THEME_SETTINGS.graphTheme, "same");
  const all = resolveRandomTheme({ ...DEFAULT_THEME_SETTINGS, generalRandom: "all" }, () => 0);
  const dark = resolveRandomTheme({ ...DEFAULT_THEME_SETTINGS, generalRandom: "dark" }, () => 0);
  const light = resolveRandomTheme({ ...DEFAULT_THEME_SETTINGS, generalRandom: "light" }, () => 0);
  assert.equal(all.general, GENERAL_SCHEMES[0]!.id);
  assert.equal(generalScheme(all.general).dark, true);
  assert.equal(generalScheme(dark.general).dark, true);
  assert.equal(generalScheme(light.general).dark, false);
  assert.equal(light.generalRandom, "light", "stored random mode remains selected for next startup");
  assert.equal(resolveRandomTheme({ ...DEFAULT_THEME_SETTINGS, general: "dracula", generalRandom: "light" }, () => 0.999).generalRandom, "light");
  assert.equal(generalScheme(resolveRandomTheme({ ...DEFAULT_THEME_SETTINGS, general: "dracula", generalRandom: "light" }, () => 0.999).general).dark, false);
  // Every random pick stays inside its grouping across many draws.
  for (let i = 1; i <= 20; i++) {
    const r = resolveRandomTheme({ ...DEFAULT_THEME_SETTINGS, generalRandom: "dark" }, () => i / 21);
    assert.equal(generalScheme(r.general).dark, true);
  }
  const normalized = normalizeThemeSettings({ generalRandom: "light", code: "same", drawingTheme: "nord-light", graphTheme: "dracula" });
  assert.equal(normalized.generalRandom, "light");
  assert.equal(normalized.code, "same");
  assert.equal(normalized.drawingTheme, "nord-light");
  assert.equal(normalized.graphTheme, "dracula");
  assert.equal(normalizeThemeSettings({ generalRandom: "nope", code: "nope", drawingTheme: "nope", graphTheme: "nope" }).code, "same");
  assert.equal(normalizeThemeSettings({ drawingTheme: "nope" }).drawingTheme, "same");
  assert.equal(normalizeThemeSettings({ graphTheme: "nope" }).graphTheme, "same");
});

test("code, drawings and graph schemes follow the main theme by default and can be overridden", () => {
  const same = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "dracula" });
  const explicit = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "dracula", code: "dracula" });
  assert.equal(same["--code-keyword"], explicit["--code-keyword"]);
  assert.equal(same["--code-panel"], explicit["--code-panel"]);
  const overridden = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "dracula", code: "nord" });
  assert.notEqual(overridden["--code-keyword"], same["--code-keyword"]);
  assert.equal(themeForSlot({ ...DEFAULT_THEME_SETTINGS, general: "nord" }, "drawing").general, "nord");
  assert.equal(themeForSlot({ ...DEFAULT_THEME_SETTINGS, general: "nord" }, "graph").general, "nord");
  assert.equal(themeForSlot({ ...DEFAULT_THEME_SETTINGS, general: "nord", drawingTheme: "dracula", graphTheme: "solarized-light" }, "drawing").general, "dracula");
  assert.equal(themeForSlot({ ...DEFAULT_THEME_SETTINGS, general: "nord", drawingTheme: "dracula", graphTheme: "solarized-light" }, "graph").general, "solarized-light");
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const themePanel = readFileSync(new URL("../electron/renderer/features/settings-theme-panel.ts", import.meta.url), "utf8");
  const diagramBlocks = readFileSync(new URL("../electron/renderer/features/diagram-blocks.ts", import.meta.url), "utf8");
  const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  for (const token of ["Random theme", "Random light theme", "Random dark theme", "Same as main theme", "Drawings color scheme", "Graphs layout color scheme", "optgroup"]) {
    assert.ok((app + themePanel).includes(token), `themes UI includes ${token}`);
  }
  assert.match(themePanel, /\["Dark",\s*dark\],\s*\["Light",\s*light\]/);
  assert.match(themePanel, /resolveRandomTheme\(/);
  assert.match(drawingBlock, /themeForSlot\(state\.theme, "drawing"\)/);
  assert.match(diagramBlocks, /themeForSlot\(state\.theme, "graph"\)/);
  assert.match(guide, /Random\s+light\s+theme/i);
  assert.match(guide, /Same as main theme/i);
  assert.match(guide, /drawings/i);
  assert.match(guide, /graphs/i);
});

test("theme-based highlight palette derives readable palette from each theme", () => {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  };
  const contrast = (a: string, b: string) => {
    const la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const ids = HIGHLIGHT_PALETTES.default.map((c: any) => c.id);
  for (const scheme of GENERAL_SCHEMES) {
    const pal = themeHighlightPalette(scheme.id);
    assert.equal(pal.length, 10, `${scheme.id} palette length`);
    assert.deepEqual(pal.map((c: any) => c.id), ids);
    assert.equal(new Set(pal.map((c: any) => c.hex.toLowerCase())).size, 10, `${scheme.id} distinct colors`);
    for (const c of pal) {
      assert.match(c.hex, /^#[0-9a-f]{6}$/i, `${scheme.id}.${c.id}`);
      assert.ok(contrast(c.hex, "#1a1a1a") >= 4.2, `${scheme.id}.${c.id} readable under mark ink (${c.hex})`);
      assert.ok(contrast(c.hex, scheme.bg) >= 2.5, `${scheme.id}.${c.id} distinct from theme background`);
    }
  }
  const nord = themeHighlightPalette("nord");
  const dracula = themeHighlightPalette("dracula");
  assert.notDeepEqual(nord.map((c: any) => c.hex), dracula.map((c: any) => c.hex));
  assert.equal(normalizeThemeSettings({ highlightPalette: "theme" }).highlightPalette, "theme");
  const vars = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "nord", highlightPalette: "theme", highlightColor: "blue" });
  const blue = nord.find((c: any) => c.id === "blue")?.hex ?? "";
  assert.ok(blue);
  assert.equal(vars["--hl-blue"], blue);
  assert.equal(vars["--hl-default-bg"], blue);
  assert.equal(highlightPaletteFor({ ...DEFAULT_THEME_SETTINGS, general: "nord", highlightPalette: "theme" }).find((c: any) => c.id === "blue")?.hex, blue);
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const themePanel = readFileSync(new URL("../electron/renderer/features/settings-theme-panel.ts", import.meta.url), "utf8");
  const diagramBlocks = readFileSync(new URL("../electron/renderer/features/diagram-blocks.ts", import.meta.url), "utf8");
  const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  assert.match(themePanel, /\["theme",\s*"Theme-based"\]/);
  assert.match(guide, /Theme-based/i);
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
