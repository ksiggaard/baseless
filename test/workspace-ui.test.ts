import assert from "node:assert/strict";
import { test } from "node:test";
import { workspaceMenuItems, displayWorkspaceName, isElementLocked, isElementPrivate, isReadonlyMeta, guideVersionMatches, settingsTabs, migrationWarning, updateIndicator, reloadMenuItems, gitShortcutLabel, gitSyncIndicator } from "../electron/renderer/workspace-ui.js";

test("workspace menu lists Workspace, Settings, Documentation in order with icons", () => {
  const items = workspaceMenuItems();
  assert.deepEqual(items.map((i) => i.id), ["workspace", "settings", "documentation"]);
  assert.deepEqual(items.map((i) => i.label), ["Workspace", "Settings", "Documentation"]);
  assert.deepEqual(items.map((i) => i.icon), ["folder", "settings", "menu_book"]);
  // Workspace and Settings are views (not workspace actions); Documentation is an action.
  assert.equal(items.find((i) => i.id === "workspace")?.kind, "view");
  assert.equal(items.find((i) => i.id === "settings")?.kind, "view");
  assert.equal(items.find((i) => i.id === "documentation")?.kind, "action");
});

test("updateIndicator is only shown when a newer update is available or downloaded", () => {
  assert.equal(updateIndicator(null), null);
  assert.equal(updateIndicator({ status: "idle", info: null }), null);
  assert.equal(updateIndicator({ status: "current", info: { newer: false, latest: "0.2.53" } }), null);
  const avail = updateIndicator({ status: "available", info: { newer: true, latest: "0.2.54" } })!;
  assert.equal(avail.latest, "0.2.54");
  assert.equal(avail.canUpdate, true);
  assert.match(avail.title, /Update 0\.2\.54 available/);
  const downloaded = updateIndicator({ status: "downloaded", info: { newer: true, latest: "0.2.54" }, applied: true })!;
  assert.match(downloaded.title, /installed/);
});

test("settings tabs include Themes/Application/AI and keep About first in bundled docs", () => {
  assert.deepEqual(settingsTabs(false).map((t: any[]) => t[0]), ["regional", "themes", "application", "ai", "maintenance", "about"]);
  assert.deepEqual(settingsTabs(true).map((t: any[]) => t[0]), ["about", "application", "ai", "themes"]);
});

test("display name prefers the meta name and falls back to the folder basename", () => {
  assert.equal(displayWorkspaceName({ name: "Acme" }, "/home/u/acme"), "Acme");
  assert.equal(displayWorkspaceName({ name: "  " }, "/home/u/acme"), "acme");
  assert.equal(displayWorkspaceName(null, "/home/u/acme/"), "acme");
  assert.equal(displayWorkspaceName({}, "/"), "workspace");
  assert.equal(displayWorkspaceName(undefined, "C:\\Users\\x\\notes"), "notes");
});

test("isElementLocked reads locked on elements and pages", () => {
  assert.equal(isElementLocked({ locked: true }), true);
  assert.equal(isElementLocked({ locked: false }), false);
  assert.equal(isElementLocked({}), false);
  assert.equal(isElementLocked(null), false);
  assert.equal(isElementLocked({ locked: 1 }), true);
});

test("isReadonlyMeta reflects the workspace readonly flag", () => {
  assert.equal(isReadonlyMeta({ readonly: true }), true);
  assert.equal(isReadonlyMeta({ readonly: false }), false);
  assert.equal(isReadonlyMeta(null), false);
});

test("guideVersionMatches compares bundled guide version with app version", () => {
  assert.equal(guideVersionMatches("0.1.0", "0.1.0"), true);
  assert.equal(guideVersionMatches("0.1.0", "0.2.0"), false);
  assert.equal(guideVersionMatches(null, "0.1.0"), false);
});

test("migrationWarning only returns a warning when migrations are pending or schema is newer", () => {
  assert.equal(migrationWarning(null), null);
  assert.equal(migrationWarning({ schema_version: 0, latest: 0, pending: [] }), null);
  const w = migrationWarning({
    schema_version: 0, latest: 3,
    pending: [
      { version: 1, app_version: "0.2.51", title: "One", description: "desc", data_loss_risk: true },
      { version: 3, app_version: "0.2.53", title: "Three", description: "d3", data_loss_risk: false },
    ],
  })!;
  assert.equal(w.newer, false);
  assert.equal(w.pending.length, 2);
  assert.deepEqual(w.pending[0], { version: 1, appVersion: "0.2.51", title: "One", description: "desc", dataLossRisk: true });
  assert.equal(w.pending[1]!.dataLossRisk, false);
  const newer = migrationWarning({ schema_version: 5, latest: 3, newer: true, pending: [] })!;
  assert.equal(newer.newer, true);
  assert.equal(newer.pending.length, 0);
});

import { favoriteElements, favoritesSectionVisible } from "../electron/renderer/workspace-ui.js";
test("favorites section is visible only when at least one element is favorited", () => {
  const els = [
    { kind: "page", id: "P1", title: "A", favorite: true },
    { kind: "database", id: "D1", title: "B", favorite: false },
  ];
  assert.deepEqual(favoriteElements(els).map((e: any) => e.id), ["P1"]);
  assert.equal(favoritesSectionVisible(els), true);
  assert.equal(favoritesSectionVisible([{ id: "X", favorite: false }]), false);
  assert.equal(favoritesSectionVisible([]), false);
  assert.equal(favoritesSectionVisible(null), false);
  assert.equal(favoritesSectionVisible([{ id: "Y", favorite: 1 }]), true, "truthy flag counts");
});

test("reload menu has local reload plus git actions for git workspaces and local-only actions otherwise", () => {
  const local = reloadMenuItems({ repo: false });
  assert.deepEqual(local.map((i: any) => i.id), ["reload", "enable-git", "clone-git"]);
  const git = reloadMenuItems({ repo: true, branch: "main", conflicts: [] });
  assert.deepEqual(git.map((i: any) => i.id), ["reload", "sync", "pull", "push", "hosting"]);
  const conflicted = reloadMenuItems({ repo: true, branch: "main", conflicts: ["docs/DOC-1.md"] });
  assert.deepEqual(conflicted.map((i: any) => i.id), ["reload", "resolve", "sync", "pull", "push", "hosting"]);
  assert.match(conflicted[1]!.label, /Resolve Git conflicts \(1\)/);
  const localGit = reloadMenuItems({ repo: true, branch: "main", remoteUrl: "", conflicts: [] });
  assert.deepEqual(localGit.map((i: any) => i.id), ["reload", "hosting"], "local-only Git has no sync/pull/push");
});

test("git shortcut labels are contextual and reload menu shows them next to git actions", () => {
  assert.equal(gitShortcutLabel("sync", "linux"), "Ctrl+Shift+S");
  assert.equal(gitShortcutLabel("pull", "win32"), "Ctrl+Shift+L");
  assert.equal(gitShortcutLabel("push", "darwin"), "Cmd+Shift+U");
  assert.equal(gitShortcutLabel("hosting", "linux"), "");
  const items = reloadMenuItems({ repo: true, branch: "main", conflicts: [] }, "linux");
  assert.equal(items.find((i: any) => i.id === "sync")?.shortcut, "Ctrl+Shift+S");
  assert.equal(items.find((i: any) => i.id === "pull")?.shortcut, "Ctrl+Shift+L");
  assert.equal(items.find((i: any) => i.id === "push")?.shortcut, "Ctrl+Shift+U");
  assert.equal(items.find((i: any) => i.id === "hosting")?.shortcut, undefined);
  const mac = reloadMenuItems({ repo: true, branch: "main", conflicts: [] }, "darwin");
  assert.equal(mac.find((i: any) => i.id === "sync")?.shortcut, "Cmd+Shift+S");
});

test("git sync indicator highlights dirty branches, unpushed/unpulled commits and conflicts", () => {
  assert.equal(gitSyncIndicator({ repo: false }), null);
  assert.equal(gitSyncIndicator({ repo: true, dirty: false, changedCount: 0, ahead: 0, behind: 0, conflicts: [] }), null);
  const dirty = gitSyncIndicator({ repo: true, dirty: true, changedCount: 3, ahead: 0, behind: 0, conflicts: [] });
  assert.equal(dirty?.tone, "warn");
  assert.equal(dirty?.badge, "3");
  assert.match(dirty?.title ?? "", /3 uncommitted changes/);
  assert.match(dirty?.title ?? "", /sync with Git/i);
  const localDirty = gitSyncIndicator({ repo: true, remoteUrl: "", dirty: true, changedCount: 2, ahead: 0, behind: 0, conflicts: [] });
  assert.match(localDirty?.title ?? "", /save a local version/i);
  const ahead = gitSyncIndicator({ repo: true, dirty: false, changedCount: 0, ahead: 2, behind: 0, conflicts: [] });
  assert.equal(ahead?.badge, "↑");
  assert.match(ahead?.title ?? "", /2 to push/);
  const conflict = gitSyncIndicator({ repo: true, dirty: true, changedCount: 1, ahead: 0, behind: 0, conflicts: ["docs/A.md"] });
  assert.equal(conflict?.tone, "danger");
  assert.equal(conflict?.badge, "!");
  assert.match(conflict?.title ?? "", /1 unresolved conflict/);
});


test("isElementPrivate reads the private flag on elements and pages", () => {
  assert.equal(isElementPrivate({ private: true }), true);
  assert.equal(isElementPrivate({ private: 1 }), true);
  assert.equal(isElementPrivate({ private: false }), false);
  assert.equal(isElementPrivate({}), false);
  assert.equal(isElementPrivate(null), false);
});
