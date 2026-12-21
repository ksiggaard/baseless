import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFcList, systemFontsFromFcList } from "../electron/system-fonts.js";
import { normalizeFontOptions, normalizeThemeSettings, themeCssVars, DEFAULT_THEME_SETTINGS } from "../electron/renderer/themes.js";

test("parseFcList dedupes families, keeps spacing, and filters symbol/emoji fonts", () => {
  const out = [
    "Noto Sans,Noto Sans Medium\t",
    "Noto Sans\t",
    "JetBrainsMono Nerd Font,JetBrainsMono NF\t100",
    "Noto Color Emoji\t100",
    "Noto Sans SignWriting\t100",
    "Georgia,Georgia Bold\t",
    "Liberation Mono\t100",
    "Baskerville\t",
    "",
  ].join("\n");
  const parsed = parseFcList(out);
  assert.deepEqual(parsed.map((f: any) => f.family), [
    "Baskerville", "Georgia", "JetBrainsMono Nerd Font", "Liberation Mono", "Noto Sans",
  ]);
  assert.equal(parsed.find((f: any) => f.family === "Liberation Mono")?.spacing, 100);
  assert.equal(parsed.find((f: any) => f.family === "Georgia")?.spacing, 0);
});

test("systemFontsFromFcList classifies mono/serif/sans and builds safe CSS stacks", () => {
  const out = [
    "JetBrainsMono Nerd Font\t100",
    "Liberation Mono\t100",
    "Georgia\t",
    "Noto Serif\t",
    "Inter\t",
    "Noto Sans\t",
    "Display 'Font'\t",
  ].join("\n");
  const groups = systemFontsFromFcList(out);
  assert.deepEqual(groups.mono.map((f: any) => f.label), ["JetBrainsMono Nerd Font", "Liberation Mono"]);
  assert.deepEqual(groups.serif.map((f: any) => f.label), ["Georgia", "Noto Serif"]);
  assert.deepEqual(groups.sans.map((f: any) => f.label), ["Display 'Font'", "Inter", "Noto Sans"]);
  assert.ok(groups.mono.every((f: any) => f.id.startsWith("sys-")));
  assert.match(String(groups.mono[0]?.stack), /^"JetBrainsMono Nerd Font",/);
  assert.match(String(groups.sans[0]?.stack), /"Display 'Font'"/);
});

test("normalizeFontOptions accepts installed lists, otherwise falls back; sys font ids resolve", () => {
  const custom = {
    mono: [{ id: "system", label: "System Mono", stack: "monospace" }, { id: "sys-jetbrainsm", label: "JetBrainsM", stack: '"JetBrainsM", monospace' }],
    serif: [{ id: "system", label: "System Serif", stack: "serif" }],
    sans: [{ id: "system", label: "System UI", stack: "sans-serif" }],
  };
  const normalized = normalizeFontOptions(custom);
  assert.equal(normalized.mono.length, 2);
  const n = normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, monoFont: "sys-jetbrainsm" }, normalized);
  assert.equal(n.monoFont, "sys-jetbrainsm", "system font id survives normalization");
  assert.match(String(themeCssVars(n, normalized)["--font-mono"]), /JetBrainsM/);
  const unknownSys = normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, monoFont: "sys-gone" }, normalized);
  assert.equal(unknownSys.monoFont, "system", "uninstalled system font falls back to system");
  const fallback = normalizeFontOptions(null);
  assert.ok(fallback.mono.length >= 8);
  assert.equal(fallback.mono[0]?.id, "system");
});
