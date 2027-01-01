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

test("renderer moves the custom top bar controls to the left without reordering buttons", () => {
  const bar = /function renderCustomTopBar\(\)[\s\S]*?\n  \}/.exec(topbarView)?.[0] ?? "";
  assert.ok(bar, "found renderCustomTopBar");
  assert.match(bar, /controlsLeft/);
  assert.match(bar, /custom-topbar-controls-left|is-controls-left|controls-left/);
  // Button order (minimize, maximize, close) stays the same; only the group moves.
  assert.ok(bar.indexOf("custom-topbar-min-btn") < bar.indexOf("custom-topbar-max-btn"), "minimize before maximize");
  assert.ok(bar.indexOf("custom-topbar-max-btn") < bar.indexOf("custom-topbar-close"), "maximize before close");
  const mac = /\.custom-topbar\.is-mac\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(mac, /padding-left:\s*78px/);
  assert.match(css, /\.custom-topbar\.is-controls-left|\.custom-topbar-controls-left|\.custom-topbar\.controls-left/, "left-side controls have CSS");
  // Left controls pin to the left edge (order -1 or fixed) and the bar pads
  // 3×44px so the brand does not slide underneath them.
  const leftBar = /\.custom-topbar\.controls-left\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(leftBar, /padding-left:\s*132px/, "bar clears the 3×44px buttons");
  const leftControls = /\.custom-topbar-controls\.controls-left\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(leftControls, /order:\s*-1|position:\s*fixed|left:\s*0/, "controls sit at the left edge");
  assert.match(css, /#app\.has-custom-topbar\.controls-left \.content\s*\{[^}]*padding-left:\s*132px/, "content leaves room for the left controls");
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
