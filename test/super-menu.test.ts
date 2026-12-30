import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  superMenuItems,
  themeMenuItems,
  filterSuperMenuItems,
  moveSuperSelection,
  isSuperMenuShortcut,
  rememberSuperAction,
  superMenuNavIndex,
  highlightSuperLabel,
  superMenuFallbackItem,
  superMenuFallbackItems,
  recordSuperFrequency,
  selectionPageDraft,
} from "../electron/renderer/super-menu.js";
import { readRendererSource } from "./renderer-source.ts";

test("super menu offers context-aware actions for database and page views", () => {
  const db = superMenuItems({
    selection: { kind: "database", id: "TBL-1", data: { name: "Tasks" } },
    gitStatus: { repo: true, branch: "main" },
    aiEnabled: true,
    aiConfigured: true,
    platform: "linux",
  });
  const ids = db.map((x: any) => x.id);
  for (const id of ["db-add-row", "ai-open", "ai-new-chat", "ai-summarize", "theme-change", "zoom-in", "zoom-out", "zoom-reset", "reload", "switch-workspace", "settings", "pull-article", "git-sync", "git-pull", "git-push", "git-switch-branch", "git-new-branch", "git-merge-branch", "git-close-branch"]) {
    assert.ok(ids.includes(id), `database menu should include ${id}`);
  }
  assert.match(db.find((x: any) => x.id === "db-add-row")!.label, /Tasks/);
  assert.equal(db.find((x: any) => x.id === "zoom-in")!.shortcut, "Ctrl+=");
  assert.equal(db.find((x: any) => x.id === "git-push")!.shortcut, "Ctrl+Shift+U");
  assert.equal(db.find((x: any) => x.id === "ai-open")!.shortcut, "Ctrl+Shift+A");
  assert.equal(db.find((x: any) => x.id === "ai-new-chat")!.shortcut, "Ctrl+Shift+N");

  const page = superMenuItems({
    selection: { kind: "page", id: "DOC-1", data: { title: "Home" } },
    gitStatus: { repo: false },
    aiEnabled: true,
    aiConfigured: true,
    platform: "darwin",
  });
  const pageIds = page.map((x: any) => x.id);
  assert.ok(pageIds.includes("page-add-to-db"));
  assert.ok(pageIds.includes("page-open-new-tab"));
  assert.match(page.find((x: any) => x.id === "page-add-to-db")!.label, /Home/);
  assert.equal(page.find((x: any) => x.id === "zoom-in")!.shortcut, "Cmd+=");
  assert.equal(page.find((x: any) => x.id === "ai-open")!.shortcut, "Cmd+Shift+A");
  assert.equal(page.find((x: any) => x.id === "ai-new-chat")!.shortcut, "Cmd+Shift+N");
  assert.ok(!pageIds.includes("git-sync"), "no git actions without a repo");
  assert.ok(!pageIds.includes("git-new-branch"), "no branch actions without a repo");
  assert.ok(!pageIds.includes("db-add-row"));
  const localGit = superMenuItems({ selection: { kind: "welcome" }, gitStatus: { repo: true, remoteUrl: "", branch: "main" }, platform: "linux" }).map((x: any) => x.id);
  assert.ok(localGit.includes("git-new-branch"), "local Git still gets branch tooling");
  assert.ok(!localGit.includes("git-sync") && !localGit.includes("git-pull") && !localGit.includes("git-push"), "local-only Git has no remote sync actions");
});

test("super menu groups zoom actions under Appearance with the theme picker", () => {
  const items = superMenuItems({ selection: { kind: "welcome" }, platform: "linux" });
  for (const id of ["theme-change", "zoom-in", "zoom-out", "zoom-reset"]) {
    assert.equal(items.find((x: any) => x.id === id)!.group, "Appearance", `${id} is in Appearance`);
  }
});

test("super menu reflects AI on/off state and settings shortcut", () => {
  const off = superMenuItems({ selection: { kind: "welcome" }, gitStatus: null, aiEnabled: false, aiConfigured: false, platform: "linux" });
  const offIds = off.map((x: any) => x.id);
  assert.ok(offIds.includes("ai-enable"));
  assert.ok(!offIds.includes("ai-open"));
  assert.ok(!offIds.includes("ai-summarize"));
  const on = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Page" } }, gitStatus: null, aiEnabled: true, aiConfigured: false, platform: "linux" });
  assert.ok(on.some((x: any) => x.id === "ai-open"));
  assert.ok(on.some((x: any) => x.id === "ai-summarize"));
});

test("theme palette items and search filter/selection helpers work", () => {
  const themes = themeMenuItems(
    [{ id: "baseless", name: "Baseless", dark: true }, { id: "solarized", name: "Solarized", dark: false }],
    "baseless",
  );
  assert.equal(themes[0]!.id, "theme:baseless");
  assert.equal(themes[0]!.active, true);
  assert.equal(themes[1]!.group, "Light");
  const items = [
    { id: "a", label: "Reload workspace", group: "Workspace", keywords: ["refresh"], hint: "", shortcut: "" },
    { id: "b", label: "Open Settings", group: "Workspace", keywords: ["preferences"], hint: "", shortcut: "" },
    { id: "c", label: "Zoom in", group: "View", keywords: ["bigger"], hint: "", shortcut: "" },
  ];
  assert.deepEqual(filterSuperMenuItems(items, "reload").map((x: any) => x.id), ["a"]);
  assert.deepEqual(filterSuperMenuItems(items, "pref").map((x: any) => x.id), ["b"]);
  assert.deepEqual(filterSuperMenuItems(items, "bigger").map((x: any) => x.id), ["c"]);
  assert.deepEqual(filterSuperMenuItems(items, "work set").map((x: any) => x.id), ["b"]);
  assert.equal(moveSuperSelection(0, 1, 3), 1);
  assert.equal(moveSuperSelection(2, 1, 3), 0);
  assert.equal(moveSuperSelection(0, -1, 3), 2);
  assert.equal(moveSuperSelection(0, 1, 0), -1);
});

test("Ctrl/Cmd+Shift+P opens the super tool menu and is wired in the app and guide", () => {
  const ev = (key: string, mods: any = {}) => ({ key, ctrlKey: true, shiftKey: true, altKey: false, ...mods });
  assert.equal(isSuperMenuShortcut(ev("P")), true);
  assert.equal(isSuperMenuShortcut(ev("p")), true);
  assert.equal(isSuperMenuShortcut(ev("p", { ctrlKey: false, metaKey: true })), true);
  assert.equal(isSuperMenuShortcut(ev("p", { shiftKey: false })), false);
  assert.equal(isSuperMenuShortcut(ev("p", { altKey: true })), false);
  assert.equal(isSuperMenuShortcut(ev("x")), false);
  assert.equal(isSuperMenuShortcut(null), false);
  const app = readRendererSource();
  const superMenuView = readFileSync(new URL("../electron/renderer/features/super-menu-view.ts", import.meta.url), "utf8");
  const renderer = app + superMenuView;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/01-getting-started.md", import.meta.url), "utf8");
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  assert.match(renderer, /openSuperMenu/);
  assert.match(renderer, /renderSuperMenu/);
  assert.match(renderer, /super-overlay/);
  assert.match(renderer, /page-add-to-db/);
  assert.match(css, /\.super-overlay\s*\{/);
  assert.match(guide, /Super tool menu/);
  assert.match(preload, /zoom: \(action\)/);
  assert.match(main, /zoom:action/);
  assert.match(renderer, /api\.zoom\?\.\("in"\)/);
});

test("super menu search is fuzzy, ranked, searches shortcuts and reports match positions", () => {
  const items = [
    { id: "settings", label: "Open Settings", group: "Workspace", keywords: ["preferences"], hint: "", shortcut: "" },
    { id: "reload", label: "Reload workspace", group: "Workspace", keywords: ["refresh"], hint: "", shortcut: "" },
    { id: "push", label: "Push to Git", group: "Git", keywords: ["git", "push"], hint: "", shortcut: "Ctrl+Shift+U" },
    { id: "pull", label: "Pull from Git", group: "Git", keywords: ["git", "pull"], hint: "", shortcut: "Ctrl+Shift+L" },
    { id: "new-page", label: "New page", group: "Create", keywords: ["create"], hint: "", shortcut: "" },
    { id: "homepage", label: "Homepage", group: "Go", keywords: [], hint: "", shortcut: "" },
  ];
  assert.deepEqual(filterSuperMenuItems(items, "setings").map((x: any) => x.id), ["settings"], "typo still finds Open Settings");
  assert.deepEqual(filterSuperMenuItems(items, "psh").map((x: any) => x.id), ["push"], "subsequence matches Push to Git");
  assert.deepEqual(filterSuperMenuItems(items, "ctrl+shift+u").map((x: any) => x.id), ["push"], "shortcut text is searchable");
  assert.deepEqual(filterSuperMenuItems(items, "pref").map((x: any) => x.id), ["settings"], "keywords still match");
  assert.deepEqual(filterSuperMenuItems(items, "page").map((x: any) => x.id), ["new-page", "homepage"], "word-start matches rank above buried substrings");
  assert.equal(filterSuperMenuItems(items, "zzzz").length, 0);

  const fuzzy = filterSuperMenuItems(items, "setings")[0] as any;
  assert.ok(Array.isArray(fuzzy.matchPositions) && fuzzy.matchPositions.length > 0, "filtered item carries label match positions");
  assert.deepEqual(highlightSuperLabel("Open Settings", [5, 6, 7, 8, 9, 10, 11, 12]), [
    { text: "Open ", match: false },
    { text: "Settings", match: true },
  ]);
  assert.deepEqual(highlightSuperLabel("Reload", []), [{ text: "Reload", match: false }]);
});

test("super menu recents float to the top when browsing and break ties when searching", () => {
  const items = [
    { id: "push", label: "Push to Git", group: "Git", keywords: ["git"], hint: "", shortcut: "" },
    { id: "pull", label: "Pull from Git", group: "Git", keywords: ["git"], hint: "", shortcut: "" },
    { id: "settings", label: "Open Settings", group: "Workspace", keywords: ["prefs"], hint: "", shortcut: "" },
  ];
  const browsing = filterSuperMenuItems(items, "", { recentIds: ["pull", "settings"] });
  assert.deepEqual(browsing.map((x: any) => x.id).slice(0, 2), ["pull", "settings"]);
  assert.equal(browsing[0]!.group, "Recent", "recent items form a Recent section");
  assert.equal(browsing[1]!.group, "Recent");
  assert.equal(browsing[2]!.id, "push");

  const searched = filterSuperMenuItems(items, "git", { recentIds: ["pull"] });
  assert.deepEqual(searched.map((x: any) => x.id), ["pull", "push"], "recent item wins a score tie");
  assert.equal(searched[0]!.group, "Git", "search keeps real group labels");

  assert.deepEqual(rememberSuperAction(["a", "b"], "b"), ["b", "a"]);
  assert.deepEqual(rememberSuperAction(["a", "b"], "c", 2), ["c", "a"]);
  assert.deepEqual(rememberSuperAction(["a"], ""), ["a"]);
  assert.deepEqual(rememberSuperAction([], ""), []);
});

test("super menu keyboard navigation handles Home/End/PageUp/PageDown and Ctrl+N/P", () => {
  assert.equal(superMenuNavIndex("ArrowDown", 2, 5), 3);
  assert.equal(superMenuNavIndex("ArrowUp", 0, 5), 4);
  assert.equal(superMenuNavIndex("Home", 3, 5), 0);
  assert.equal(superMenuNavIndex("End", 1, 5), 4);
  assert.equal(superMenuNavIndex("PageDown", 0, 12), 5);
  assert.equal(superMenuNavIndex("PageUp", 7, 12), 2);
  assert.equal(superMenuNavIndex("n", 1, 5, { ctrlKey: true }), 2);
  assert.equal(superMenuNavIndex("p", 1, 5, { ctrlKey: true }), 0);
  assert.equal(superMenuNavIndex("x", 1, 5), null);
  assert.equal(superMenuNavIndex("Home", 0, 0), -1);
});

test("superMenuFallbackItem offers a page search when nothing matches", () => {
  assert.equal(superMenuFallbackItem(""), null);
  assert.equal(superMenuFallbackItem("   "), null);
  const fb = superMenuFallbackItem("  quarterly report  ") as any;
  assert.equal(fb.id, "fallback-search");
  assert.equal(fb.group, "Search");
  assert.match(fb.label, /quarterly report/);
  assert.match(fb.hint, /pages and databases/i);
});

test("super menu exposes expanded everyday navigation, view, workspace and settings actions", () => {
  const welcome = superMenuItems({ selection: { kind: "welcome" }, gitStatus: { repo: true, branch: "main" }, aiEnabled: true, aiConfigured: true, platform: "linux" });
  const ids = welcome.map((x: any) => x.id);
  for (const id of [
    "new-page", "new-database", "search-pages", "library", "media", "calendar", "toggle-sidebar",
    "settings-regional", "settings-themes", "settings-application", "settings-ai", "settings-maintenance", "settings-about",
  ]) {
    assert.ok(ids.includes(id), `welcome menu should include ${id}`);
  }
  const page = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Home", favorite: false } }, gitStatus: { repo: true, branch: "main" }, platform: "linux" });
  const pageIds = page.map((x: any) => x.id);
  for (const id of ["undo-page", "redo-page", "element-rename", "element-duplicate", "element-favorite", "element-copy-link", "element-lock", "element-private", "element-delete", "page-export-pdf"]) {
    assert.ok(pageIds.includes(id), `page menu should include ${id}`);
  }
  assert.match(page.find((x: any) => x.id === "element-favorite")!.label, /favorite/i);
  const fav = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Home", favorite: true } }, platform: "linux" });
  assert.match(fav.find((x: any) => x.id === "element-favorite")!.label, /remove|unfavorite/i);
  assert.ok(page.every((x: any) => typeof x.icon === "string"), "actions carry an icon name");
});

test("super menu disables unavailable actions with a reason for read-only and locked items", () => {
  const ro = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Home" } }, platform: "linux", readonly: true });
  for (const id of ["element-rename", "element-duplicate", "element-delete", "page-add-to-db", "undo-page", "new-page"]) {
    const it = ro.find((x: any) => x.id === id);
    assert.ok(it, `readonly menu still shows ${id}`);
    assert.equal(it.disabled, true, `${id} disabled in read-only workspace`);
    assert.match(it.reason || "", /read-only/i);
  }
  const copy = ro.find((x: any) => x.id === "element-copy-link")!;
  assert.equal(copy.disabled, false, "copy link still works read-only");
  const exportPdf = ro.find((x: any) => x.id === "page-export-pdf")!;
  assert.equal(exportPdf.disabled, false, "PDF export still works read-only");

  const locked = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Home" } }, platform: "linux", locked: true });
  for (const id of ["element-delete", "page-add-to-db", "undo-page"]) {
    const it = locked.find((x: any) => x.id === id)!;
    assert.equal(it.disabled, true, `${id} disabled on a locked page`);
    assert.match(it.reason || "", /locked/i);
  }
  const dbLocked = superMenuItems({ selection: { kind: "database", id: "T1", data: { name: "Tasks" } }, platform: "linux", locked: true });
  const addRow = dbLocked.find((x: any) => x.id === "db-add-row")!;
  assert.equal(addRow.disabled, true);
  assert.match(addRow.reason || "", /locked/i);
});

test("super menu offers selection actions when text is selected", () => {
  const page = { kind: "page", id: "P1", data: { title: "Home" } };
  const withText = superMenuItems({ selection: page, platform: "linux", selectedText: "quarterly budget", aiEnabled: true, aiConfigured: true });
  const search = withText.find((x: any) => x.id === "search-selection");
  assert.ok(search);
  assert.match(search.label, /quarterly budget/);
  assert.ok(withText.some((x: any) => x.id === "ai-selection"));
  const noText = superMenuItems({ selection: page, platform: "linux", selectedText: "" });
  assert.ok(!noText.some((x: any) => x.id === "search-selection"));
});


test("super menu expands systematic search aliases", () => {
  const items = [
    { id: "settings", label: "Open Settings", group: "Workspace", keywords: ["settings"], hint: "", shortcut: "" },
    { id: "theme", label: "Change theme", group: "Appearance", keywords: ["color"], hint: "", shortcut: "" },
    { id: "delete", label: "Delete page", group: "Context", keywords: ["delete"], hint: "", shortcut: "" },
  ];
  assert.deepEqual(filterSuperMenuItems(items, "prefs").map((x: any) => x.id), ["settings"]);
  assert.deepEqual(filterSuperMenuItems(items, "colour").map((x: any) => x.id), ["theme"]);
  assert.deepEqual(filterSuperMenuItems(items, "trash").map((x: any) => x.id), ["delete"]);
});

test("super menu frequency boosts search ranking and orders items within a group while browsing", () => {
  const items = [
    { id: "a", label: "Open alpha", group: "Go", keywords: [], hint: "", shortcut: "" },
    { id: "b", label: "Open beta", group: "Go", keywords: [], hint: "", shortcut: "" },
    { id: "c", label: "Open gamma", group: "Go", keywords: [], hint: "", shortcut: "" },
  ];
  assert.deepEqual(filterSuperMenuItems(items, "", { frequencies: { c: 5, a: 1 } }).map((x: any) => x.id), ["c", "a", "b"]);
  assert.deepEqual(filterSuperMenuItems(items, "open", { frequencies: { c: 5 } }).map((x: any) => x.id), ["c", "a", "b"]);
  assert.deepEqual(recordSuperFrequency({ a: 1 }, "a"), { a: 2 });
  assert.deepEqual(recordSuperFrequency({ a: 3 }, "b", 1), { a: 3 });
  assert.deepEqual(recordSuperFrequency({ a: 3 }, "a", 1), { a: 4 });
  assert.deepEqual(recordSuperFrequency(null, ""), {});
});

test("superMenuFallbackItems adds an AI fallback when AI is enabled", () => {
  const both = superMenuFallbackItems("quarterly report", { aiEnabled: true, aiConfigured: true });
  assert.deepEqual(both.map((x: any) => x.id), ["fallback-search", "fallback-ai"]);
  assert.match(both[1]!.label, /quarterly report/);
  const noAi = superMenuFallbackItems("x", { aiEnabled: false });
  assert.deepEqual(noAi.map((x: any) => x.id), ["fallback-search"]);
  const unconfigured = superMenuFallbackItems("x", { aiEnabled: true, aiConfigured: false });
  assert.equal(unconfigured[1]!.disabled, true);
  assert.match(unconfigured[1]!.reason || "", /setup/i);
  assert.deepEqual(superMenuFallbackItems(""), []);
});

test("selectionPageDraft derives a page title and markdown body from selected text", () => {
  assert.deepEqual(selectionPageDraft("  # Quarterly budget\n\nNumbers here  "), {
    title: "Quarterly budget",
    markdown: "# Quarterly budget\n\nNumbers here",
  });
  assert.equal(selectionPageDraft("   "), null);
});

test("super menu exposes remaining page/database view, history, export and workspace actions", () => {
  const page = superMenuItems({
    selection: { kind: "page", id: "P1", data: { title: "Home", path: "P1.md", properties: { full_width: true, toc: false, max_width: 1200, page_type: "slides" } } },
    gitStatus: { repo: true, branch: "main", conflicts: ["docs/P1.md"] },
    platform: "linux",
    propsPanelOpen: true,
  });
  const ids = page.map((x: any) => x.id);
  for (const id of [
    "element-history", "page-open-file", "page-toggle-full-width", "page-type-document", "page-type-slides",
    "element-properties-panel", "element-toggle-toc", "element-max-width", "git-resolve-conflicts",
  ]) {
    assert.ok(ids.includes(id), `page menu should include ${id}`);
  }
  assert.match(page.find((x: any) => x.id === "element-history")!.label, /Revision history/);
  const revisionActive = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Home" } }, gitStatus: { repo: true }, platform: "linux", revisionActive: true });
  assert.match(revisionActive.find((x: any) => x.id === "element-history")!.label, /Exit revision history/);
  assert.match(page.find((x: any) => x.id === "element-properties-panel")!.label, /Hide properties panel/);
  assert.match(page.find((x: any) => x.id === "element-toggle-toc")!.label, /Show table of contents/);
  assert.match(page.find((x: any) => x.id === "element-max-width")!.label, /1200/);
  assert.match(page.find((x: any) => x.id === "page-toggle-full-width")!.label, /turn off/i);
  assert.equal(page.find((x: any) => x.id === "page-type-slides")!.active, true);

  const database = superMenuItems({ selection: { kind: "database", id: "T1", data: { name: "Tasks", view: { toc: true } } }, platform: "linux" });
  const dbIds = database.map((x: any) => x.id);
  for (const id of ["db-import-data", "db-export-xlsx", "db-export-ods", "element-toggle-toc", "element-max-width", "element-properties-panel"]) {
    assert.ok(dbIds.includes(id), `database menu should include ${id}`);
  }
  assert.match(database.find((x: any) => x.id === "element-toggle-toc")!.label, /Hide table of contents/);

  const workspace = superMenuItems({ selection: { kind: "welcome" }, gitStatus: { repo: false }, platform: "linux" });
  const wsIds = workspace.map((x: any) => x.id);
  for (const id of ["workspace-reveal", "workspace-backup", "workspace-restore-backup", "check-updates", "git-enable", "git-clone"]) {
    assert.ok(wsIds.includes(id), `workspace menu should include ${id}`);
  }
  const ro = superMenuItems({ selection: { kind: "database", id: "T1", data: { name: "Tasks" } }, platform: "linux", readonly: true });
  for (const id of ["db-import-data", "page-toggle-full-width"]) {
    const it = ro.find((x: any) => x.id === id);
    if (it) assert.equal(it.disabled, true, `${id} disabled when read-only`);
  }
  assert.equal(ro.find((x: any) => x.id === "db-export-xlsx")!.disabled, false);
  assert.equal(ro.find((x: any) => x.id === "workspace-backup")!.disabled, false);
});

test("super menu offers context actions for Library, Media and Calendar views", () => {
  const library = superMenuItems({ selection: { kind: "library" }, aiEnabled: true, aiConfigured: true, platform: "linux" });
  const libIds = library.map((x: any) => x.id);
  for (const id of ["library-tab-pages", "library-tab-ai", "library-refresh", "library-search"]) {
    assert.ok(libIds.includes(id), `library menu should include ${id}`);
  }
  const libAiTab = superMenuItems({ selection: { kind: "library" }, aiEnabled: true, platform: "linux", libraryTab: "ai" });
  assert.equal(libAiTab.find((x: any) => x.id === "library-tab-ai")!.active, true);

  const media = superMenuItems({ selection: { kind: "media" }, platform: "linux", mediaOrphans: 2, mediaView: "cards", mediaGitIgnored: false });
  const mediaIds = media.map((x: any) => x.id);
  for (const id of ["media-add", "media-refresh", "media-toggle-view", "media-show-orphans", "media-delete-orphans", "media-toggle-git"]) {
    assert.ok(mediaIds.includes(id), `media menu should include ${id}`);
  }
  assert.match(media.find((x: any) => x.id === "media-toggle-view")!.label, /list/i);
  assert.match(media.find((x: any) => x.id === "media-toggle-git")!.label, /out of git/i);
  assert.equal(media.find((x: any) => x.id === "media-delete-orphans")!.disabled, false);

  const noOrphans = superMenuItems({ selection: { kind: "media" }, platform: "linux", mediaOrphans: 0 });
  const deleteOrphans = noOrphans.find((x: any) => x.id === "media-delete-orphans")!;
  assert.equal(deleteOrphans.disabled, true);
  assert.match(deleteOrphans.reason || "", /orphan/i);

  const roMedia = superMenuItems({ selection: { kind: "media" }, platform: "linux", readonly: true, mediaOrphans: 1 });
  assert.equal(roMedia.find((x: any) => x.id === "media-add")!.disabled, true);
  assert.match(roMedia.find((x: any) => x.id === "media-add")!.reason || "", /read-only/i);
  assert.equal(roMedia.find((x: any) => x.id === "media-refresh")!.disabled, false);

  const calendar = superMenuItems({ selection: { kind: "calendar" }, platform: "linux" });
  const calIds = calendar.map((x: any) => x.id);
  for (const id of ["calendar-today", "calendar-prev-month", "calendar-next-month", "calendar-sources"]) {
    assert.ok(calIds.includes(id), `calendar menu should include ${id}`);
  }
});

test("selection actions include creating a page from selected text", () => {
  const page = { kind: "page", id: "P1", data: { title: "Home" } };
  const items = superMenuItems({ selection: page, platform: "linux", selectedText: "quarterly budget" });
  const create = items.find((x: any) => x.id === "page-from-selection");
  assert.ok(create);
  assert.match(create.label, /page/i);
  assert.equal((create as any).query, "quarterly budget");
});

test("super menu covers remaining page/database menu actions", () => {
  const page = superMenuItems({
    selection: {
      kind: "page", id: "P1",
      data: {
        title: "Home", path: "P1.md", row: { row_id: "R1" },
        properties: { cover: "assets/ab/pic.png", full_width: true, toc: false, max_width: 1200, page_type: "slides", density: "compact", font: "serif" },
      },
    },
    platform: "linux",
  });
  const ids = page.map((x: any) => x.id);
  for (const id of [
    "element-icon", "element-cover", "element-remove-cover", "workspace-clean-assets", "page-pull-out-of-db",
    "element-density-compact", "element-density-normal", "element-density-comfy",
    "element-font-sans", "element-font-serif", "element-font-mono",
  ]) {
    assert.ok(ids.includes(id), `page menu should include ${id}`);
  }
  assert.match(page.find((x: any) => x.id === "element-cover")!.label, /Change cover/);
  assert.equal(page.find((x: any) => x.id === "element-density-compact")!.active, true);
  assert.equal(page.find((x: any) => x.id === "element-font-serif")!.active, true);
  const noCover = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Home" } }, platform: "linux" });
  assert.match(noCover.find((x: any) => x.id === "element-cover")!.label, /Add cover/);
  assert.ok(!noCover.some((x: any) => x.id === "element-remove-cover"));
  const coversOff = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Home", properties: { cover: "assets/a.png" } } }, platform: "linux", allowCoverImages: false });
  assert.ok(!coversOff.some((x: any) => x.id === "element-cover"));
  const ro = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Home", row: { row_id: "R1" } } }, platform: "linux", readonly: true });
  assert.equal(ro.find((x: any) => x.id === "page-pull-out-of-db")!.disabled, true);
  assert.equal(ro.find((x: any) => x.id === "element-density-compact")!.disabled, true);

  const database = superMenuItems({
    selection: { kind: "database", id: "T1", data: { name: "Tasks", view: { toc: true, density: "normal", font: "sans", row_limit: 50 }, hide_all_rows: false, show_view_counts: true, view_tabs_position: "top" } },
    platform: "linux",
  });
  const dbIds = database.map((x: any) => x.id);
  for (const id of [
    "db-templates", "db-create-extension", "db-row-limit-50", "db-row-limit-200", "db-row-limit-unlimited", "db-row-limit-custom",
    "db-view-tabs-left", "db-view-tabs-top", "db-toggle-page-counts", "db-toggle-all-pages-tab",
  ]) {
    assert.ok(dbIds.includes(id), `database menu should include ${id}`);
  }
  assert.equal(database.find((x: any) => x.id === "db-row-limit-50")!.active, true);
  assert.equal(database.find((x: any) => x.id === "db-view-tabs-top")!.active, true);
  assert.match(database.find((x: any) => x.id === "db-toggle-page-counts")!.label, /Hide page counts/);
  assert.match(database.find((x: any) => x.id === "db-toggle-all-pages-tab")!.label, /Hide “All pages” tab/);
  const ext = superMenuItems({ selection: { kind: "database", id: "T2", data: { name: "Ext", source_table_id: "T1", view: { row_limit: 75 }, hide_all_rows: true, show_view_counts: false, view_tabs_position: "left" } }, platform: "linux" });
  assert.ok(ext.some((x: any) => x.id === "db-merge-extension"));
  assert.ok(!ext.some((x: any) => x.id === "db-create-extension"));
  assert.match(ext.find((x: any) => x.id === "db-row-limit-custom")!.label, /Custom \(75\)/);
  assert.match(ext.find((x: any) => x.id === "db-toggle-page-counts")!.label, /Show page counts/);
  assert.match(ext.find((x: any) => x.id === "db-toggle-all-pages-tab")!.label, /Show “All pages” tab/);
  assert.equal(ext.find((x: any) => x.id === "db-view-tabs-left")!.active, true);
});

test("super menu offers palette maintenance and calendar go-to actions", () => {
  const stats = superMenuItems({ selection: { kind: "welcome" }, platform: "linux", hasRecentActions: true, hasFrequencyStats: true });
  assert.ok(stats.some((x: any) => x.id === "palette-clear-recents"));
  assert.ok(stats.some((x: any) => x.id === "palette-reset-frequency"));
  const none = superMenuItems({ selection: { kind: "welcome" }, platform: "linux" });
  assert.ok(!none.some((x: any) => x.id === "palette-clear-recents"));
  assert.ok(!none.some((x: any) => x.id === "palette-reset-frequency"));
  const cal = superMenuItems({ selection: { kind: "calendar" }, platform: "linux" });
  assert.ok(cal.some((x: any) => x.id === "calendar-goto-month"));
});

test("super menu offers database optimize and search index rebuild actions in workspace tools", () => {
  const items = superMenuItems({ selection: { kind: "welcome" }, platform: "linux", readonly: true });
  const optimize = items.find((x: any) => x.id === "optimize-database");
  const rebuild = items.find((x: any) => x.id === "rebuild-search-index");
  assert.ok(optimize, "welcome menu includes optimize-database");
  assert.ok(rebuild, "welcome menu includes rebuild-search-index");
  assert.equal(optimize!.group, "Workspace");
  assert.equal(rebuild!.group, "Workspace");
  assert.match(optimize!.label, /Optimize database/i);
  assert.match(rebuild!.label, /Rebuild search index/i);
  assert.equal(optimize!.disabled, false, "local cache maintenance is allowed in read-only workspaces");
  assert.equal(rebuild!.disabled, false, "local cache maintenance is allowed in read-only workspaces");
  assert.match(optimize!.hint, /compact|planner|statistics|local/i);
  assert.match(rebuild!.hint, /search|index|reread|re-read/i);
  assert.deepEqual(filterSuperMenuItems(items, "optimize").map((x: any) => x.id), ["optimize-database"]);
  assert.deepEqual(filterSuperMenuItems(items, "rebuild index").map((x: any) => x.id), ["rebuild-search-index"]);
  const page = superMenuItems({ selection: { kind: "page", id: "P1", data: { title: "Home" } }, platform: "linux" });
  assert.ok(page.some((x: any) => x.id === "optimize-database"));
  assert.ok(page.some((x: any) => x.id === "rebuild-search-index"));
});

test("super menu exposes per-item Media actions for the selected media file", () => {
  const base = { selection: { kind: "media" }, platform: "linux" };
  const selected = { path: "assets/ab/pic.png", name: "pic.png", orphan: true, remote: true, local: true };
  const withSel = superMenuItems({ ...base, mediaSelected: selected });
  const ids = withSel.map((x: any) => x.id);
  for (const id of ["media-selected-copy-path", "media-selected-remove-local", "media-selected-remove-s3", "media-selected-delete"]) {
    assert.ok(ids.includes(id), `selected media menu should include ${id}`);
  }
  assert.ok(!ids.includes("media-selected-download"));
  const remoteOnly = superMenuItems({ ...base, mediaSelected: { ...selected, orphan: false, local: false } });
  assert.ok(remoteOnly.some((x: any) => x.id === "media-selected-download"));
  assert.ok(!remoteOnly.some((x: any) => x.id === "media-selected-remove-local"));
  assert.ok(!remoteOnly.some((x: any) => x.id === "media-selected-delete"));
  const localOnly = superMenuItems({ ...base, mediaSelected: { ...selected, orphan: false, remote: false } });
  assert.deepEqual(localOnly.filter((x: any) => String(x.id).startsWith("media-selected-")).map((x: any) => x.id), ["media-selected-copy-path"]);
  const ro = superMenuItems({ ...base, readonly: true, mediaSelected: selected });
  assert.equal(ro.find((x: any) => x.id === "media-selected-delete")!.disabled, true);
  assert.equal(ro.find((x: any) => x.id === "media-selected-copy-path")!.disabled, false);
  assert.ok(!superMenuItems(base).some((x: any) => String(x.id).startsWith("media-selected-")));
});
