import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, rmSync } from "node:fs";
import {
  DEFAULT_UI_PREFS, normalizeUiPrefs, readUiPrefs, writeUiPrefs, customTopBarWindowOptions,
} from "../electron/ui-prefs.js";

const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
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

test("renderer shows a themed custom top bar with workspace name and window controls when active", () => {
  assert.match(app, /function renderCustomTopBar\(/);
  assert.match(app, /state\.uiPrefs\.customTopBarActive === true/);
  assert.match(app, /classList\.toggle\("has-custom-topbar", customTopBarActive\)/);
  assert.match(app, /customTopBarActive \? \[renderCustomTopBar\(\)\]/);
  const bar = /function renderCustomTopBar\(\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(bar, "found renderCustomTopBar");
  for (const token of ["custom-topbar-brand", "custom-topbar-workspace", "custom-topbar-controls", "custom-topbar-close", "minimizeWindow", "toggleMaximizeWindow", "closeWindow", "filter_none", "crop_square", "is-mac"]) {
    assert.ok(bar.includes(token), `custom top bar uses ${token}`);
  }
  assert.match(app, /onWindowMaximized\?\./);
  assert.match(app, /windowIsMaximized\?\./);
  assert.match(app, /updateCustomTopBarMaxButton/);
});

test("Settings has an optional custom top bar card with restart guidance", () => {
  for (const phrase of ["Window top bar", "Use custom top bar", "Restart Baseless", "Takes effect after restarting Baseless", "customTopBar"]) {
    assert.ok(app.includes(phrase), `Settings custom top bar UI includes ${phrase}`);
  }
  assert.match(app, /api\.setUiPrefs\?\.\(\{ customTopBar: wanted \}\)/);
  assert.match(app, /customTopBarRestartRequired/);
  assert.match(app, /customTopBarActive/);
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
  assert.match(guide, /restart/i);
  assert.match(adrIndex, /custom window top bar/i);
  assert.match(adr, /customTopBar/);
  assert.match(adr, /restart/i);
});
