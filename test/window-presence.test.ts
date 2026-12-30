import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { updateWindowPresence, removeWindowPresence, otherWindowPages } from "../electron/window-presence.js";
import { readRendererSource } from "./renderer-source.ts";

test("window presence tracks pages per window and reports pages open in other windows", () => {
  let map = new Map();
  map = updateWindowPresence(map, 1, ["P1", "P2", "P1", ""]);
  map = updateWindowPresence(map, 2, ["P2", "P3"]);
  assert.deepEqual(otherWindowPages(map, 1), ["P2", "P3"]);
  assert.deepEqual(otherWindowPages(map, 2), ["P1", "P2"]);
  assert.deepEqual(otherWindowPages(map, 3), ["P1", "P2", "P3"]);
  map = removeWindowPresence(map, 2);
  assert.deepEqual(otherWindowPages(map, 1), []);
});

test("cross-window file-change notifications and presence warnings are wired", () => {
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  const app = readRendererSource();
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
  assert.match(main, /window:set-pages/);
  assert.match(main, /window:other-pages/);
  assert.match(main, /workspace:file-changed/);
  assert.match(main, /updateWindowPresence/);
  assert.match(preload, /setWindowPages/);
  assert.match(preload, /onOtherWindowPages/);
  assert.match(preload, /onWorkspaceFileChanged/);
  assert.match(app, /function syncWindowPresence\(/);
  assert.match(app, /function handleWorkspaceFileChange\(/);
  assert.match(app, /function checkExternalPageChange\(/);
  assert.match(app, /function isPageDirty\(/);
  assert.match(app, /page-presence-banner/);
  assert.match(app, /auto-reload|Reloaded — page changed in another window/i);
  assert.match(css, /\.page-presence-banner/);
  assert.match(guide, /another window/i);
});
