import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { runGitJobAsync } from "../electron/git-worker-client.js";

test("git worker runs git jobs off the main thread and returns results/errors", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-worker-"));
  try {
    mkdirSync(join(dir, "docs"));
    writeFileSync(join(dir, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: Test\n---\nbody\n");
    const git = (args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
    git(["init", "-b", "main"]);
    git(["config", "user.name", "Alice"]);
    git(["config", "user.email", "alice@example.com"]);
    git(["add", "docs/DOC-1.md"]);
    git(["commit", "-m", "Initial page"]);

    const workerUrl = new URL("../electron/git-worker.js", import.meta.url);
    const res = await runGitJobAsync(workerUrl, { op: "file-history", root: dir, args: { path: "docs/DOC-1.md" } });
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(res.commits.length, 1);
    assert.equal(res.commits[0].subject, "Initial page");

    const bad = await runGitJobAsync(workerUrl, { op: "not-a-job", root: dir, args: {} });
    assert.equal(bad.ok, false);
    assert.match(bad.error, /unknown/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("slow Git IPC actions run through the worker so they cannot block the Electron main thread", () => {
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  assert.match(main, /runGitJobAsync/);
  assert.match(main, /git-worker\.js/);
  for (const channel of ["git:test", "git:init", "git:clone", "git:pull", "git:push", "git:sync", "git:file-history", "git:file-diff", "git:row-history", "git:database-history"]) {
    const idx = main.indexOf(`ipcMain.handle("${channel}"`);
    assert.ok(idx >= 0, `missing handler ${channel}`);
    const snippet = main.slice(idx, idx + 500);
    assert.match(snippet, /runGitJob|runGitWorker|gitWorkerHandler/, `${channel} should use the worker`);
    assert.doesNotMatch(snippet, /gitGuard\(\(\) => (pullWorkspace|pushWorkspace|syncWorkspace|testGitConnection)/, `${channel} must not run blocking git on the main thread`);
  }
});
