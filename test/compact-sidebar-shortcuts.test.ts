import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

test("compact sidebar separates the top tools from recent pages and badges each recent with its shortcut number", () => {
  const render = /function renderCompactSidebar\(\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(render, "found renderCompactSidebar");
  assert.match(render, /class: "compact-sep"/);
  assert.match(render, /class: "compact-shortcut-badge"/);
  assert.match(render, /String\(i \+ 1\)/);
  assert.match(render, /formatShortcut\(`Shift\+\$\{i \+ 1\}`, APP_PLATFORM\)/);
  assert.match(css, /\.sidebar-compact \.compact-sep\s*\{[^}]*height:\s*1px/);
  assert.match(css, /\.sidebar-compact \.compact-shortcut-badge\s*\{[^}]*position:\s*absolute/);
});

test("Ctrl/Cmd+Shift+1..5 jumps to the matching recent item in compact sidebar mode", () => {
  assert.match(app, /import \{[^}]*compactRecentShortcutIndex[^}]*\} from "\.\/sidebar-model\.js"/);
  assert.match(app, /function compactRecentEntries\(/);
  assert.match(app, /const recentIdx = compactRecentShortcutIndex\(e\);/);
  assert.match(app, /recentIdx && state\.sidebarMode === "compact"/);
  assert.match(app, /compactRecentEntries\(\)\[recentIdx - 1\]/);
  assert.match(app, /openElement\(entry\.kind, entry\.id\)/);
});

test("guide explains the compact recent-page shortcuts", () => {
  assert.match(guide, /compact icon rail/i);
  assert.match(guide, /Ctrl\/Cmd \+ Shift \+ 1[–-]5/);
  assert.match(guide, /separator|shortcut number/i);
});
