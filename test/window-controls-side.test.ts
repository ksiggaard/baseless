import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DEFAULT_UI_PREFS, normalizeUiPrefs, readUiPrefs, writeUiPrefs, windowControlsSide,
} from "../electron/ui-prefs.js";
import { createAppRuntimeFeature } from "../electron/renderer/features/app-runtime.ts";
import { normalizeImageQuality } from "../electron/image-compress.js";
import { resolveWindowControlsSide } from "../electron/renderer/window-controls.js";

const topbarView = readFileSync(new URL("../electron/renderer/features/topbar-view.ts", import.meta.url), "utf8");
const settingsApp = readFileSync(new URL("../electron/renderer/features/settings-application-card.ts", import.meta.url), "utf8");
const appRuntime = readFileSync(new URL("../electron/renderer/features/app-runtime.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const css = readCssSource();
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("windowControlsSide is a per-install UI preference, defaulting to the right on Linux/Windows", () => {
  assert.equal(DEFAULT_UI_PREFS.windowControlsSide, "right");
  assert.equal(normalizeUiPrefs({ windowControlsSide: "left" }).windowControlsSide, "left");
  assert.equal(normalizeUiPrefs({ windowControlsSide: "right" }).windowControlsSide, "right");
  assert.equal(normalizeUiPrefs({ windowControlsSide: "top" }).windowControlsSide, "right");
  assert.equal(normalizeUiPrefs({ windowControlsSide: 1 }).windowControlsSide, "right");
  const file = join(mkdtempSync(join(tmpdir(), "wcs-")), "ui-prefs.json");
  try {
    assert.equal(writeUiPrefs(file, { windowControlsSide: "left" }).windowControlsSide, "left");
    assert.equal(readUiPrefs(file).windowControlsSide, "left");
    writeUiPrefs(file, { windowControlsSide: "right" });
    assert.equal(readUiPrefs(file).windowControlsSide, "right");
  } finally { rmSync(join(file, ".."), { recursive: true, force: true }); }
});

test("windowControlsSide resolves to a side only on Linux; Windows stays right and macOS keeps native traffic lights", () => {
  assert.equal(windowControlsSide({ windowControlsSide: "left" }, "linux"), "left");
  assert.equal(windowControlsSide({ windowControlsSide: "right" }, "linux"), "right");
  assert.equal(windowControlsSide({ windowControlsSide: "left" }, "win32"), "right");
  assert.equal(windowControlsSide({ windowControlsSide: "left" }, "darwin"), null);
  assert.equal(windowControlsSide({}, "linux"), "right");
  assert.equal(windowControlsSide(null, "linux"), "right");
});

test("renderer adoptUiPrefs derives the controls side on Linux only", () => {
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = { addEventListener() {}, baseless: { platform: "linux" } };
  try {
    const state: any = { uiPrefs: {} };
    const feature = createAppRuntimeFeature({ state, normalizeImageQuality, APP_PLATFORM: "linux" });
    feature.adoptUiPrefs({ windowControlsSide: "left" });
    assert.equal(state.uiPrefs.windowControlsSide, "left");
    assert.equal(state.uiPrefs.controlsSideLeft, true);
    assert.equal(state.uiPrefs.canChooseWindowControlsSide, true);
    (globalThis as any).window.baseless.platform = "win32";
    feature.adoptUiPrefs({ windowControlsSide: "left" });
    assert.equal(state.uiPrefs.windowControlsSide, "right");
    assert.equal(state.uiPrefs.controlsSideLeft, false);
    assert.equal(state.uiPrefs.canChooseWindowControlsSide, false);
  } finally {
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
  }
});

test("main and the renderer agree on the platform-aware window controls side", () => {
  assert.match(main, /windowControlsSide/);
  assert.match(main, /canChooseWindowControlsSide/);
  assert.match(appRuntime, /windowControlsSide/);
  assert.match(appRuntime, /canChooseWindowControlsSide/);
  assert.match(appRuntime, /resolveWindowControlsSide\(p\.windowControlsSide/, "renderer computes the side from the stored pref + platform");
  assert.match(appRuntime, /uiPrefsPlatform === "linux"/, "renderer derives the Linux capability itself");
  assert.match(appShell, /controls-side-left|windowControlsSide/);
  assert.match(app, /windowControlsSide/);
});

test("renderer moves the custom top bar controls to the left via the controls group order (per-look button order)", () => {
  const bar = /function renderCustomTopBar\(\)[\s\S]*?\n  \}/.exec(topbarView)?.[0] ?? "";
  assert.ok(bar, "found renderCustomTopBar");
  assert.match(bar, /controlsLeft/);
  assert.match(bar, /custom-topbar-controls controls-style-|controls-left/);
  // The button order comes from windowControlsOrder(style, side).
  assert.match(bar, /windowControlsOrder\(style,\s*controlsLeft \? "left" : "right"\)/);
  assert.match(bar, /custom-topbar-min-btn/);
  assert.match(bar, /custom-topbar-max-btn/);
  assert.match(bar, /custom-topbar-close/);
  const mac = /\.custom-topbar\.is-mac\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(mac, /padding-left:\s*78px/);
  const leftControls = /\.custom-topbar-controls\.controls-left\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(leftControls, /order:\s*-1/, "controls group sits first in the bar");
});

test("window controls look: styles, button order per look and side, and platform handling", async () => {
  const { WINDOW_CONTROL_STYLES, normalizeWindowControlsStyle, windowControlsOrder, drawsWindowControls } = await import("../electron/renderer/window-controls.js");
  assert.deepEqual([...WINDOW_CONTROL_STYLES], ["baseless", "windows", "gnome", "kde", "mac"]);
  assert.equal(normalizeWindowControlsStyle("kde"), "kde");
  assert.equal(normalizeWindowControlsStyle("bogus"), "baseless");
  assert.equal(DEFAULT_UI_PREFS.windowControlsStyle, "baseless");
  assert.equal(normalizeUiPrefs({ windowControlsStyle: "gnome" }).windowControlsStyle, "gnome");
  assert.equal(normalizeUiPrefs({ windowControlsStyle: "x" }).windowControlsStyle, "baseless");
  // Windows / KDE / GNOME on the right: min, max, close.
  assert.deepEqual(windowControlsOrder("windows", "right"), ["min", "max", "close"]);
  assert.deepEqual(windowControlsOrder("kde", "right"), ["min", "max", "close"]);
  assert.deepEqual(windowControlsOrder("gnome", "right"), ["min", "max", "close"]);
  // GNOME and KDE with left controls: close at the outer (left) edge.
  assert.deepEqual(windowControlsOrder("gnome", "left"), ["close", "max", "min"]);
  assert.deepEqual(windowControlsOrder("kde", "left"), ["close", "max", "min"]);
  // macOS traffic lights: close, min, max (left); flipped on the right.
  assert.deepEqual(windowControlsOrder("mac", "left"), ["close", "min", "max"]);
  assert.deepEqual(windowControlsOrder("mac", "right"), ["min", "max", "close"]);
  // macOS keeps the native lights unless the mac look is chosen.
  assert.equal(drawsWindowControls("darwin", "baseless"), false);
  assert.equal(drawsWindowControls("darwin", "mac"), true);
  assert.equal(drawsWindowControls("linux", "baseless"), true);
  assert.equal((resolveWindowControlsSide as any)("left", "darwin", "mac"), "left");
  assert.equal((resolveWindowControlsSide as any)("left", "darwin", "windows"), null);
  assert.equal((resolveWindowControlsSide as any)("left", "linux", "mac"), "left");
});

test("left-placed controls sit at the far left of the bar and do not push the rest of the bar or padding the content", () => {
  const adr = readFileSync(new URL("../docs/adr/0162-linux-window-controls-side.md", import.meta.url), "utf8");
  // The controls group is ordered first in the bar.
  assert.match(css, /\.custom-topbar-controls\.controls-left\s*\{[^}]*order:\s*-1/);
  // The old 132px padding hacks are gone (they shifted brand/nav/tabs 132px
  // right and padded .content under the sidebar, misaligning the bar).
  assert.doesNotMatch(css, /\.custom-topbar\.controls-left\s*\{[^}]*padding-left:\s*132px/);
  assert.doesNotMatch(css, /\.content\s*\{[^}]*padding-left:\s*132px/);
  assert.match(adr, /left-placed|left/i);
});

test("window control looks are styled and selectable in Settings", () => {
  for (const style of ["windows", "gnome", "kde", "mac"]) {
    assert.match(css, new RegExp(`\\.custom-topbar-controls\\.controls-style-${style}\\b`), `top bar style CSS for ${style}`);
  }
  for (const style of ["baseless", "windows", "gnome", "kde", "mac"]) {
    assert.match(settingsApp, new RegExp(`\\["${style}",`), `Settings offers the ${style} look`);
  }
  assert.match(settingsApp, /windowControlsStyle/);
  assert.match(settingsApp, /settings-win-style-preview/);
  assert.match(css, /\.settings-win-style-preview\s*\{/);
  // macOS look on hover: the glyph stays inside its coloured dot (no grey tile).
  assert.match(css, /\.controls-style-mac \.custom-topbar-btn:hover\s*\{[^}]*background:\s*#ff5f57/);
  assert.match(css, /\.controls-style-mac \.custom-topbar-min-btn:hover\s*\{[^}]*#28c840/);
  assert.match(css, /\.controls-style-mac \.custom-topbar-max-btn:hover\s*\{[^}]*#febc2e/);
  // With controls on the left the brand moves to the far right of the bar.
  const topbarSrc = readFileSync(new URL("../electron/renderer/features/topbar-view.ts", import.meta.url), "utf8");
  assert.match(topbarSrc, /brand-right/);
  assert.match(css, /\.custom-topbar-brand\.brand-right\s*\{[^}]*order:\s*10/);
  const topbarView = readFileSync(new URL("../electron/renderer/features/topbar-view.ts", import.meta.url), "utf8");
  assert.match(topbarView, /windowControlsOrder\(style/);
  assert.match(topbarView, /controls-style-\$\{style\}/);
});

test("resolveWindowControlsSide is pure and platform-aware", () => {
  assert.equal(resolveWindowControlsSide("left", "linux"), "left");
  assert.equal(resolveWindowControlsSide("right", "linux"), "right");
  assert.equal(resolveWindowControlsSide(undefined, "linux"), "right");
  assert.equal(resolveWindowControlsSide("left", "win32"), "right");
  assert.equal(resolveWindowControlsSide("left", "darwin"), null);
});

test("Settings offers a left/right window controls choice on Linux (and explains other platforms)", () => {
  for (const phrase of ["Window controls", "Left", "Right", "Linux", "windowControlsSide"]) {
    assert.ok(settingsApp.includes(phrase), `Settings window controls UI includes ${phrase}`);
  }
  assert.match(settingsApp, /api\.setUiPrefs\?\.\(\{ windowControlsSide:/);
  assert.match(settingsApp, /platform === "linux"/);
});

test("guide and ADR document the left/right window controls setting", () => {
  assert.match(guide, /Window controls/i);
  assert.match(guide, /left/i);
  assert.match(guide, /right/i);
  assert.match(guide, /Linux/i);
  assert.match(adrIndex, /window controls/i);
});
