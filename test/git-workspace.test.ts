import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  gitAvailable, authModeForUrl, expandKeyPath, shellQuote, sshCommandForKey, gitEnv,
  readGitConfig, writeGitConfig, gitConfigPath, gitStatus, initGitWorkspace, cloneGitWorkspace,
  configureGitWorkspace, testGitConnection, pushWorkspace, pullWorkspace, mergeBranch,
  createBranch, checkoutBranch, listBranches, listConflicts, resolveConflict, abortMerge,
  pushWorkspace as push,
} from "../electron/git-workspace.js";

const hasGit = gitAvailable();

function git(cwd: string, args: string[]) {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
}

function makeBareRemote(dir: string) {
  const remote = join(dir, "remote.git");
  mkdirSync(remote, { recursive: true });
  git(remote, ["init", "--bare", "-b", "main"]);
  return remote;
}

function seedWorkspace(root: string, page = "base") {
  mkdirSync(join(root, "docs"), { recursive: true });
  mkdirSync(join(root, "log"), { recursive: true });
  mkdirSync(join(root, "local"), { recursive: true });
  mkdirSync(join(root, ".baseless"), { recursive: true });
  writeFileSync(join(root, "workspace.json"), JSON.stringify({ name: "Git Test", readonly: false }, null, 2) + "\n");
  writeFileSync(join(root, "docs", "DOC-1.md"), `---\nid: DOC-1\ntitle: "Home"\n---\n# Home\n\n${page}\n`);
  writeFileSync(join(root, "local", "index.sqlite"), "cache");
  writeFileSync(join(root, ".baseless", "node.json"), "{}");
}

test("git auth helpers infer HTTPS/SSH and build a safe key command", () => {
  assert.equal(authModeForUrl("https://github.com/u/r.git"), "https");
  assert.equal(authModeForUrl("http://host/u/r.git"), "https");
  assert.equal(authModeForUrl("git@github.com:u/r.git"), "ssh");
  assert.equal(authModeForUrl("ssh://git@github.com/u/r.git"), "ssh");
  assert.equal(authModeForUrl("/tmp/remote.git"), null);
  assert.equal(expandKeyPath("~/keys/id_rsa", "/home/me"), "/home/me/keys/id_rsa");
  assert.equal(expandKeyPath("/keys/id_rsa", "/home/me"), "/keys/id_rsa");
  assert.equal(shellQuote("a'b"), "'a'\\''b'");
  const cmd = sshCommandForKey("~/keys/id_rsa", "/home/me");
  assert.match(cmd, /^ssh -i '\/home\/me\/keys\/id_rsa'/);
  assert.match(cmd, /IdentitiesOnly=yes/);
  assert.match(cmd, /BatchMode=yes/);
  const env = gitEnv({ auth: "ssh", sshKeyPath: "/keys/id_rsa", env: { PATH: "/bin" } });
  assert.equal(env.GIT_TERMINAL_PROMPT, "0");
  assert.match(env.GIT_SSH_COMMAND ?? "", /ssh -i '\/keys\/id_rsa'/);
  assert.equal(gitEnv({ auth: "https", sshKeyPath: "/keys/id_rsa", env: {} }).GIT_SSH_COMMAND, undefined);
});

test("per-workspace git config is stored locally under .baseless and defaults to main", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-config-"));
  try {
    seedWorkspace(dir);
    const cfg = writeGitConfig(dir, { remoteUrl: "git@example.com:me/notes.git", sshKeyPath: "~/.ssh/id_rsa" });
    assert.equal(cfg.branch, "main");
    assert.equal(cfg.auth, "");
    assert.equal(readGitConfig(dir).sshKeyPath, "~/.ssh/id_rsa");
    assert.ok(gitConfigPath(dir).includes(".baseless"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("init creates main, ignores local/.baseless, commits, pushes and clones", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-init-"));
  try {
    const remote = makeBareRemote(dir);
    const root = join(dir, "ws");
    seedWorkspace(root);
    const init = initGitWorkspace(root, { remoteUrl: remote, branch: "main" });
    assert.equal(init.status.repo, true);
    assert.equal(init.status.branch, "main");
    assert.equal(init.status.dirty, false);
    const tracked = git(root, ["ls-files"]).split(/\r?\n/);
    assert.ok(tracked.includes("docs/DOC-1.md"));
    assert.ok(tracked.includes("workspace.json"));
    assert.ok(tracked.includes(".gitignore"));
    assert.ok(!tracked.some((f) => f.startsWith("local/") || f.startsWith(".baseless/")), `ignored files tracked: ${tracked}`);
    assert.equal(gitStatus(root).remoteUrl, remote);
    assert.equal(testGitConnection(root).ok, true);
    assert.equal(pushWorkspace(root).ok, true);
    assert.ok(git(remote, ["rev-parse", "--verify", "refs/heads/main"]));
    const cloneDir = join(dir, "clone");
    const cloned = cloneGitWorkspace({ dest: cloneDir, remoteUrl: remote, branch: "main" });
    assert.equal(cloned.status.branch, "main");
    assert.equal(readFileSync(join(cloneDir, "docs", "DOC-1.md"), "utf8").includes("base"), true);
    assert.equal(gitStatus(cloneDir).dirty, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("branches can be created, switched and merged into main", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-branches-"));
  try {
    const remote = makeBareRemote(dir);
    const root = join(dir, "ws");
    seedWorkspace(root);
    initGitWorkspace(root, { remoteUrl: remote });
    pushWorkspace(root);
    git(root, ["checkout", "-b", "feature"]);
    writeFileSync(join(root, "docs", "DOC-FEATURE.md"), "---\nid: DOC-FEATURE\ntitle: \"Feature\"\n---\n# Feature\n");
    pushWorkspace(root);
    checkoutBranch(root, "main");
    assert.equal(gitStatus(root).branch, "main");
    assert.equal(existsSync(join(root, "docs", "DOC-FEATURE.md")), false);
    const merged = mergeBranch(root, "feature");
    assert.equal(merged.ok, true, JSON.stringify(merged));
    assert.equal(existsSync(join(root, "docs", "DOC-FEATURE.md")), true);
    assert.ok(listBranches(root).local.includes("feature"));
    createBranch(root, "experiment");
    assert.equal(gitStatus(root).branch, "experiment");
    assert.throws(() => createBranch(root, "bad name"), /invalid branch/);
    checkoutBranch(root, "main");
    pushWorkspace(root);
    assert.ok(git(remote, ["rev-parse", "--verify", "refs/heads/main"]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pull conflict exposes local/remote and supports local, remote, both and abort", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-conflict-"));
  try {
    const remote = makeBareRemote(dir);
    const origin = join(dir, "origin");
    seedWorkspace(origin, "base text");
    initGitWorkspace(origin, { remoteUrl: remote });
    pushWorkspace(origin);
    const a = join(dir, "a");
    const b = join(dir, "b");
    cloneGitWorkspace({ dest: a, remoteUrl: remote });
    cloneGitWorkspace({ dest: b, remoteUrl: remote });
    // A changes the page and pushes.
    writeFileSync(join(a, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nfrom A\n");
    pushWorkspace(a);
    // B changes the same page and commits locally, then pulls A's main.
    writeFileSync(join(b, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nfrom B\n");
    const pulled = pullWorkspace(b);
    assert.equal(pulled.ok, false);
    assert.equal(pulled.conflicted, true);
    const conflicts = listConflicts(b);
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0]!.kind, "page");
    assert.match(conflicts[0]!.local ?? "", /from B/);
    assert.match(conflicts[0]!.remote ?? "", /from A/);
    // Keep both: local stays at DOC-1 and A's copy becomes a conflict page.
    const resolved = resolveConflict(b, { path: "docs/DOC-1.md", resolution: "both" });
    assert.equal(resolved.merged, true);
    assert.equal(resolved.remaining, 0);
    assert.match(readFileSync(join(b, "docs", "DOC-1.md"), "utf8"), /from B/);
    const copies = execFileSync("ls", [join(b, "docs")], { encoding: "utf8" }).split("\n").filter((f) => f.startsWith("DOC-CONFLICT-"));
    assert.equal(copies.length, 1);
    assert.match(readFileSync(join(b, "docs", copies[0]!), "utf8"), /from A/);

    // A new conflict, resolved with remote, then another aborted.
    writeFileSync(join(a, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nfrom A2\n");
    pushWorkspace(a);
    writeFileSync(join(b, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nfrom B2\n");
    const conflict2 = pullWorkspace(b);
    assert.equal(conflict2.conflicted, true);
    const remoteChoice = resolveConflict(b, { path: "docs/DOC-1.md", resolution: "remote" });
    assert.equal(remoteChoice.merged, true);
    assert.match(readFileSync(join(b, "docs", "DOC-1.md"), "utf8"), /from A2/);

  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pull conflict can be aborted and manual resolution writes content", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-abort-"));
  try {
    const remote = makeBareRemote(dir);
    const origin = join(dir, "origin");
    seedWorkspace(origin);
    initGitWorkspace(origin, { remoteUrl: remote });
    pushWorkspace(origin);
    const a = join(dir, "a");
    const b = join(dir, "b");
    cloneGitWorkspace({ dest: a, remoteUrl: remote });
    cloneGitWorkspace({ dest: b, remoteUrl: remote });
    writeFileSync(join(a, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nA\n");
    pushWorkspace(a);
    writeFileSync(join(b, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nB\n");
    assert.equal(pullWorkspace(b).conflicted, true);
    const aborted = abortMerge(b);
    assert.equal(aborted.ok, true);
    assert.equal(gitStatus(b).conflicts.length, 0);
    // Now create conflict again and manually merge.
    writeFileSync(join(a, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nA2\n");
    pushWorkspace(a);
    assert.equal(pullWorkspace(b).conflicted, true);
    const manual = resolveConflict(b, { path: "docs/DOC-1.md", resolution: "manual", content: "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nmerged manually\n" });
    assert.equal(manual.merged, true);
    assert.match(readFileSync(join(b, "docs", "DOC-1.md"), "utf8"), /merged manually/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("non-git workspaces remain local and configureGitWorkspace updates remote", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-local-"));
  try {
    const root = join(dir, "local");
    seedWorkspace(root);
    assert.equal(gitStatus(root).repo, false);
    assert.throws(() => pullWorkspace(root), /not a Git repository/);
    const remote = makeBareRemote(dir);
    initGitWorkspace(root, { remoteUrl: remote });
    assert.equal(gitStatus(root).repo, true);
    configureGitWorkspace(root, { remoteUrl: "https://example.com/me/notes.git", auth: "https" });
    assert.equal(gitStatus(root).remoteUrl, "https://example.com/me/notes.git");
    assert.equal(gitStatus(root).auth, "https");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
