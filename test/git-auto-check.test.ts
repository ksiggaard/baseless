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

test("Git online checks run on a configurable timer and refresh the sidebar indicator", () => {
  assert.match(main, /ipcMain\.handle\("git:auto-check"/);
  assert.match(preload, /gitAutoCheck:/);
  assert.match(jobs, /case "auto-check":/);
  assert.match(app, /function scheduleGitAutoCheck\(/);
  assert.match(app, /function runGitAutoCheck\(/);
  assert.match(app, /api\.gitAutoCheck\?\.\(\)/);
  assert.match(app, /autoCheckMinutes/);
  assert.match(app, /gitAutoCheckTimer = setTimeout/);
  assert.match(app, /Math\.max\(1, Math\.min\(60/);
  assert.match(app, /45;|60_000|60 \* 1000|\* 60 \* 1000/);
});

test("Git settings expose an online check interval of 1–60 minutes or manual", () => {
  assert.match(gitView, /Online check/);
  assert.match(gitView, /Manual only/);
  assert.match(app, /autoCheckMinutes/);
  assert.match(guide, /Online check/);
  assert.match(guide, /1[–-]60|60 minutes|1 minute/);
});
