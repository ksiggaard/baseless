import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  DEFAULT_THEME_SETTINGS, GENERAL_SCHEMES, CODE_SCHEMES, generalScheme, codeScheme, themeCssVars,
} from "../electron/renderer/themes.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

test("Bleink is a high-contrast white e-ink general and code theme", () => {
  const g = generalScheme("bleink");
  assert.equal(g.id, "bleink");
  assert.equal(g.name, "Bleink");
  assert.equal(g.dark, false);
  assert.equal(g.eink, true);
  assert.equal(g.bg, "#ffffff");
  assert.equal(g.panel, "#ffffff");
  assert.equal(g.text, "#0a0a0a");
  assert.equal(g.line, "#1f1f1f");
  assert.equal(g.lineStrong, "#000000");
  // Colors are allowed (accent and syntax), but restrained and high contrast.
  assert.match(g.accent, /^#[0-9a-f]{6}$/i);
  const c = codeScheme("bleink");
  assert.equal(c.id, "bleink");
  assert.equal(c.name, "Bleink");
  assert.equal(c.bg, "#ffffff");
  assert.equal(c.text, "#111111");
  assert.ok(GENERAL_SCHEMES.some((s: any) => s.id === "bleink"));
  assert.ok(CODE_SCHEMES.some((s: any) => s.id === "bleink"));
  const vars = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "bleink", code: "bleink" });
  assert.equal(vars["--bg"], "#ffffff");
  assert.equal(vars["--panel"], "#ffffff");
  assert.equal(vars["--text"], "#0a0a0a");
  assert.equal(vars["--line"], "#1f1f1f");
  assert.equal(vars["--code-panel"], "#ffffff");
});

test("Bleink applies e-ink-safe CSS: flat surfaces, no shadows/blur/animation, white drawing canvas", () => {
  assert.match(app, /root\.dataset\.themeGeneral\s*=\s*state\.theme\.general/);
  assert.match(css, /html\[data-theme-general="bleink"\]/);
  const block = /\/\* Bleink[\s\S]*?html\[data-theme-general="bleink"\][\s\S]*?\.drawing-svg[^{]*\{[^}]*background:\s*var\(--drawing-bg,\s*#ffffff\)/s.exec(css)?.[0] ?? "";
  assert.ok(block, "found Bleink CSS block");
  assert.match(css, /html\[data-theme-general="bleink"\] \*[\s\S]{0,300}box-shadow:\s*none\s*!important/);
  assert.match(css, /html\[data-theme-general="bleink"\] \*[\s\S]{0,300}backdrop-filter:\s*none\s*!important/);
  assert.match(css, /html\[data-theme-general="bleink"\] \*[\s\S]{0,300}animation:\s*none\s*!important/);
  assert.match(css, /html\[data-theme-general="bleink"\] \*[\s\S]{0,400}transition:\s*none\s*!important/);
  assert.match(guide, /Bleink/);
  assert.match(guide, /e-ink/i);
  assert.match(guide, /white/i);
  assert.match(guide, /line/i);
});
