import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { DEFAULT_THEME_SETTINGS, themeCssVars } from "../electron/renderer/themes.js";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

function rule(selector: string): string {
  const start = css.indexOf(selector + " {");
  assert.ok(start >= 0, `missing CSS rule ${selector}`);
  return css.slice(start, css.indexOf("}", start) + 1);
}

function luminance(hex: string): number {
  const n = parseInt(hex.replace("#", ""), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}
function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test("theme exposes accessible semantic status colours for light and dark schemes", () => {
  const light = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "github-light" });
  const dark = themeCssVars({ ...DEFAULT_THEME_SETTINGS, general: "baseless" });
  for (const vars of [light, dark]) {
    for (const key of ["--danger", "--success", "--warning"]) {
      const color = vars[key]!;
      assert.match(String(color), /^#[0-9a-f]{6}$/i, `${key} is a hex colour`);
      for (const surface of ["--bg", "--panel"]) {
        assert.ok(contrast(String(color), String(vars[surface])) >= 4.5, `${key} ${color} contrasts with ${surface} ${vars[surface]}`);
      }
    }
  }
  assert.notEqual(light["--danger"], dark["--danger"], "light and dark semantic palettes differ");
  assert.equal("--danger" in light, true);
});

test("light theme tabs, active tab and settings/workspace logo use theme surfaces", () => {
  const activeTab = rule(".tab.active");
  assert.doesNotMatch(activeTab, /#23262f/i, "active tab must not hard-code the dark surface");
  assert.match(activeTab, /background:\s*var\(--selected\)/);
  assert.doesNotMatch(rule(".tab:hover"), /rgba\(255,255,255/i);
  assert.match(rule(".tab:hover"), /background:\s*var\(--hover\)/);
  assert.doesNotMatch(rule(".tab-close:hover"), /#2a2f3c/i);
  assert.doesNotMatch(rule(".tab-new-btn:hover"), /rgba\(255,255,255/i);
  const logo = rule(".welcome-logo");
  assert.doesNotMatch(logo, /#1b1e27/i, "settings/workspace logo tile must not hard-code dark");
  assert.match(logo, /background:\s*var\(--panel-alt\)/);
  assert.match(rule(".settings-tab.active"), /color-mix\(in srgb,\s*var\(--accent\)/);
  assert.match(rule(".library-tab.active"), /color-mix\(in srgb,\s*var\(--accent\)/);
});

test("table borders and hover highlights follow the active light/dark theme", () => {
  const grid = rule(".table-grid");
  assert.doesNotMatch(grid, /#333a4d/i);
  assert.match(grid, /border:\s*1px solid var\(--line-strong\)/);
  const cellHover = rule(".table-grid td.table-td:hover");
  assert.doesNotMatch(cellHover, /rgba\(255,255,255/i);
  assert.match(cellHover, /color-mix\(/);
  const headerHover = rule(".table-grid td.table-header.row-hover, .table-grid td.table-header.col-hover");
  assert.doesNotMatch(headerHover, /#222839/i);
  assert.match(headerHover, /color-mix\(in srgb,\s*var\(--accent\)/);
  assert.doesNotMatch(rule("table.db-grid thead th:hover"), /rgba\(255,255,255/i);
  assert.doesNotMatch(rule(".db-table-editor tbody tr[data-row-id]:hover"), /rgba\(255,255,255/i);
  for (const sel of [".table-grid td.row-hover", ".table-grid td.col-hover", ".table-grid td.cell-selected"]) {
    assert.doesNotMatch(rule(sel), /rgba\(111,140,255/i, `${sel} should follow theme accent`);
  }
});

test("code block toolbar controls follow the code palette and stay readable on light or dark code panels", () => {
  const lang = rule(".code-lang");
  assert.match(lang, /color:\s*var\(--code-comment\)/);
  assert.doesNotMatch(lang, /var\(--muted\)/, "code language label must not use the general light/dark muted colour on the code panel");
  const opacity = Number((/opacity:\s*([0-9.]+)/.exec(lang) || [])[1] || 1);
  assert.ok(opacity >= 0.75, "language label stays readable at rest");
  const hover = rule(".code-block:hover .code-lang, .code-lang:focus");
  assert.match(hover, /background:\s*var\(--code-panel\)/);
  assert.match(hover, /color:\s*var\(--code-text\)/);
  const copy = rule(".code-copy");
  assert.match(copy, /background:\s*var\(--code-panel\)/);
  assert.match(copy, /color:\s*var\(--code-text\)/);
});

test("light theme avoids low-contrast hard-coded text and dark-only panels", () => {
  assert.match(rule(".block-quote .block-editable"), /color:\s*var\(--muted\)/);
  assert.match(rule(".fuzzy-pv-blockquote"), /color:\s*var\(--muted\)/);
  assert.match(rule(".num-text"), /color:\s*var\(--text\)/);
  for (const sel of [".db-list-empty", ".num-empty", ".db-board-col-empty", ".columns-menu-handle"]) {
    assert.match(rule(sel), /color:\s*var\(--muted\)/, `${sel} should use theme muted`);
  }
  assert.match(rule(".maint-tile"), /background:\s*var\(--bg-deep\)/);
  assert.match(rule(".health-ring-track"), /stroke:\s*var\(--line\)/);
  assert.match(rule(".num-bar"), /background:\s*var\(--line\)/);
  assert.match(rule(".num-donut-track"), /stroke:\s*var\(--line\)/);
  assert.match(rule(".health-level-badge.good"), /color:\s*var\(--success\)/);
  assert.match(rule(".health-level-badge.ok"), /color:\s*var\(--warning\)/);
  assert.match(rule(".health-level-badge.messy"), /color:\s*var\(--danger\)/);
  assert.match(rule(".error"), /color:\s*var\(--danger\)/);
  assert.match(rule(".chip.warn"), /color:\s*var\(--warning\)/);
  assert.doesNotMatch(rule(".error"), /#2a1618/i);
  assert.match(rule(".list-layout-eye"), /color:\s*var\(--muted\)/);
  assert.doesNotMatch(rule(".list-layout-eye:hover"), /#fff\b/i);
  assert.match(guide, /tabs, tables, hover|status badges|contrast/i);
});
