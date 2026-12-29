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
  assert.match(app, /import \{[^}]*superMenuFallbackItems[^}]*\} from "\.\/super-menu\.js"/);
  assert.match(app, /import \{[^}]*recordSuperFrequency[^}]*\} from "\.\/super-menu\.js"/);
  assert.match(app, /import \{[^}]*selectionPageDraft[^}]*\} from "\.\/super-menu\.js"/);
  assert.match(app, /SUPER_RECENT_KEY\s*=\s*"baseless\.superRecent"/);
  assert.match(app, /SUPER_FREQUENCY_KEY\s*=\s*"baseless\.superFrequency"/);
  assert.match(app, /rememberSuperAction\(/);
  assert.match(app, /recordSuperFrequency\(/);
  assert.match(app, /highlightSuperLabel\(/);
  assert.match(app, /superMenuFallbackItems\(/);
  assert.match(app, /selectionPageDraft\(/);
  assert.match(app, /frequencies:\s*superMenu\.frequencies/);
  assert.match(app, /super-head/);
  assert.match(app, /super-head-badge/);
  assert.match(app, /displayWorkspaceName\(state\.meta, state\.root\)[\s\S]{0,400}super-head/);
  assert.match(app, /"Read-only"/);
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
  for (const opt of ["revisionActive", "propsPanelOpen", "libraryTab", "mediaView", "mediaOrphans", "mediaGitIgnored"]) {
    assert.match(menuFn, new RegExp(`${opt}:`), `currentSuperMenuItems passes ${opt}`);
  }

  assert.match(app, /e\.key === "ArrowDown" \|\| e\.key === "ArrowUp"[\s\S]{0,500}previewSelectedSuperTheme\(\)/);
  assert.match(app, /ArrowRight[\s\S]{0,220}theme-change[\s\S]{0,220}openSuperMenu\("theme"\)/);

  const handlersBlock = /const SUPER_ACTION_HANDLERS = \{[\s\S]*?\n\};/.exec(app)?.[0] ?? "";
  assert.ok(handlersBlock, "super action handlers live in a dispatch registry map");
  assert.match(app, /async function executeSuperAction\(it\)[\s\S]*?SUPER_ACTION_HANDLERS[\s\S]*?\n\}/);
  assert.doesNotMatch(app, /async function executeSuperAction\(it\)[\s\S]*?switch \(id\)/, "dispatch is registry-based, not a switch");

  for (const id of [
    "new-page", "new-database", "search-pages", "library", "media", "calendar", "toggle-sidebar",
    "undo-page", "redo-page", "element-rename", "element-duplicate", "element-favorite",
    "element-copy-link", "element-lock", "element-private", "element-delete",
    "settings-regional", "settings-themes", "settings-application", "settings-ai",
    "settings-maintenance", "settings-about", "search-selection", "ai-selection", "fallback-search",
    "fallback-ai", "page-from-selection",
    "element-history", "page-open-file", "page-toggle-full-width", "page-type-document", "page-type-slides",
    "element-properties-panel", "element-toggle-toc", "element-max-width",
    "db-import-data", "db-export-xlsx", "db-export-ods",
    "workspace-reveal", "workspace-backup", "check-updates",
    "git-enable", "git-clone", "git-resolve-conflicts",
    "library-tab-pages", "library-tab-ai", "library-refresh", "library-search",
    "media-add", "media-refresh", "media-toggle-view", "media-show-orphans",
    "media-delete-orphans", "media-toggle-git",
    "calendar-today", "calendar-prev-month", "calendar-next-month", "calendar-sources",
  ]) {
    assert.ok(handlersBlock.includes(`"${id}":`), `SUPER_ACTION_HANDLERS handles ${id}`);
  }
  assert.match(app, /async function checkForUpdatesNow\(/);

  assert.match(css, /\.super-item\.disabled/);
  assert.match(css, /\.super-item-icon/);
  assert.match(css, /\.super-crumb/);
  assert.match(css, /\.super-head/);
  assert.match(css, /\.super-head-badge/);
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
  assert.match(dts, /superMenuFallbackItems/);
  assert.match(dts, /recordSuperFrequency/);
  assert.match(dts, /selectionPageDraft/);
  assert.match(dts, /frequencies\?:/);
  assert.match(dts, /revisionActive\?:/);
  assert.match(dts, /propsPanelOpen\?:/);
  assert.match(dts, /mediaOrphans\?:/);
  assert.ok(existsSync(adrPath), "ADR 0112 exists");
  const adr2Path = new URL("../docs/adr/0113-super-menu-registry-and-context.md", import.meta.url);
  assert.ok(existsSync(adr2Path), "ADR 0113 exists");
  const adr2 = readFileSync(adr2Path, "utf8");
  assert.match(adr2, /registry/i);
  assert.match(adr2, /frequency/i);
  assert.match(adrIndex, /0113-super-menu-registry-and-context\.md/);
  const adr = readFileSync(adrPath, "utf8");
  assert.match(adr, /Super tool menu/i);
  assert.match(adr, /fuzzy/i);
  assert.match(adr, /recent/i);
  assert.match(adrIndex, /0112-super-tool-menu\.md/);
});
