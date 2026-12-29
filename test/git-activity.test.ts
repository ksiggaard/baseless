import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { gitShortcutAction, isSettingsShortcut } from "../electron/renderer/workspace-ui.js";

test("git shortcuts map Ctrl/Cmd+Shift+U/L/S to push/pull/sync", () => {
  const ev = (key: string, mods: any = {}) => ({ key, ctrlKey: true, shiftKey: true, altKey: false, ...mods });
  assert.equal(gitShortcutAction(ev("U")), "push");
  assert.equal(gitShortcutAction(ev("u")), "push");
  assert.equal(gitShortcutAction(ev("P")), null, "Shift+P is reserved for the Super tool menu");
  assert.equal(gitShortcutAction(ev("L")), "pull");
  assert.equal(gitShortcutAction(ev("S")), "sync");
  assert.equal(gitShortcutAction(ev("u", { ctrlKey: false, metaKey: true })), "push");
  assert.equal(gitShortcutAction(ev("u", { shiftKey: false })), null);
  assert.equal(gitShortcutAction(ev("u", { altKey: true })), null);
  assert.equal(gitShortcutAction(ev("x")), null);
  assert.equal(gitShortcutAction(null), null);
});

test("Git actions show a busy spinner, disable buttons and expose shortcuts", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
  const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
  const renderer = app + gitView + sidebarView;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  for (const token of ["gitShortcutAction", "gitBusy", "git-spinner", "git-activity", "git-action-btn", "withGitBusy", "gitSyncIndicator", "workspace-sync-badge", "git-shortcuts-hint", "workspace-reload-status"]) {
    assert.ok(renderer.includes(token), `renderer should include ${token}`);
  }
  assert.match(css, /\.git-spinner\b/);
  assert.match(css, /@keyframes git-spin/);
  assert.match(css, /\.workspace-reload-btn\.is-busy/);
  assert.match(guide, /Ctrl\/Cmd \+ Shift \+ U/);
  assert.match(guide, /spinner/i);
  assert.match(guide, /dirty|uncommitted changes/i);
  assert.match(guide, /shortcuts are shown|Shortcuts: Sync|reload menu/i);
});

test("Git hosting card does not render literal null placeholders when there are no conflicts", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
  const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
  const renderer = app + gitView + sidebarView;
  const card = /async function drawGitHostingCard\(host: any\)[\s\S]*?\n  \}/.exec(gitView)?.[0] ?? "";
  assert.ok(card, "found drawGitHostingCard");
  // DOM append() stringifies null, so conditional card children must be filtered.
  assert.match(card, /card\.append\(\.\.\.\[[\s\S]*?\]\.filter\(Boolean\)\);/);
});

test("conflict resolver first view previews only conflicting sections", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
  const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
  const renderer = app + gitView + sidebarView;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  assert.match(gitView, /git-conflict-sections/);
  assert.match(gitView, /conflictChunks\(threeWayMerge/);
  assert.match(css, /\.git-conflict-sections\b/);
  assert.match(css, /\.git-conflict-section-sides\b/);
  // The old entire-file side-by-side preview should not be used in the card.
  assert.doesNotMatch(gitView, /git-conflict-previews/);
});

test("Settings shortcut is Ctrl/Cmd+, and is wired in the app and guide", () => {
  const ev = (key: string, mods: any = {}) => ({ key, ctrlKey: true, shiftKey: false, altKey: false, ...mods });
  assert.equal(isSettingsShortcut(ev(",")), true);
  assert.equal(isSettingsShortcut(ev(",", { ctrlKey: false, metaKey: true })), true);
  assert.equal(isSettingsShortcut(ev(",", { shiftKey: true })), false);
  assert.equal(isSettingsShortcut(ev(",", { altKey: true })), false);
  assert.equal(isSettingsShortcut(ev(".")), false);
  assert.equal(isSettingsShortcut(null), false);
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
  const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
  const renderer = app + gitView + sidebarView;
  const guide = readFileSync(new URL("../docs/guide/docs/01-getting-started.md", import.meta.url), "utf8");
  assert.match(app, /isSettingsShortcut/);
  assert.match(guide, /Ctrl\/Cmd \+ ,/);
});
