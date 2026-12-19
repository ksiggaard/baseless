import assert from "node:assert/strict";
import { test } from "node:test";
import { workspaceMenuItems, displayWorkspaceName, isElementLocked, isReadonlyMeta, guideVersionMatches } from "../electron/renderer/workspace-ui.js";

test("workspace menu lists Settings, Switch, New, Documentation in order", () => {
  const items = workspaceMenuItems();
  assert.deepEqual(items.map((i) => i.id), ["settings", "switch", "new", "documentation"]);
  assert.deepEqual(items.map((i) => i.label), ["Settings", "Switch workspace…", "New workspace…", "Documentation"]);
  // Settings is the only one that is not a workspace action.
  assert.equal(items.find((i) => i.id === "settings")?.kind, "view");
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
