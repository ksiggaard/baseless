import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const superMenuView = readFileSync(new URL("../electron/renderer/features/super-menu-view.ts", import.meta.url), "utf8");
const renderer = app + superMenuView;
const settingsUpdates = readFileSync(new URL("../electron/renderer/features/settings-updates.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/01-getting-started.md", import.meta.url), "utf8");
const dts = readFileSync(new URL("../electron/renderer/super-menu.d.ts", import.meta.url), "utf8");
const adrPath = new URL("../docs/adr/0112-super-tool-menu.md", import.meta.url);
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("super menu UI wires fuzzy ranking, highlights, recents, navigation, fallback and accessibility", () => {
  assert.match(renderer, /import \{[^}]*rememberSuperAction[^}]*\} from "\.\.\/super-menu\.js"/);
  assert.match(renderer, /import \{[^}]*superMenuNavIndex[^}]*\} from "\.\.\/super-menu\.js"/);
  assert.match(renderer, /import \{[^}]*highlightSuperLabel[^}]*\} from "\.\.\/super-menu\.js"/);
  assert.match(renderer, /import \{[^}]*superMenuFallbackItems[^}]*\} from "\.\.\/super-menu\.js"/);
  assert.match(renderer, /import \{[^}]*recordSuperFrequency[^}]*\} from "\.\.\/super-menu\.js"/);
  assert.match(renderer, /import \{[^}]*selectionPageDraft[^}]*\} from "\.\.\/super-menu\.js"/);
  assert.match(renderer, /SUPER_RECENT_KEY\s*=\s*"baseless\.superRecent"/);
  assert.match(renderer, /SUPER_FREQUENCY_KEY\s*=\s*"baseless\.superFrequency"/);
  assert.match(renderer, /rememberSuperAction\(/);
  assert.match(renderer, /recordSuperFrequency\(/);
  assert.match(renderer, /highlightSuperLabel\(/);
  assert.match(renderer, /superMenuFallbackItems\(/);
  assert.match(renderer, /selectionPageDraft\(/);
  assert.match(renderer, /frequencies:\s*superMenu\.frequencies/);
  assert.match(renderer, /super-head/);
  assert.match(renderer, /super-head-badge/);
  assert.match(renderer, /displayWorkspaceName\(state\.meta, state\.root\)[\s\S]{0,400}super-head/);
  assert.match(renderer, /"Read-only"/);
  assert.match(renderer, /"aria-modal":\s*"true"/);
  assert.match(renderer, /setAttribute\("inert"/);
  assert.match(renderer, /removeAttribute\("inert"/);
  assert.match(renderer, /e\.key === "Tab"/);
  assert.match(renderer, /class: "super-status"/);
  assert.match(renderer, /"aria-live":\s*"polite"/);
  assert.match(renderer, /tabindex:\s*"-1"/);
  assert.match(renderer, /function openElementMaxWidthDialog\(/);
  assert.match(renderer, /openElementMaxWidthDialog\(/);
  assert.match(renderer, /state\.media\.selectedPath/);
  assert.match(renderer, /media-card selected|selected.*media-card|media-selected/);
  assert.match(renderer, /superMenuNavIndex\(/);
  assert.match(renderer, /updateSuperActive\(/);
  assert.match(renderer, /superMenu\.recents/);
  assert.match(renderer, /previousFocus/);
  assert.match(renderer, /role:\s*"combobox"/);
  assert.match(renderer, /"aria-activedescendant"/);
  assert.match(renderer, /super-crumb/);
  assert.match(renderer, /e\.key === "Backspace"[\s\S]{0,160}mode === "theme"/);

  const menuFn = /function currentSuperMenuItems\(\)[\s\S]*?\n(?:  )?\}/.exec(superMenuView)?.[0] ?? "";
  assert.match(menuFn, /readonly:\s*workspaceReadonly\(\)/);
  assert.match(menuFn, /locked:/);
  assert.match(menuFn, /selectedText:\s*selectedTextOutsideAi\(\)\.trim\(\)/);
  for (const opt of ["revisionActive", "propsPanelOpen", "libraryTab", "mediaView", "mediaOrphans", "mediaGitIgnored", "allowCoverImages", "hasRecentActions", "hasFrequencyStats", "mediaSelected"]) {
    assert.match(menuFn, new RegExp(`${opt}:`), `currentSuperMenuItems passes ${opt}`);
  }

  assert.match(renderer, /e\.key === "ArrowDown" \|\| e\.key === "ArrowUp"[\s\S]{0,500}previewSelectedSuperTheme\(\)/);
  assert.match(renderer, /ArrowRight[\s\S]{0,220}theme-change[\s\S]{0,220}openSuperMenu\("theme"\)/);

  const handlersBlock = /const SUPER_ACTION_HANDLERS(?:: [^=]+)? = \{[\s\S]*?\n(?:  )?\};/.exec(superMenuView)?.[0] ?? "";
  assert.ok(handlersBlock, "super action handlers live in a dispatch registry map");
  assert.match(renderer, /async function executeSuperAction\(it(?:: any)?\)[\s\S]*?SUPER_ACTION_HANDLERS[\s\S]*?\n(?:  )?\}/);
  assert.doesNotMatch(renderer, /async function executeSuperAction\(it(?:: any)?\)[\s\S]*?switch \(id\)/, "dispatch is registry-based, not a switch");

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
    "workspace-reveal", "workspace-backup", "optimize-database", "rebuild-search-index", "check-updates",
    "git-enable", "git-clone", "git-resolve-conflicts",
    "library-tab-pages", "library-tab-ai", "library-refresh", "library-search",
    "media-add", "media-refresh", "media-toggle-view", "media-show-orphans",
    "media-delete-orphans", "media-toggle-git",
    "calendar-today", "calendar-prev-month", "calendar-next-month", "calendar-sources", "calendar-goto-month",
    "element-icon", "element-cover", "element-remove-cover", "workspace-clean-assets", "page-pull-out-of-db",
    "db-templates", "db-create-extension", "db-merge-extension",
    "element-density-compact", "element-density-normal", "element-density-comfy",
    "element-font-sans", "element-font-serif", "element-font-mono",
    "db-row-limit-50", "db-row-limit-200", "db-row-limit-unlimited", "db-row-limit-custom",
    "db-view-tabs-left", "db-view-tabs-top", "db-toggle-page-counts", "db-toggle-all-pages-tab",
    "palette-clear-recents", "palette-reset-frequency",
    "media-selected-copy-path", "media-selected-download", "media-selected-remove-local",
    "media-selected-remove-s3", "media-selected-delete",
  ]) {
    assert.ok(handlersBlock.includes(`"${id}":`), `SUPER_ACTION_HANDLERS handles ${id}`);
  }
  assert.match(renderer, /openCalendarGotoDialog\(/);
  assert.match(renderer, /workspace-restore-backup/);
  assert.match(renderer, /api\.restoreWorkspaceBackup\?\./);
  assert.match(settingsUpdates, /async function checkForUpdatesNow\(/);
  assert.match(handlersBlock, /"optimize-database":[\s\S]*?api\.request\("optimize_database"/);
  assert.match(handlersBlock, /"rebuild-search-index":[\s\S]*?api\.request\("rebuild_search_index"/);
  assert.match(handlersBlock, /"optimize-database":[\s\S]*?saved_bytes/);
  assert.match(handlersBlock, /"rebuild-search-index":[\s\S]*?indexed/);

  assert.match(css, /\.super-item\.disabled/);
  assert.match(css, /\.super-item-icon/);
  assert.match(css, /\.super-crumb/);
  assert.match(css, /\.super-head/);
  assert.match(css, /\.super-head-badge/);
  assert.match(css, /\.super-status/);
  assert.match(css, /\.media-card\.selected, \.media-row\.selected/);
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
  const adr3Path = new URL("../docs/adr/0114-super-menu-polish-and-workspace-restore.md", import.meta.url);
  assert.ok(existsSync(adr3Path), "ADR 0114 exists");
  const adr3 = readFileSync(adr3Path, "utf8");
  assert.match(adr3, /restore/i);
  assert.match(adr3, /inert/i);
  assert.match(adrIndex, /0114-super-menu-polish-and-workspace-restore\.md/);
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
