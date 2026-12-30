import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  shortcutModifier,
  formatShortcut,
  formatShortcutSpaced,
  adaptShortcutText,
  gitShortcutLabel,
  reloadMenuItems,
  isAiChatShortcut,
  isNewAiChatShortcut,
  isAiModeCycleShortcut,
} from "../electron/renderer/workspace-ui.js";
import { readRendererSource } from "./renderer-source.ts";

test("shortcut labels use Ctrl on Linux/Windows and Cmd on macOS", () => {
  assert.equal(shortcutModifier("darwin"), "Cmd");
  assert.equal(shortcutModifier("linux"), "Ctrl");
  assert.equal(shortcutModifier("win32"), "Ctrl");
  assert.equal(formatShortcut("P", "darwin"), "Cmd+P");
  assert.equal(formatShortcut("Shift+S", "linux"), "Ctrl+Shift+S");
  assert.equal(formatShortcut("V", "win32"), "Ctrl+V");
  assert.equal(formatShortcutSpaced("N", "darwin"), "Cmd + N");
  assert.equal(formatShortcutSpaced("Shift + B", "linux"), "Ctrl + Shift + B");
  assert.equal(formatShortcutSpaced("Shift + B", "win32"), "Ctrl + Shift + B");
  assert.equal(gitShortcutLabel("sync", "darwin"), "Cmd+Shift+S");
  assert.equal(gitShortcutLabel("pull", "linux"), "Ctrl+Shift+L");
  assert.equal(gitShortcutLabel("push", "win32"), "Ctrl+Shift+U");
  const menu = reloadMenuItems({ repo: true, branch: "main", conflicts: [] }, "darwin");
  assert.equal(menu.find((i: any) => i.id === "sync")?.shortcut, "Cmd+Shift+S");
  assert.equal(menu.find((i: any) => i.id === "pull")?.shortcut, "Cmd+Shift+L");
  assert.equal(menu.find((i: any) => i.id === "push")?.shortcut, "Cmd+Shift+U");
});

test("assistant shortcuts detect Ctrl/Cmd + Shift + A for chat and + Shift + N for a new chat", () => {
  const ev = (key: string, mods: any = {}) => ({ key, ctrlKey: true, shiftKey: true, altKey: false, ...mods });
  assert.equal(isAiChatShortcut(ev("A")), true);
  assert.equal(isAiChatShortcut(ev("a")), true);
  assert.equal(isAiChatShortcut(ev("a", { ctrlKey: false, metaKey: true })), true);
  assert.equal(isAiChatShortcut(ev("a", { shiftKey: false })), false);
  assert.equal(isAiChatShortcut(ev("a", { altKey: true })), false);
  assert.equal(isAiChatShortcut(ev("x")), false);
  assert.equal(isAiChatShortcut(null), false);
  assert.equal(isNewAiChatShortcut(ev("N")), true);
  assert.equal(isNewAiChatShortcut(ev("n", { ctrlKey: false, metaKey: true })), true);
  assert.equal(isNewAiChatShortcut(ev("n", { shiftKey: false })), false);
  assert.equal(isNewAiChatShortcut(ev("n", { altKey: true })), false);
  assert.equal(isNewAiChatShortcut(ev("a")), false);
  assert.equal(isNewAiChatShortcut(null), false);
});

test("assistant mode cycling uses Shift+Tab without a primary modifier", () => {
  const ev = (key: string, mods: any = {}) => ({ key, ctrlKey: false, metaKey: false, shiftKey: true, altKey: false, ...mods });
  assert.equal(isAiModeCycleShortcut(ev("Tab")), true);
  assert.equal(isAiModeCycleShortcut(ev("Tab", { shiftKey: false })), false);
  assert.equal(isAiModeCycleShortcut(ev("Tab", { ctrlKey: true })), false);
  assert.equal(isAiModeCycleShortcut(ev("Tab", { metaKey: true })), false);
  assert.equal(isAiModeCycleShortcut(ev("Tab", { altKey: true })), false);
  assert.equal(isAiModeCycleShortcut(ev("Enter")), false);
  assert.equal(isAiModeCycleShortcut(null), false);
});

test("guide text replaces the neutral Ctrl/Cmd token with the current OS modifier", () => {
  const src = "Press `Ctrl/Cmd + P` or `Ctrl/Cmd + Shift + B`; hold Ctrl/Cmd and click.";
  assert.equal(adaptShortcutText(src, "darwin"), "Press `Cmd + P` or `Cmd + Shift + B`; hold Cmd and click.");
  assert.equal(adaptShortcutText(src, "linux"), "Press `Ctrl + P` or `Ctrl + Shift + B`; hold Ctrl and click.");
  assert.equal(adaptShortcutText(src, "win32"), "Press `Ctrl + P` or `Ctrl + Shift + B`; hold Ctrl and click.");
  assert.equal(adaptShortcutText("no shortcuts here", "darwin"), "no shortcuts here");
  assert.equal(adaptShortcutText(null as any, "darwin"), null);
});

test("the renderer detects the OS and uses contextual shortcut labels everywhere", () => {
  const app = readRendererSource();
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
  const welcomeCardModal = readFileSync(new URL("../electron/renderer/features/welcome-card-modal.ts", import.meta.url), "utf8");
  const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
  const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  assert.match(preload, /platform:\s*process\.platform/);
  assert.match(app, /api\.platform/);
  assert.match(app, /shortcutModifier\(APP_PLATFORM\)/);
  assert.match(welcomeCardModal, /formatShortcutSpaced\("Shift \+ B", platform\)/);
  assert.match(gitView, /gitShortcutLabel\("sync", platform\)/);
  assert.match(sidebarView, /reloadMenuItems\(state\.gitStatus, platform\)/);
  assert.match(app, /adaptShortcutText\(/);
  // No rendered UI string should mention the other OS's modifier.
  assert.doesNotMatch(app, /["'`]Ctrl\s*\/\s*Cmd/);
  assert.doesNotMatch(app, /["'`]⌘\/Ctrl/);
  // The bundled guide source keeps the neutral token; display adapts it per OS.
  assert.match(guide, /Ctrl\/Cmd/);
});
