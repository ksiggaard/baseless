import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const superMenuView = readFileSync(new URL("../electron/renderer/features/super-menu-view.ts", import.meta.url), "utf8");
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
const gitView = readFileSync(new URL("../electron/renderer/features/git-view.ts", import.meta.url), "utf8");
const renderer = app + gitView + sidebarView + superMenuView;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const jobs = readFileSync(new URL("../electron/git-jobs.js", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("UI supports local-only Git versioning and does not show remote sync actions", () => {
  assert.match(renderer, /GIT_AUTO_SYNC_INTERVALS = \[1, 2, 5, 10, 30, 60\]/);
  assert.match(renderer, /mode === "clone" && !opts\.remoteUrl/, "remote URL is optional for enable/settings");
  assert.match(renderer, /local version history/i);
  assert.match(renderer, /Local only — no remote configured/);
  assert.match(renderer, /"Save version"/);
  assert.match(renderer, /hasRemote \?/);
  assert.match(renderer, /if \(localOnly && \(kind === "pull" \|\| kind === "push" \|\| kind === "test"\)\)/);
});

test("active branch, branch prompts and Close branch are wired in the UI and power menu", () => {
  for (const token of [
    "workspace-branch-badge", "workspace-reload-branch", "Close branch…",
    "gitSwitchBranchPrompt", "gitNewBranchPrompt", "gitMergeBranchPrompt", "gitCloseBranchPrompt",
    "api.gitCloseBranch", "git-close-branch", "git-switch-branch", "git-new-branch", "git-merge-branch",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.match(main, /ipcMain\.handle\("git:close-branch"/);
  assert.match(preload, /gitCloseBranch:/);
  assert.match(jobs, /case "close-branch":/);
  assert.match(css, /\.workspace-branch-badge\s*\{/);
  assert.match(css, /\.workspace-reload-branch\s*\{/);
  assert.match(guide, /Close branch/);
  assert.match(guide, /active branch/i);
  assert.match(guide, /Super tool menu/);
  assert.match(guide, /local-only/i);
  assert.match(adrIndex, /0086-/);
  assert.match(adrIndex, /0087-/);
});
