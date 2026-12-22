import assert from "node:assert/strict";
import { test } from "node:test";
import { workspaceMenuItems, displayWorkspaceName, isElementLocked, isReadonlyMeta, guideVersionMatches, settingsTabs, migrationWarning } from "../electron/renderer/workspace-ui.js";

test("workspace menu lists Workspace, Settings, Documentation in order", () => {
  const items = workspaceMenuItems();
  assert.deepEqual(items.map((i) => i.id), ["workspace", "settings", "documentation"]);
  assert.deepEqual(items.map((i) => i.label), ["Workspace", "Settings", "Documentation"]);
  // Workspace and Settings are views (not workspace actions); Documentation is an action.
  assert.equal(items.find((i) => i.id === "workspace")?.kind, "view");
  assert.equal(items.find((i) => i.id === "settings")?.kind, "view");
  assert.equal(items.find((i) => i.id === "documentation")?.kind, "action");
});

test("settings tabs include Themes/Application and keep About first in bundled docs", () => {
  assert.deepEqual(settingsTabs(false).map((t: any[]) => t[0]), ["regional", "themes", "application", "maintenance", "about"]);
  assert.deepEqual(settingsTabs(true).map((t: any[]) => t[0]), ["about", "application", "themes"]);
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
