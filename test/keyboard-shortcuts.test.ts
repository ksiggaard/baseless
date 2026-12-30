import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { keyboardShortcutGroups, filterKeyboardShortcuts } from "../electron/renderer/keyboard-shortcuts.js";
import { superMenuItems } from "../electron/renderer/super-menu.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const superMenuView = readFileSync(new URL("../electron/renderer/features/super-menu-view.ts", import.meta.url), "utf8");
const renderer = app + superMenuView;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");

test("keyboard shortcut groups cover navigation, editing, tables and zoom with OS labels", () => {
  const mac = keyboardShortcutGroups({ platform: "darwin", aiEnabled: true });
  const flat = mac.flatMap((g: any) => g.items);
  assert.ok(flat.some((it: any) => /Cmd\+N/.test(it.keys) && /New page/.test(it.label)));
  assert.ok(flat.some((it: any) => it.keys === "Backspace / Delete"));
  assert.ok(flat.some((it: any) => /Cmd\+Shift\+A/.test(it.keys) && /assistant/i.test(it.label)));
  const linux = keyboardShortcutGroups({ platform: "linux", aiEnabled: false });
  const flatLinux = linux.flatMap((g: any) => g.items);
  assert.ok(flatLinux.some((it: any) => /Ctrl\+N/.test(it.keys)));
  assert.ok(!flatLinux.some((it: any) => /assistant/i.test(it.label)));
});

test("keyboard shortcut search filters by keys and description", () => {
  const groups = keyboardShortcutGroups({ platform: "linux", aiEnabled: true });
  const filtered = filterKeyboardShortcuts(groups, "zoom in");
  assert.equal(filtered.length, 1);
  assert.match(filtered[0]!.items[0]!.label, /Zoom in/);
  const keySearch = filterKeyboardShortcuts(groups, "ctrl+shift+p");
  assert.ok(keySearch.some((g: any) => g.items.some((it: any) => /Super tool/.test(it.label))));
  assert.equal(filterKeyboardShortcuts(groups, "zzzz").length, 0);
});

test("Keyboard shortcuts is in the super tool menu and opens a searchable overlay", () => {
  const items = superMenuItems({ platform: "linux", aiEnabled: true });
  assert.ok(items.some((it: any) => it.id === "keyboard-shortcuts"));
  assert.match(renderer, /openKeyboardShortcuts\(/);
  assert.match(renderer, /class: "shortcuts-overlay"/);
  assert.match(renderer, /"keyboard-shortcuts": async \(\) => \{ openKeyboardShortcuts\(\); \}/);
  assert.match(css, /\.shortcuts-overlay/);
  assert.match(guide, /Keyboard shortcuts/);
});
