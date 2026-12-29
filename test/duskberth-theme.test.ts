import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { parseOmarchyColors, omarchyThemeSchemes } from "../electron/omarchy-theme.js";
import {
  DEFAULT_THEME_SETTINGS, GENERAL_SCHEMES, CODE_SCHEMES, normalizeThemeSettings,
  themeCssVars, resolveSlideshowTheme,
} from "../electron/renderer/themes.js";

const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const index = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
const adrPath = new URL("../docs/adr/0124-duskberth-built-in-theme.md", import.meta.url);
const adr = existsSync(adrPath) ? readFileSync(adrPath, "utf8") : "";

const duskberthToml = `
# Duskberth - Omarchy dark theme
mode = "dark"

accent = "#e59557"
selection = "#2b3d54"
selection_foreground = "#f1eee6"
muted = "#8694a8"

background = "#10161f"
dark_background = "#0c1118"
darker_background = "#080c12"
lighter_background = "#18212e"

foreground = "#e0ddd5"
dark_foreground = "#8694a8"
light_foreground = "#c2c7ce"
bright_foreground = "#f1eee6"

red = "#e06658"
yellow = "#e3b664"
orange = "#e59557"
green = "#a6b186"
cyan = "#7eb9ca"
blue = "#6e95d1"
magenta = "#cc799d"
brown = "#b88664"

bright_red = "#f08678"
bright_yellow = "#f0cd84"
bright_green = "#b9caa6"
bright_cyan = "#98d2e4"
bright_blue = "#8eb2e8"
bright_magenta = "#d3a6bd"
`;

test("Duskberth is a built-in general and code color scheme matching the Omarchy palette", () => {
  const mapped = omarchyThemeSchemes(parseOmarchyColors(duskberthToml));
  assert.ok(mapped, "mapped Omarchy palette");
  const general = GENERAL_SCHEMES.find((s: any) => s.id === "duskberth");
  const code = CODE_SCHEMES.find((s: any) => s.id === "duskberth");
  assert.ok(general, "general Duskberth scheme exists");
  assert.ok(code, "code Duskberth scheme exists");
  assert.equal(general.name, "Duskberth");
  assert.equal(code.name, "Duskberth");
  assert.equal(general.dark, true);
  const generalKeys = ["bg", "panel", "line", "text", "muted", "accent", "chip", "hover", "selected", "topbar", "panelAlt", "lineStrong", "input", "lineSoft", "bgDeep"];
  const codeKeys = ["bg", "gutter", "text", "keyword", "string", "number", "comment", "func", "type", "tag", "attr", "params", "operator", "meta", "property", "deletion"];
  for (const k of generalKeys) assert.equal((general as any)[k], (mapped.general as any)[k], `Duskberth general.${k}`);
  for (const k of codeKeys) assert.equal((code as any)[k], (mapped.code as any)[k], `Duskberth code.${k}`);
  assert.equal(general.bg, "#10161f");
  assert.equal(general.accent, "#e59557");
  assert.equal(code.keyword, "#cc799d");
  assert.equal(code.func, "#6e95d1");

  const normalized = normalizeThemeSettings({ ...DEFAULT_THEME_SETTINGS, general: "duskberth", code: "same" });
  assert.equal(normalized.general, "duskberth");
  const vars = themeCssVars(normalized);
  assert.equal(vars["--bg"], "#10161f");
  assert.equal(vars["--accent"], "#e59557");
  assert.equal(vars["--code-keyword"], "#cc799d");
  const locked = resolveSlideshowTheme("duskberth", { ...DEFAULT_THEME_SETTINGS, general: "baseless" });
  assert.equal(locked.locked, true);
  assert.equal(locked.id, "duskberth");
  assert.equal(locked.vars["--bg"], "#10161f");

  // Built-in Omarchy ports are grouped near the top of the picker.
  const generalIndex = GENERAL_SCHEMES.findIndex((s: any) => s.id === "duskberth");
  const codeIndex = CODE_SCHEMES.findIndex((s: any) => s.id === "duskberth");
  assert.ok(generalIndex > 0 && generalIndex <= 2, "general Duskberth is in the top group");
  assert.ok(codeIndex > 0 && codeIndex <= 2, "code Duskberth is in the top group");
});

test("Duskberth is documented in the guide and recorded in an ADR", () => {
  assert.match(guide, /Duskberth/);
  assert.match(guide, /Omarchy/);
  assert.match(adr, /Duskberth/);
  assert.match(adr, /duskberth/);
  assert.match(index, /0124-duskberth-built-in-theme\.md/);
});
