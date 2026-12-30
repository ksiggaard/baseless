import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { isSyncableWorkspacePath } from "../electron/workspace-watch.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

test("workspace change watcher ignores git internals, local cache and temp files", () => {
  for (const p of ["docs/DOC-1.md", "log/seg.ndjson", "workspace.json", "assets/a.png", "attachments/x.pdf", "ai/memory.md", "README.md"]) {
    assert.equal(isSyncableWorkspacePath(p), true, `syncable: ${p}`);
  }
  for (const p of [".git/HEAD", ".git/index", ".git", "local/index.sqlite", "local/index.sqlite-wal", ".baseless/git.json", ".baseless/page-meta.json", ".DS_Store", "docs/.DOC-1.swp", "docs/DOC-1.md~", ""]) {
    assert.equal(isSyncableWorkspacePath(p), false, `ignored: ${p}`);
  }
});

test("Git sync-on-change is wired through the main-process watcher, preload and renderer", () => {
  assert.match(main, /watchWorkspaceChanges/);
  assert.match(main, /git:local-change/);
  assert.match(main, /function startWorkspaceWatch/);
  assert.match(preload, /onGitLocalChange/);
  assert.match(preload, /git:local-change/);
  assert.match(app, /function scheduleGitSyncOnChange/);
  assert.match(app + appShell, /onGitLocalChange/);
  assert.match(gitView, /syncOnChange/);
  assert.match(gitView, /Sync on local change/);
  assert.match(app, /gitChangeSyncTimer/);
  assert.match(guide, /Sync on local change/);
  assert.match(guide, /workspace files? change|local change/i);
});

test("git config exposes syncOnChange (default off)", () => {
  const ws = [
    readFileSync(new URL("../electron/git-workspace.js", import.meta.url), "utf8"),
    readFileSync(new URL("../electron/git-core.js", import.meta.url), "utf8"),
  ].join("\n");
  assert.match(ws, /syncOnChange/);
  assert.match(ws, /syncOnChange: o\.syncOnChange === true/);
});
