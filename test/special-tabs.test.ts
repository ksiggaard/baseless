import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const topbarView = readFileSync(new URL("../electron/renderer/features/topbar-view.ts", import.meta.url), "utf8");
const renderer = app + sidebarView + appShell;
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

test("Settings and Workspace open in their own reusable tabs", () => {
  const settings = /function openSettings\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(settings, "found openSettings");
  assert.match(settings, /kind: "settings"/);
  assert.match(settings, /findIndex/);
  assert.match(settings, /state\.tabs\.push/);
  assert.match(settings, /state\.selection = \{ kind: "settings" \}/);

  const workspace = /function openWorkspaceView\(\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(workspace, "found openWorkspaceView");
  assert.match(workspace, /kind: "workspace"/);
  assert.match(workspace, /findIndex/);
  assert.match(workspace, /state\.tabs\.push/);
  assert.match(workspace, /state\.selection = \{ kind: "workspace" \}/);

  // Opening menu entries/shortcuts/welcome/AI links routes through the tab helpers.
  assert.match(renderer, /if \(id === "settings"\)\s*\{\s*openSettings\(\);\s*return;\s*\}/);
  assert.match(renderer, /if \(id === "workspace"\)\s*\{\s*openWorkspaceView\(\);\s*return;\s*\}/);
  assert.match(renderer, /isSettingsShortcut\(e\)[\s\S]{0,120}openSettings\(\)/);
  assert.doesNotMatch(app, /state\.selection = \{ kind: "settings" \};\s*render\(\);/);
  assert.doesNotMatch(app, /state\.selection = \{ kind: "workspace" \};\s*render\(\);/);

  // Switching/closing tabs restores the right selection; tab chrome has icons.
  assert.match(app, /if \(kind === "settings"\)\s*\{\s*state\.selection = \{ kind: "settings" \};?\s*return;\s*\}/);
  assert.match(app, /if \(kind === "workspace"\)\s*\{\s*state\.selection = \{ kind: "workspace" \};?\s*return;\s*\}/);
  const tabBar = /function renderTabBar\(\)[\s\S]*?\n  \}/.exec(topbarView)?.[0] ?? "";
  assert.match(tabBar, /"settings"/);
  assert.match(tabBar, /"workspaces"/);
  assert.match(guide, /Settings.*tab|tab.*Settings/i);
  assert.match(guide, /Workspace.*tab|tab.*Workspace/i);
});
