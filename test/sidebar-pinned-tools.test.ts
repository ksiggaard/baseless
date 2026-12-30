import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
const sidebarFeature = readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

test("Home, Library, Media and Calendar are pinned as icon-only sidebar tools", () => {
  const content = /function renderSidebarContent\(\)\s*\{[\s\S]*?\n  \}/.exec(sidebarView)?.[0] ?? "";
  assert.ok(content, "found renderSidebarContent");
  assert.match(content, /renderSidebarPinnedTools\(\)/);
  assert.doesNotMatch(content, /sidebar-library-row/);
  assert.doesNotMatch(content, /sidebar-home-row/);
  const helper = /function renderSidebarPinnedTools\(\)[\s\S]*?\n  \}/.exec(sidebarView)?.[0] ?? "";
  assert.ok(helper, "found renderSidebarPinnedTools");
  for (const token of ["sidebar-pinned-tools", "sidebar-pinned-btn", "Home", "Library", "Media", "Calendar", "home", "library_books", "image", "calendar_month", "aria-label"]) {
    assert.ok(helper.includes(token), `pinned tools include ${token}`);
  }
  assert.doesNotMatch(helper, /item-label/, "pinned tools have no text labels");
  assert.match(css, /\.sidebar-pinned-tools\s*\{/);
  assert.match(css, /\.sidebar-pinned-btn\s*\{/);
  assert.match(css, /\.sidebar-pinned-btn\.active\s*\{/);
  assert.match(guide, /pinned[\s\S]{0,80}icon/i);
});

test("sidebar content context menu items carry icons", () => {
  const menu = /function renderSidebarMenu\(\)[\s\S]*?\n  \}/.exec(sidebarFeature)?.[0] ?? "";
  assert.ok(menu, "found renderSidebarMenu");
  assert.match(menu, /sidebar-menu-icon/);
  for (const icon of ["trash", "pencil", "eye-off", "link", "pin", "copy", "star", "window", "tab"]) {
    assert.ok(menu.includes(`"${icon}"`), `sidebar context menu uses ${icon}`);
  }
  assert.match(css, /\.sidebar-menu-item\s*\{[^}]*display:\s*flex/);
  assert.match(css, /\.sidebar-menu-icon\s*\{/);
  assert.match(css, /\.sidebar-menu-item\.danger\s+\.sidebar-menu-icon[^{]*\{/);
});
