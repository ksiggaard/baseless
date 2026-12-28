import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  superMenuItems,
  themeMenuItems,
  filterSuperMenuItems,
  moveSuperSelection,
  isSuperMenuShortcut,
} from "../electron/renderer/super-menu.js";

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
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/01-getting-started.md", import.meta.url), "utf8");
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  assert.match(app, /openSuperMenu/);
  assert.match(app, /renderSuperMenu/);
  assert.match(app, /super-overlay/);
  assert.match(app, /page-add-to-db/);
  assert.match(css, /\.super-overlay\s*\{/);
  assert.match(guide, /Super tool menu/);
  assert.match(preload, /zoom: \(action\)/);
  assert.match(main, /zoom:action/);
  assert.match(app, /api\.zoom\?\.\("in"\)/);
});
