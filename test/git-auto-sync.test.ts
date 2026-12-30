import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const jobs = readFileSync(new URL("../electron/git-jobs.js", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

test("Git auto-sync runs on a configurable timer through the Git worker", () => {
  assert.match(main, /ipcMain\.handle\("git:auto-sync"/);
  assert.match(preload, /gitAutoSync:/);
  assert.match(jobs, /case "auto-sync":/);
  assert.match(app, /function scheduleGitAutoSync\(/);
  assert.match(app, /function runGitAutoSync\(/);
  assert.match(app, /api\.gitAutoSync\?\.\(\)/);
  assert.match(app, /autoSyncMinutes/);
  assert.match(app, /gitAutoSyncTimer = setTimeout/);
  assert.match(app, /60_000|60 \* 1000|\* 60 \* 1000/);
});

test("Git settings offer auto-sync at 1, 2, 5, 10, 30 or 60 minutes (default 2) and explain only-when-changed", () => {
  assert.match(gitView, /Auto-sync/);
  assert.match(app, /autoSyncMinutes/);
  for (const v of ["1", "2", "5", "10", "30", "60"]) {
    assert.ok((app + gitView).includes(`Every ${v === "1" ? "minute" : "minutes"}`) || (app + gitView).includes(`value: "${v}"`) || gitView.includes(`[1, 2, 5, 10, 30, 60]`), `interval ${v} offered`);
  }
  assert.match(guide, /Auto-sync/);
  assert.match(guide, /1, 2, 5, 10, 30, 60|1\/2\/5\/10\/30\/60/);
  assert.match(guide, /default.*2|2 minutes.*default/i);
  assert.match(guide, /only when.*changed|only if.*changed|unchanged/i);
});
