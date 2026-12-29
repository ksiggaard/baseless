import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/01-getting-started.md", import.meta.url), "utf8");
const dts = readFileSync(new URL("../electron/renderer/super-menu.d.ts", import.meta.url), "utf8");
const adrPath = new URL("../docs/adr/0112-super-tool-menu.md", import.meta.url);
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("super menu UI wires fuzzy ranking, highlights, recents, navigation, fallback and accessibility", () => {
  assert.match(app, /import \{[^}]*rememberSuperAction[^}]*\} from "\.\/super-menu\.js"/);
  assert.match(app, /import \{[^}]*superMenuNavIndex[^}]*\} from "\.\/super-menu\.js"/);
  assert.match(app, /import \{[^}]*highlightSuperLabel[^}]*\} from "\.\/super-menu\.js"/);
  assert.match(app, /import \{[^}]*superMenuFallbackItem[^}]*\} from "\.\/super-menu\.js"/);
  assert.match(app, /SUPER_RECENT_KEY\s*=\s*"baseless\.superRecent"/);
  assert.match(app, /rememberSuperAction\(/);
  assert.match(app, /highlightSuperLabel\(/);
  assert.match(app, /superMenuFallbackItem\(/);
  assert.match(app, /superMenuNavIndex\(/);
  assert.match(app, /updateSuperActive\(/);
  assert.match(app, /superMenu\.recents/);
  assert.match(app, /previousFocus/);
  assert.match(app, /role:\s*"combobox"/);
  assert.match(app, /"aria-activedescendant"/);
  assert.match(app, /super-crumb/);
  assert.match(app, /e\.key === "Backspace"[\s\S]{0,160}mode === "theme"/);

  const menuFn = /function currentSuperMenuItems\(\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(menuFn, /readonly:\s*workspaceReadonly\(\)/);
  assert.match(menuFn, /locked:/);
  assert.match(menuFn, /selectedText:\s*selectedTextOutsideAi\(\)\.trim\(\)/);

  assert.match(app, /e\.key === "ArrowDown" \|\| e\.key === "ArrowUp"[\s\S]{0,500}previewSelectedSuperTheme\(\)/);
  assert.match(app, /ArrowRight[\s\S]{0,220}theme-change[\s\S]{0,220}openSuperMenu\("theme"\)/);

  for (const id of [
    "new-page", "new-database", "search-pages", "library", "media", "calendar", "toggle-sidebar",
    "undo-page", "redo-page", "element-rename", "element-duplicate", "element-favorite",
    "element-copy-link", "element-lock", "element-private", "element-delete",
    "settings-regional", "settings-themes", "settings-application", "settings-ai",
    "settings-maintenance", "settings-about", "search-selection", "ai-selection", "fallback-search",
  ]) {
    assert.ok(app.includes(`case "${id}"`), `executeSuperAction handles ${id}`);
  }

  assert.match(css, /\.super-item\.disabled/);
  assert.match(css, /\.super-item-icon/);
  assert.match(css, /\.super-crumb/);
});

test("guide, typings and ADR document the expanded super tool menu", () => {
  assert.match(guide, /Super tool menu/);
  assert.match(guide, /fuzzy/i);
  assert.match(guide, /Recent/i);
  assert.match(guide, /Home|End|PageUp|PageDown/i);
  assert.match(guide, /read-only|locked/i);
  assert.match(dts, /icon\??:\s*string/);
  assert.match(dts, /disabled\??:\s*boolean/);
  assert.match(dts, /reason\??:\s*string/);
  assert.match(dts, /rememberSuperAction/);
  assert.match(dts, /superMenuNavIndex/);
  assert.match(dts, /highlightSuperLabel/);
  assert.match(dts, /superMenuFallbackItem/);
  assert.ok(existsSync(adrPath), "ADR 0112 exists");
  const adr = readFileSync(adrPath, "utf8");
  assert.match(adr, /Super tool menu/i);
  assert.match(adr, /fuzzy/i);
  assert.match(adr, /recent/i);
  assert.match(adrIndex, /0112-super-tool-menu\.md/);
});
