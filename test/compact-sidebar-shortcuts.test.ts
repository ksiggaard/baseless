import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

test("compact sidebar separates the top tools from recent pages and badges recent items after the first", () => {
  const render = /function renderCompactSidebar\(\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(render, "found renderCompactSidebar");
  assert.match(render, /class: "compact-sep"/);
  assert.match(render, /i > 0 \? el\("span", \{ class: "compact-shortcut-badge"/);
  assert.match(render, /String\(i\)/);
  assert.match(render, /formatShortcut\(`Shift\+\$\{i\}`, APP_PLATFORM\)/);
  assert.match(css, /\.sidebar-compact \.compact-sep\s*\{[^}]*height:\s*1px/);
  assert.match(css, /\.sidebar-compact \.compact-shortcut-badge\s*\{[^}]*position:\s*absolute/);
});

test("Ctrl/Cmd+Shift+1 jumps to the second recent item, allowing toggling between the two latest pages", () => {
  assert.match(app, /import \{[^}]*compactRecentShortcutIndex[^}]*\} from "\.\/sidebar-model\.js"/);
  assert.match(app, /function compactRecentEntries\(/);
  assert.match(app, /const recentIdx = compactRecentShortcutIndex\(e\);/);
  assert.match(app, /recentIdx && state\.sidebarMode === "compact"/);
  assert.match(app, /compactRecentEntries\(\)\[recentIdx\]/);
  assert.match(app, /openElement\(entry\.kind, entry\.id\)/);
});

test("guide explains the compact recent-page shortcuts offset", () => {
  assert.match(guide, /compact icon rail/i);
  assert.match(guide, /Ctrl\/Cmd \+ Shift \+ 1[–-]4/);
  assert.match(guide, /second.*recent|first.*no shortcut/i);
  assert.match(guide, /separator|shortcut number/i);
});
