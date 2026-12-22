import assert from "node:assert/strict";
import { test } from "node:test";
import { viewSelectionMode, tableLoadParams } from "../electron/renderer/view-session.js";

test("locked or read-only databases switch views for the session instead of persisting", () => {
  assert.equal(viewSelectionMode({ readonly: true, locked: false }), "session");
  assert.equal(viewSelectionMode({ readonly: false, locked: true }), "session");
  assert.equal(viewSelectionMode({ readonly: false, locked: false }), "persist");
  assert.equal(viewSelectionMode(null), "persist");
});

test("session view selection passes an explicit viewId (null means All rows)", () => {
  assert.deepEqual(tableLoadParams({ sessionView: true, activeViewId: "VIEW-BOARD" }), { viewId: "VIEW-BOARD" });
  assert.deepEqual(tableLoadParams({ sessionView: true, activeViewId: null }), { viewId: null });
  assert.deepEqual(tableLoadParams({ sessionView: false, activeViewId: "VIEW-BOARD" }), {});
});
