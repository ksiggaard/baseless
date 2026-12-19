import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import { workspaceIndexPath, isLegacySharedIndex } from "../electron/workspace-index.js";

test("each workspace root gets its own local/index.sqlite", () => {
  assert.equal(workspaceIndexPath("/home/u/acme"), join("/home/u/acme", "local", "index.sqlite"));
  const a = workspaceIndexPath("/home/u/acme");
  const b = workspaceIndexPath("/home/u/other");
  assert.notEqual(a, b);
  assert.equal(workspaceIndexPath("/home/u/guide"), join("/home/u/guide", "local", "index.sqlite"));
});

test("the old shared userData index is recognised as legacy", () => {
  const ud = "/home/u/.config/Baseless";
  assert.equal(isLegacySharedIndex(ud, join(ud, "index", "index.sqlite")), true);
  assert.equal(isLegacySharedIndex(ud, "/home/u/acme/local/index.sqlite"), false);
});
