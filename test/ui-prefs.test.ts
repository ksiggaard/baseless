import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAppRuntimeFeature } from "../electron/renderer/features/app-runtime.ts";
import { normalizeImageQuality } from "../electron/image-compress.js";
import {
  DEFAULT_UI_PREFS,
  normalizeUiPrefs,
  readUiPrefs,
  writeUiPrefs,
  applyMenuBarVisibility,
  toggleAppMenuPrefs,
  APP_MENU_TOGGLE_ACCELERATOR,
} from "../electron/ui-prefs.js";

test("ui prefs default to showing the application menu", () => {
  const file = join(mkdtempSync(join(tmpdir(), "ui-prefs-")), "ui-prefs.json");
  assert.deepEqual(DEFAULT_UI_PREFS, { hideAppMenu: false, author: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(readUiPrefs(file), { hideAppMenu: false, author: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(normalizeUiPrefs({ hideAppMenu: "yes" }), { hideAppMenu: false, author: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(normalizeUiPrefs({ hideAppMenu: false, author: "  Ada Lovelace  " }), { hideAppMenu: false, author: "Ada Lovelace", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(normalizeUiPrefs({ imageQuality: 20 }), { hideAppMenu: false, author: "", imageQuality: 40, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(normalizeUiPrefs({ imageQuality: "95" }), { hideAppMenu: false, author: "", imageQuality: 95, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(normalizeUiPrefs({ imageQuality: 999 }), { hideAppMenu: false, author: "", imageQuality: 100, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(normalizeUiPrefs({ imageQuality: "oops" }), { hideAppMenu: false, author: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
});

test("ui prefs persist hideAppMenu and tolerate corrupt files", () => {
  const dir = mkdtempSync(join(tmpdir(), "ui-prefs-"));
  const file = join(dir, "ui-prefs.json");
  assert.deepEqual(writeUiPrefs(file, { hideAppMenu: true, author: "Ada" }), { hideAppMenu: true, author: "Ada", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(readUiPrefs(file), { hideAppMenu: true, author: "Ada", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(writeUiPrefs(file, { hideAppMenu: false, unknown: 1 }), { hideAppMenu: false, author: "Ada", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(writeUiPrefs(file, { imageQuality: 65 }), { hideAppMenu: false, author: "Ada", imageQuality: 65, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  const corrupt = join(dir, "corrupt.json");
  writeFileSync(corrupt, "{oops");
  assert.deepEqual(readUiPrefs(corrupt), { hideAppMenu: false, author: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
});

test("toggleAppMenuPrefs flips hideAppMenu on Linux/Windows and is a no-op on macOS", () => {
  assert.equal(APP_MENU_TOGGLE_ACCELERATOR, "CmdOrCtrl+Shift+M");
  assert.deepEqual(toggleAppMenuPrefs({ hideAppMenu: false }, "linux"), { hideAppMenu: true, author: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(toggleAppMenuPrefs({ hideAppMenu: true }, "win32"), { hideAppMenu: false, author: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(toggleAppMenuPrefs({ hideAppMenu: false, author: "Ada", imageQuality: 65, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" }, "darwin"), { hideAppMenu: false, author: "Ada", imageQuality: 65, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
  assert.deepEqual(toggleAppMenuPrefs(null, "linux"), { hideAppMenu: true, author: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
});

test("applyMenuBarVisibility hides and restores the menu bar on Linux/Windows but is a no-op on macOS", () => {
  const mkWin = () => {
    const calls: boolean[] = [];
    return {
      calls,
      setMenuBarVisibility(v: boolean) { calls.push(v); },
      isDestroyed() { return false; },
    };
  };
  for (const platform of ["linux", "win32"]) {
    const w = mkWin();
    applyMenuBarVisibility(w, { hideAppMenu: true }, platform);
    assert.deepEqual(w.calls, [false]);
    applyMenuBarVisibility(w, { hideAppMenu: false }, platform);
    assert.deepEqual(w.calls, [false, true]);
  }
  const mac = mkWin();
  applyMenuBarVisibility(mac, { hideAppMenu: true }, "darwin");
  assert.deepEqual(mac.calls, []);
  const dead = {
    setMenuBarVisibility() { throw new Error("window is destroyed"); },
    isDestroyed() { return true; },
  };
  applyMenuBarVisibility(dead, { hideAppMenu: true }, "linux");
});

test("mcpEnabled is a universal app preference, off by default", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-uiprefs-"));
  try {
    assert.equal(DEFAULT_UI_PREFS.mcpEnabled, false);
    const file = join(dir, "ui-prefs.json");
    assert.equal(readUiPrefs(file).mcpEnabled, false);
    writeUiPrefs(file, { mcpEnabled: true });
    assert.equal(readUiPrefs(file).mcpEnabled, true);
    writeUiPrefs(file, { author: "Kasper" });
    assert.equal(readUiPrefs(file).mcpEnabled, true, "other prefs preserve mcpEnabled");
    writeUiPrefs(file, { mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless" });
    assert.equal(readUiPrefs(file).mcpEnabled, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("renderer adoptUiPrefs mirrors webServerEnabled from main into state", () => {
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = { addEventListener() {} };
  try {
    const state: any = { uiPrefs: {} };
    const feature = createAppRuntimeFeature({ state, normalizeImageQuality });
    feature.adoptUiPrefs({ webServerEnabled: true });
    assert.equal(state.uiPrefs.webServerEnabled, true);
    feature.adoptUiPrefs({ webServerEnabled: false });
    assert.equal(state.uiPrefs.webServerEnabled, false);
  } finally {
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
  }
});

test("mcpWritesEnabled is a separate universal app preference, off by default", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-uiprefs-"));
  try {
    assert.equal(DEFAULT_UI_PREFS.mcpWritesEnabled, false);
    const file = join(dir, "ui-prefs.json");
    assert.equal(readUiPrefs(file).mcpWritesEnabled, false);
    writeUiPrefs(file, { mcpWritesEnabled: true });
    assert.equal(readUiPrefs(file).mcpWritesEnabled, true);
    writeUiPrefs(file, { mcpEnabled: true });
    assert.equal(readUiPrefs(file).mcpWritesEnabled, true, "enabling MCP reads keeps writes pref");
    writeUiPrefs(file, { mcpWritesEnabled: false });
    assert.equal(readUiPrefs(file).mcpWritesEnabled, false);
    assert.equal(readUiPrefs(file).mcpEnabled, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
