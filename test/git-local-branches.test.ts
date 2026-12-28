import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const jobs = readFileSync(new URL("../electron/git-jobs.js", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("UI supports local-only Git versioning and does not show remote sync actions", () => {
  assert.match(app, /GIT_AUTO_SYNC_INTERVALS = \[1, 2, 5, 10, 30, 60\]/);
  assert.match(app, /mode === "clone" && !opts\.remoteUrl/, "remote URL is optional for enable/settings");
  assert.match(app, /local version history/i);
  assert.match(app, /Local only — no remote configured/);
  assert.match(app, /"Save version"/);
  assert.match(app, /hasRemote \?/);
  assert.match(app, /if \(localOnly && \(kind === "pull" \|\| kind === "push" \|\| kind === "test"\)\)/);
});

test("active branch, branch prompts and Close branch are wired in the UI and power menu", () => {
  for (const token of [
    "workspace-branch-badge", "workspace-reload-branch", "Close branch…",
    "gitSwitchBranchPrompt", "gitNewBranchPrompt", "gitMergeBranchPrompt", "gitCloseBranchPrompt",
    "api.gitCloseBranch", "git-close-branch", "git-switch-branch", "git-new-branch", "git-merge-branch",
  ]) {
    assert.ok(app.includes(token), `app includes ${token}`);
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
