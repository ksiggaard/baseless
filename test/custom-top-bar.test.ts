import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, rmSync } from "node:fs";
import {
  DEFAULT_UI_PREFS, normalizeUiPrefs, readUiPrefs, writeUiPrefs, customTopBarWindowOptions,
} from "../electron/ui-prefs.js";
import { readRendererSource } from "./renderer-source.ts";

const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const app = readRendererSource();
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const renderer = app + appShell;
const topbarView = readFileSync(new URL("../electron/renderer/features/topbar-view.ts", import.meta.url), "utf8");
const settingsApp = readFileSync(new URL("../electron/renderer/features/settings-application-card.ts", import.meta.url), "utf8");
const css = readCssSource();
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0041-custom-window-top-bar.md", import.meta.url), "utf8");

test("customTopBar is an opt-in per-install UI preference, off by default", () => {
  assert.equal(DEFAULT_UI_PREFS.customTopBar, false);
  assert.equal(normalizeUiPrefs({ customTopBar: true }).customTopBar, true);
  assert.equal(normalizeUiPrefs({ customTopBar: "yes" }).customTopBar, false);
  const dir = process.env.TMPDIR || "/tmp";
  const file = `${dir}/baseless-custom-topbar-pref-${process.pid}.json`;
  try {
    assert.equal(writeUiPrefs(file, { customTopBar: true }).customTopBar, true);
    assert.equal(readUiPrefs(file).customTopBar, true);
    assert.equal(writeUiPrefs(file, { customTopBar: false }).customTopBar, false);
  } finally {
    try { rmSync(file, { force: true }); } catch { /* ignore */ }
  }
});

test("custom top bar chooses a frameless window on Linux/Windows and hidden-inset traffic lights on macOS", () => {
  assert.deepEqual(customTopBarWindowOptions({ customTopBar: false }, "linux"), {});
  assert.deepEqual(customTopBarWindowOptions({}, "darwin"), {});
  assert.deepEqual(customTopBarWindowOptions({ customTopBar: true }, "linux"), { frame: false });
  assert.deepEqual(customTopBarWindowOptions({ customTopBar: true }, "win32"), { frame: false });
  const mac = customTopBarWindowOptions({ customTopBar: true }, "darwin");
  assert.equal(mac.titleBarStyle, "hiddenInset");
  assert.ok(mac.trafficLightPosition && Number.isFinite(mac.trafficLightPosition.x) && Number.isFinite(mac.trafficLightPosition.y));
});

test("main creates the requested window frame, reports restart state and exposes window controls", () => {
  assert.match(main, /from "\.\/ui-prefs\.js"/);
  assert.match(main, /customTopBarWindowOptions/);
  assert.match(main, /const customTopBar = .*customTopBar/);
  assert.match(main, /win\.__customTopBar = customTopBar/);
  assert.match(main, /\.\.\.customTopBarWindowOptions\(/);
  for (const channel of ["window:minimize", "window:toggle-maximize", "window:close", "window:is-maximized", "app:relaunch"]) {
    assert.ok(main.includes(`ipcMain.handle("${channel}"`), `main handles ${channel}`);
  }
  assert.match(main, /send\("window:maximized"/);
  assert.match(main, /on\("maximize",[\s\S]{0,200}window:maximized|window:maximized[\s\S]{0,200}maximize/);
  assert.match(main, /customTopBarActive/);
  assert.match(main, /customTopBarRestartRequired/);
  assert.match(main, /prefs\.customTopBar !== active/);
});

test("preload exposes safe window control and relaunch calls", () => {
  for (const [api, channel] of [
    ["minimizeWindow", "window:minimize"],
    ["toggleMaximizeWindow", "window:toggle-maximize"],
    ["closeWindow", "window:close"],
    ["windowIsMaximized", "window:is-maximized"],
    ["onWindowMaximized", "window:maximized"],
    ["relaunchApp", "app:relaunch"],
  ] as const) {
    assert.match(preload, new RegExp(`${api}:`), `preload exposes ${api}`);
    assert.ok(preload.includes(`"${channel}"`), `preload uses channel ${channel}`);
  }
});

test("renderer shows a themed custom top bar with window controls and no workspace name when active", () => {
  assert.match(topbarView, /function renderCustomTopBar\(/);
  assert.match(topbarView, /state\.uiPrefs\.customTopBarActive === true/);
  assert.match(renderer, /classList\.toggle\("has-custom-topbar", customTopBarActive\)/);
  assert.match(renderer, /customTopBarActive \? \[renderCustomTopBar\(\)\]/);
  const bar = /function renderCustomTopBar\(\)[\s\S]*?\n  \}/.exec(topbarView)?.[0] ?? "";
  assert.ok(bar, "found renderCustomTopBar");
  for (const token of ["custom-topbar-brand", "custom-topbar-controls", "custom-topbar-close", "minimizeWindow", "toggleMaximizeWindow", "closeWindow", "box-multiple", "square", "is-mac"]) {
    assert.ok(bar.includes(token), `custom top bar uses ${token}`);
  }
  assert.doesNotMatch(bar, /custom-topbar-workspace|displayWorkspaceName|workspaceName/);
  assert.doesNotMatch(bar, /crop_square/, "maximize uses a square glyph, not the crop icon");
  assert.match(renderer, /onWindowMaximized\?\./);
  assert.match(renderer, /windowIsMaximized\?\./);
  assert.match(topbarView, /updateCustomTopBarMaxButton/);
});

test("custom top bar orders brand, sidebar toggle, refresh and search", () => {
  const bar = /function renderCustomTopBar\(\)[\s\S]*?\n  \}/.exec(topbarView)?.[0] ?? "";
  assert.ok(bar, "found renderCustomTopBar");
  const actions = /const actions = el\("div", \{ class: "custom-topbar-actions" \},([\s\S]*?)\n    \);/.exec(bar)?.[0] ?? "";
  assert.ok(actions, "found custom top bar actions");
  assert.ok(actions.indexOf("renderWorkspaceReloadButton()") >= 0, "refresh button in actions");
  assert.ok(actions.indexOf("renderSidebarSearchButton()") >= 0, "search button in actions");
  assert.ok(actions.indexOf("renderWorkspaceReloadButton()") < actions.indexOf("renderSidebarSearchButton()"), "refresh before search");
  const headerCall = /return el\("header",[\s\S]*?\n    \}, ([^\n]*)\);/.exec(bar)?.[1] ?? "";
  // The brand is last in DOM order so controls-left can move it to the far
  // right via CSS order, while controls-right keeps it at the left.
  assert.equal(headerCall, "renderStripNav(), actions, renderHistoryNav(), renderTabBar(), renderAiToggleButton(), brand, controls");
  const stripNav = /function renderStripNav\(\)[\s\S]*?\n  \}/.exec(topbarView)?.[0] ?? "";
  assert.ok(stripNav.includes("sidebar-toggle"), "sidebar toggle stays in strip nav");
  assert.ok(!stripNav.includes("nav-back") && !stripNav.includes("nav-forward"), "history buttons are separate");
  const historyNav = /function renderHistoryNav\(\)[\s\S]*?\n  \}/.exec(topbarView)?.[0] ?? "";
  assert.ok(historyNav.includes("nav-back") && historyNav.includes("nav-forward"), "history nav renders back/forward");
});

test("custom top bar takes over tabs, search, refresh, navigation and the AI toggle", () => {
  const bar = /function renderCustomTopBar\(\)[\s\S]*?\n  \}/.exec(topbarView)?.[0] ?? "";
  assert.ok(bar, "found renderCustomTopBar");
  for (const token of ["renderTabBar()", "renderStripNav()", "renderSidebarSearchButton()", "renderWorkspaceReloadButton()", "renderAiToggleButton()"]) {
    assert.ok(bar.includes(token), `custom top bar includes ${token}`);
  }
  assert.match(topbarView, /function renderTopStrip\(\) \{\s*if \(state\.uiPrefs\.customTopBarActive === true\) return null;/);
  assert.match(topbarView, /function renderTabBar\(/);
  assert.match(topbarView, /function renderStripNav\(/);
  assert.match(sidebarView, /function renderSidebarSearchButton\(/);
  assert.match(renderer, /\.\.\.\(customTopBarActive \? \[renderCustomTopBar\(\)\] : \[\]\)/);
  // Sidebar no longer duplicates the logo/search/reload row when custom top bar owns them.
  const sidebar = /function renderSidebarContent\(\)[\s\S]*?\n  \}/.exec(sidebarView)?.[0] ?? "";
  assert.ok(sidebar, "found renderSidebarContent");
  assert.match(sidebar, /customTopBarActive \? null : el\("div", \{ class: "brand" \}/);
  assert.match(sidebar, /renderSidebarSearchButton\(\)/);
  assert.match(sidebar, /renderWorkspaceReloadButton\(\)/);
  const compact = /function renderCompactSidebar\(\)[\s\S]*?\n  \}/.exec(sidebarView)?.[0] ?? "";
  assert.match(compact, /customTopBarActive \? null : iconBtn\(brandSvg\(\)/);
  assert.match(compact, /customTopBarActive \? null : iconBtn\(el\("span", \{ class: "mi" \}, "search"\)/);
  // Tab drag/measure selectors work wherever the tab bar is rendered.
  assert.match(topbarView, /document\.querySelectorAll\("\.tabbar \.tab"\)/);
});

test("Settings has an optional custom top bar card with restart guidance", () => {
  for (const phrase of ["Window top bar", "Use custom top bar", "Restart Baseless", "Takes effect after restarting Baseless", "customTopBar"]) {
    assert.ok(settingsApp.includes(phrase), `Settings custom top bar UI includes ${phrase}`);
  }
  assert.match(settingsApp, /api\.setUiPrefs\?\.\(\{ customTopBar: wanted \}\)/);
  assert.match(settingsApp, /customTopBarRestartRequired/);
  assert.match(renderer, /customTopBarActive/);
  assert.match(css, /\.settings-restart-row\s*\{/);
});

test("custom top bar CSS is themed, draggable and leaves room for macOS traffic lights", () => {
  const bar = /\.custom-topbar\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(bar, "found .custom-topbar rule");
  assert.match(bar, /position:\s*fixed/);
  assert.match(bar, /top:\s*0/);
  assert.match(bar, /height:\s*36px/);
  assert.match(bar, /background:\s*var\(--topbar\)/);
  assert.match(bar, /-webkit-app-region:\s*drag/);
  const controls = /\.custom-topbar-controls\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(controls, /-webkit-app-region:\s*no-drag/);
  for (const sel of [".custom-topbar .tabbar", ".custom-topbar .strip-nav", ".custom-topbar .custom-topbar-actions"]) {
    const ruleText = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[^{]*\\{[^}]*\\}").exec(css)?.[0] ?? "";
    assert.match(ruleText, /-webkit-app-region:\s*no-drag/, `${sel} must be clickable inside the drag region`);
  }
  assert.match(css, /\.custom-topbar \.ai-toggle-btn\s*\{[^}]*-webkit-app-region:\s*no-drag/);
  const mac = /\.custom-topbar\.is-mac\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(mac, /padding-left:/);
  assert.match(css, /#app\.has-custom-topbar\s*\{[^}]*padding-top:\s*36px/);
  const close = /\.custom-topbar-close:hover\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(close, /background:/);
  assert.match(close, /color:/);
});

test("guide and ADR document the optional custom window top bar and restart requirement", () => {
  assert.match(guide, /Custom top bar|Window top bar/);
  assert.match(guide, /OS title bar|operating\s+system title bar/i);
  assert.match(guide, /tabs/i);
  assert.match(guide, /search/i);
  assert.match(guide, /refresh/i);
  assert.match(guide, /AI/i);
  assert.match(guide, /restart/i);
  assert.match(adrIndex, /custom window top bar/i);
  assert.match(adr, /customTopBar/);
  assert.match(adr, /restart/i);
});
