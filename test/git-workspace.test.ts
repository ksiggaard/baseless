import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  gitAvailable, authModeForUrl, expandKeyPath, shellQuote, sshCommandForKey, gitEnv,
  readGitConfig, writeGitConfig, gitConfigPath, gitStatus, initGitWorkspace, cloneGitWorkspace,
  configureGitWorkspace, testGitConnection, pushWorkspace, pullWorkspace, syncWorkspace, mergeBranch,
  createBranch, checkoutBranch, closeBranch, listBranches, listConflicts, resolveConflict, abortMerge, commitPending,
  conflictPaths, listFileHistory, fileCommitDiff, fileAtCommit, previousFileAtCommit, restoreFileVersion, listDatabaseHistory, databaseCommitDiff, listRowHistory, rowAtCommit, rowCommitDiff,
  autoSyncWorkspace, AUTO_SYNC_INTERVALS, syncMediaGitIgnore,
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

test("media can be kept out of Git, untracking existing assets without deleting local files", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-media-"));
  try {
    const root = join(dir, "ws");
    seedWorkspace(root);
    mkdirSync(join(root, "assets", "ab"), { recursive: true });
    mkdirSync(join(root, "attachments", "cd"), { recursive: true });
    writeFileSync(join(root, "assets", "ab", "photo.webp"), "image-bytes");
    writeFileSync(join(root, "attachments", "cd", "icon.png"), "icon-bytes");
    initGitWorkspace(root, { remoteUrl: "" });
    let tracked = git(root, ["ls-files"]).split(/\r?\n/);
    assert.ok(tracked.includes("assets/ab/photo.webp"), `asset tracked initially: ${tracked}`);
    assert.ok(tracked.includes("attachments/cd/icon.png"), `attachment tracked initially: ${tracked}`);
    // Mark the workspace setting like workspace_set_media does, then apply Git rules.
    const ws = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8"));
    ws.media = { exclude_from_git: true };
    writeFileSync(join(root, "workspace.json"), JSON.stringify(ws, null, 2) + "\n");
    syncMediaGitIgnore(root, true);
    const ignore = readFileSync(join(root, ".gitignore"), "utf8");
    assert.match(ignore, /# Baseless media library \(kept out of Git\)\nassets\/\nattachments\//);
    tracked = git(root, ["ls-files"]).split(/\r?\n/);
    assert.ok(!tracked.includes("assets/ab/photo.webp"), `asset untracked: ${tracked}`);
    assert.ok(!tracked.includes("attachments/cd/icon.png"), `attachment untracked: ${tracked}`);
    assert.equal(readFileSync(join(root, "assets", "ab", "photo.webp"), "utf8"), "image-bytes", "local asset preserved");
    assert.equal(readFileSync(join(root, "attachments", "cd", "icon.png"), "utf8"), "icon-bytes", "local attachment preserved");
    commitPending(root, "Ignore media");
    tracked = git(root, ["ls-files"]).split(/\r?\n/);
    assert.ok(!tracked.some((f) => f.startsWith("assets/") || f.startsWith("attachments/")));
    // Turning the option off removes only the managed block.
    const ws2 = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8"));
    ws2.media.exclude_from_git = false;
    writeFileSync(join(root, "workspace.json"), JSON.stringify(ws2, null, 2) + "\n");
    syncMediaGitIgnore(root, false);
    const off = readFileSync(join(root, ".gitignore"), "utf8");
    assert.doesNotMatch(off, /Baseless media library/);
    assert.match(off, /local\//, "existing ignore rules preserved");
    commitPending(root, "Include media again");
    tracked = git(root, ["ls-files"]).split(/\r?\n/);
    assert.ok(tracked.includes("assets/ab/photo.webp"));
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

test("unresolved merge conflicts block auto-commit and further git operations", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-guard-"));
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
    writeFileSync(join(a, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nfrom A\n");
    pushWorkspace(a);
    writeFileSync(join(b, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nfrom B\n");
    assert.equal(pullWorkspace(b).conflicted, true);
    const conflictInfo = listConflicts(b);
    assert.equal(conflictInfo.length, 1);
    assert.match(conflictInfo[0]!.base ?? "", /base/);
    assert.match(conflictInfo[0]!.local ?? "", /from B/);
    assert.match(conflictInfo[0]!.remote ?? "", /from A/);

    const headBefore = git(b, ["rev-parse", "HEAD"]);
    const countBefore = git(b, ["rev-list", "--count", "HEAD"]);
    // Every operation while the merge is paused must refuse instead of staging
    // and committing the working-tree file with conflict markers.
    for (const res of [
      pullWorkspace(b),
      syncWorkspace(b),
      pushWorkspace(b),
      mergeBranch(b, "main"),
      createBranch(b, "feature"),
      checkoutBranch(b, "main"),
    ] as any[]) {
      assert.equal(res.ok, false);
      assert.equal(res.conflicted, true);
      assert.equal(res.conflicts.length, 1);
      assert.match(res.error, /merge is paused|unresolved conflicts/i);
    }
    assert.throws(() => commitPending(b, "Auto-commit before pull"), /merge is paused|unresolved conflicts/i);
    assert.equal(git(b, ["rev-parse", "HEAD"]), headBefore);
    assert.equal(git(b, ["rev-list", "--count", "HEAD"]), countBefore);
    assert.deepEqual(conflictPaths(b), ["docs/DOC-1.md"]);
    assert.match(readFileSync(join(b, "docs", "DOC-1.md"), "utf8"), /^<<<<<<< /m);
    assert.ok(!listBranches(b).local.includes("feature"));

    // Manual edits that still contain conflict markers are rejected too.
    assert.throws(() => resolveConflict(b, {
      path: "docs/DOC-1.md",
      resolution: "manual",
      content: "<<<<<<< HEAD\nfrom B\n=======\nfrom A\n>>>>>>> origin/main\n",
    }), /conflict markers/i);
    assert.throws(() => resolveConflict(b, {
      path: "docs/DOC-1.md",
      resolution: "manual",
      content: "not a page with frontmatter\n",
    }), /header section/i);
    assert.throws(() => resolveConflict(b, {
      path: "docs/DOC-1.md",
      resolution: "manual",
      content: "---\nid: DOC-1\ntitle: A\ntitle: B\n---\n# Home\n",
    }), /duplicate/i);
    assert.deepEqual(conflictPaths(b), ["docs/DOC-1.md"]);

    // A real resolution still completes the merge afterwards.
    const resolved = resolveConflict(b, { path: "docs/DOC-1.md", resolution: "local" });
    assert.equal(resolved.merged, true);
    assert.match(readFileSync(join(b, "docs", "DOC-1.md"), "utf8"), /from B/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("concurrent database log segments merge cleanly; a real log conflict supports keep-both", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-logs-"));
  try {
    const remote = makeBareRemote(dir);
    const origin = join(dir, "origin");
    seedWorkspace(origin);
    mkdirSync(join(origin, "log"), { recursive: true });
    writeFileSync(join(origin, "log", "0100-seg.ndjson"),
      '{"segment_id":"seg-orig","origin_node":"n1","sha256":"abc"}\n{"entity_type":"row","op":"upsert","entity_id":"R1","fields":{"name":"base"}}\n');
    initGitWorkspace(origin, { remoteUrl: remote });
    pushWorkspace(origin);
    const a = join(dir, "a");
    const b = join(dir, "b");
    cloneGitWorkspace({ dest: a, remoteUrl: remote });
    cloneGitWorkspace({ dest: b, remoteUrl: remote });

    // Normal concurrent database edits write new, node-unique segment files.
    writeFileSync(join(a, "log", "0200-node-a-aaa.ndjson"),
      '{"segment_id":"seg-a","origin_node":"a","sha256":"aaa"}\n{"entity_type":"row","op":"upsert","entity_id":"R2","fields":{"name":"A"}}\n');
    pushWorkspace(a);
    writeFileSync(join(b, "log", "0201-node-b-bbb.ndjson"),
      '{"segment_id":"seg-b","origin_node":"b","sha256":"bbb"}\n{"entity_type":"row","op":"upsert","entity_id":"R3","fields":{"name":"B"}}\n');
    const clean = pullWorkspace(b);
    assert.equal(clean.ok, true);
    assert.ok(existsSync(join(b, "log", "0200-node-a-aaa.ndjson")));
    assert.ok(existsSync(join(b, "log", "0201-node-b-bbb.ndjson")));

    // If the same log file is edited on both sides, Git reports a log conflict.
    writeFileSync(join(a, "log", "0100-seg.ndjson"),
      '{"segment_id":"seg-orig","origin_node":"n1","sha256":"aaa"}\n{"entity_type":"row","op":"upsert","entity_id":"R1","fields":{"name":"from A"}}\n');
    pushWorkspace(a);
    writeFileSync(join(b, "log", "0100-seg.ndjson"),
      '{"segment_id":"seg-orig","origin_node":"n1","sha256":"bbb"}\n{"entity_type":"row","op":"upsert","entity_id":"R1","fields":{"name":"from B"}}\n');
    const conflict = pullWorkspace(b);
    assert.equal(conflict.conflicted, true);
    const items = listConflicts(b);
    assert.equal(items.length, 1);
    assert.equal(items[0]!.kind, "log");
    assert.match(items[0]!.base ?? "", /"base"/);
    // Manual log edits must keep the body checksum valid.
    assert.throws(() => resolveConflict(b, {
      path: "log/0100-seg.ndjson",
      resolution: "manual",
      content: '{"segment_id":"seg-orig","sha256":"wrong"}\n{"entity_type":"row","op":"upsert","entity_id":"R1","fields":{"name":"bad"}}\n',
    }), /consistency check/i);
    const resolved = resolveConflict(b, { path: "log/0100-seg.ndjson", resolution: "both" });
    assert.equal(resolved.merged, true);
    // Original keeps the local segment; the copy keeps the remote body with a fresh segment_id.
    assert.match(readFileSync(join(b, "log", "0100-seg.ndjson"), "utf8"), /from B/);
    const copies = execFileSync("ls", [join(b, "log")], { encoding: "utf8" }).split("\n").filter((f) => f.includes("-conflict-"));
    assert.equal(copies.length, 1);
    const copyText = readFileSync(join(b, "log", copies[0]!), "utf8");
    assert.match(copyText, /from A/);
    assert.doesNotMatch(copyText, /"segment_id":"seg-orig"/);
    assert.match(copyText, /"segment_id":"conflict-/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("workspace.json manual resolutions must be valid JSON", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-ws-json-"));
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
    writeFileSync(join(a, "workspace.json"), JSON.stringify({ name: "From A", readonly: false }, null, 2) + "\n");
    pushWorkspace(a);
    writeFileSync(join(b, "workspace.json"), JSON.stringify({ name: "From B", readonly: false }, null, 2) + "\n");
    const conflict = pullWorkspace(b);
    assert.equal(conflict.conflicted, true);
    assert.equal(listConflicts(b)[0]!.kind, "workspace");
    assert.throws(() => resolveConflict(b, { path: "workspace.json", resolution: "manual", content: "{not json" }), /workspace settings are not valid/i);
    const mergedText = JSON.stringify({ name: "Merged", readonly: false }, null, 2) + "\n";
    assert.equal(resolveConflict(b, { path: "workspace.json", resolution: "manual", content: mergedText }).merged, true);
    assert.match(readFileSync(join(b, "workspace.json"), "utf8"), /Merged/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("page revisions list commits by author, show diffs and restore a past version", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-revisions-"));
  try {
    const remote = makeBareRemote(dir);
    const root = join(dir, "ws");
    seedWorkspace(root);
    initGitWorkspace(root, { remoteUrl: remote });
    const docPath = join(root, "docs", "DOC-1.md");
    writeFileSync(docPath, "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nfirst edit\n");
    git(root, ["add", "docs/DOC-1.md"]);
    git(root, ["-c", "user.name=Alice", "-c", "user.email=alice@example.com", "commit", "-m", "First edit"]);
    writeFileSync(docPath, "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nsecond edit\n");
    git(root, ["add", "docs/DOC-1.md"]);
    git(root, ["-c", "user.name=Bob", "-c", "user.email=bob@example.com", "commit", "-m", "Second edit"]);

    const commits = listFileHistory(root, "docs/DOC-1.md");
    assert.ok(commits.length >= 3, JSON.stringify(commits));
    assert.equal(commits[0]!.subject, "Second edit");
    assert.equal(commits[0]!.author, "Bob");
    assert.equal(commits[1]!.subject, "First edit");
    assert.equal(commits[1]!.author, "Alice");
    assert.match(commits[0]!.date, /^\d{4}-\d{2}-\d{2}T/);

    const diff = fileCommitDiff(root, "docs/DOC-1.md", commits[0]!.hash);
    assert.match(diff, /^\+second edit$/m);
    assert.match(diff, /^-first edit$/m);
    const firstDiff = fileCommitDiff(root, "docs/DOC-1.md", commits[1]!.hash);
    assert.match(firstDiff, /^\+first edit$/m);
    const firstFull = fileAtCommit(root, "docs/DOC-1.md", commits[1]!.hash);
    assert.match(firstFull, /^---\nid: DOC-1/m);
    assert.match(firstFull, /first edit/);
    assert.doesNotMatch(firstFull, /second edit/);
    const previousSecond = previousFileAtCommit(root, "docs/DOC-1.md", commits[0]!.hash);
    assert.match(previousSecond ?? "", /first edit/);
    assert.doesNotMatch(previousSecond ?? "", /second edit/);
    assert.equal(previousFileAtCommit(root, "docs/DOC-1.md", commits[commits.length - 1]!.hash), null);

    // Restoring writes the old file into the working tree without committing.
    const headBefore = git(root, ["rev-parse", "HEAD"]);
    const restored = restoreFileVersion(root, "docs/DOC-1.md", commits[2]!.hash);
    assert.equal(restored.ok, true);
    assert.equal(git(root, ["rev-parse", "HEAD"]), headBefore);
    const text = readFileSync(docPath, "utf8");
    assert.match(text, /base/);
    assert.doesNotMatch(text, /second edit/);
    assert.match(git(root, ["status", "--porcelain"]), /M docs\/DOC-1\.md/);

    assert.throws(() => listFileHistory(root, "../outside.md"), /path/i);
    assert.throws(() => restoreFileVersion(root, "docs/DOC-1.md", "--help"), /commit/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("database revisions list only commits touching that table and diff its change files", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-db-revisions-"));
  try {
    const remote = makeBareRemote(dir);
    const root = join(dir, "ws");
    seedWorkspace(root);
    initGitWorkspace(root, { remoteUrl: remote });
    const writeSegment = (name: string, header: any, ops: any[]) => {
      writeFileSync(join(root, "log", name), [JSON.stringify(header), ...ops.map((o) => JSON.stringify(o))].join("\n") + "\n");
    };
    writeSegment("100-a.ndjson", { segment_id: "seg-a", sha256: "x" }, [
      { entity_id: "TBL-T", entity_type: "table", op: "upsert", fields: { name: "Tasks" } },
      { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { table_id: "TBL-T", title: "One" } },
    ]);
    git(root, ["add", "log/100-a.ndjson"]);
    git(root, ["-c", "user.name=Alice", "-c", "user.email=alice@example.com", "commit", "-m", "Add tasks table"]);

    writeSegment("200-b.ndjson", { segment_id: "seg-b", sha256: "y" }, [
      { entity_id: "ROW-1", entity_type: "row", op: "upsert", fields: { title: "Two" } },
    ]);
    git(root, ["add", "log/200-b.ndjson"]);
    git(root, ["-c", "user.name=Bob", "-c", "user.email=bob@example.com", "commit", "-m", "Edit task row"]);

    writeSegment("300-c.ndjson", { segment_id: "seg-c", sha256: "z" }, [
      { entity_id: "TBL-O", entity_type: "table", op: "upsert", fields: { name: "Other" } },
      { entity_id: "ROW-2", entity_type: "row", op: "upsert", fields: { table_id: "TBL-O", title: "Other row" } },
    ]);
    git(root, ["add", "log/300-c.ndjson"]);
    git(root, ["-c", "user.name=Carol", "-c", "user.email=carol@example.com", "commit", "-m", "Add other table"]);

    const commits = listDatabaseHistory(root, "TBL-T");
    assert.deepEqual(commits.map((c) => c.subject), ["Edit task row", "Add tasks table"]);
    assert.equal(commits[0]!.author, "Bob");
    const editDiff = databaseCommitDiff(root, "TBL-T", commits[0]!.hash);
    assert.match(editDiff, /ROW-1/);
    assert.match(editDiff, /Two/);
    assert.doesNotMatch(editDiff, /TBL-O|ROW-2/);
    const addDiff = databaseCommitDiff(root, "TBL-T", commits[1]!.hash);
    assert.match(addDiff, /TBL-T/);
    assert.match(addDiff, /ROW-1/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("row revisions include page edits and row property changes with snapshots", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-row-revisions-"));
  try {
    const remote = makeBareRemote(dir);
    const root = join(dir, "ws");
    seedWorkspace(root);
    initGitWorkspace(root, { remoteUrl: remote });
    const rowPage = join(root, "docs", "DOC-ROW-1.md");
    writeFileSync(rowPage, "---\nid: DOC-ROW-1\ntitle: Tobias Aaker\nrow: ROW-1\nparent: TBL-T\n---\n# Notes\n\nStarter note.\n");
    git(root, ["add", "docs/DOC-ROW-1.md"]);
    git(root, ["-c", "user.name=Alice", "-c", "user.email=alice@example.com", "commit", "-m", "Add row page"]);

    const writeSegment = (name: string, ops: any[]) => {
      writeFileSync(join(root, "log", name), [
        JSON.stringify({ segment_id: `seg-${name}`, sha256: "x" }),
        ...ops.map((o) => JSON.stringify(o)),
      ].join("\n") + "\n");
    };
    writeSegment("100-emp.ndjson", [
      { entity_id: "TBL-T", entity_type: "table", op: "upsert", hlc: "2026-12-22T10:00:00Z-0001-n1", node_id: "n1", fields: { name: "Employees" } },
      { entity_id: "ROW-1", entity_type: "row", op: "upsert", hlc: "2026-12-22T10:00:01Z-0001-n1", node_id: "n1", fields: { table_id: "TBL-T", title: "Tobias Aaker", email: "tobias.aaker@example.com" } },
    ]);
    git(root, ["add", "log/100-emp.ndjson"]);
    git(root, ["-c", "user.name=Bob", "-c", "user.email=bob@example.com", "commit", "-m", "Add employee"]);

    writeSegment("200-emp.ndjson", [
      { entity_id: "ROW-1", entity_type: "row", op: "upsert", hlc: "2026-12-22T11:00:00Z-0001-n1", node_id: "n1", fields: { title: "Tobias Aakerson", email: "tobias.aakerson@example.com" } },
    ]);
    git(root, ["add", "log/200-emp.ndjson"]);
    git(root, ["-c", "user.name=Bob", "-c", "user.email=bob@example.com", "commit", "-m", "Rename employee and email"]);

    writeFileSync(rowPage, "---\nid: DOC-ROW-1\ntitle: Tobias Aakerson\nrow: ROW-1\nparent: TBL-T\n---\n# Notes\n\nStarter note, updated.\n");
    git(root, ["add", "docs/DOC-ROW-1.md"]);
    git(root, ["-c", "user.name=Carol", "-c", "user.email=carol@example.com", "commit", "-m", "Update row note"]);

    const history = listRowHistory(root, { path: "docs/DOC-ROW-1.md", tableId: "TBL-T", rowId: "ROW-1" });
    assert.deepEqual(history.map((c) => c.subject), ["Update row note", "Rename employee and email", "Add employee", "Add row page"]);
    const rename = history.find((c) => c.subject === "Rename employee and email")!;
    assert.equal(rename.rowChanged, true);
    assert.equal(rename.pageChanged, false);
    const note = history.find((c) => c.subject === "Update row note")!;
    assert.equal(note.pageChanged, true);
    assert.equal(note.rowChanged, false);

    const snap = rowAtCommit(root, "TBL-T", "ROW-1", rename.hash);
    assert.equal(snap.fields.title, "Tobias Aakerson");
    assert.equal(snap.fields.email, "tobias.aakerson@example.com");
    assert.equal(snap.previous?.fields.title, "Tobias Aaker");
    assert.equal(snap.previous?.fields.email, "tobias.aaker@example.com");
    const diff = rowCommitDiff(root, "TBL-T", "ROW-1", rename.hash);
    assert.match(diff, /Tobias Aakerson/);
    assert.match(diff, /ROW-1/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("git config stores the auto-check interval (default 5, manual 0, clamped 1-60)", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-interval-"));
  try {
    seedWorkspace(dir);
    assert.equal(readGitConfig(dir).autoCheckMinutes, 5);
    assert.equal(gitStatus(dir).autoCheckMinutes, 5);
    assert.equal(writeGitConfig(dir, { autoCheckMinutes: 0 }).autoCheckMinutes, 0);
    assert.equal(writeGitConfig(dir, { autoCheckMinutes: 1 }).autoCheckMinutes, 1);
    assert.equal(writeGitConfig(dir, { autoCheckMinutes: 999 }).autoCheckMinutes, 60);
    assert.equal(writeGitConfig(dir, { autoCheckMinutes: -5 }).autoCheckMinutes, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("checkRemoteUpdate fetches and reports a branch behind the remote", { skip: !hasGit }, async () => {
  const { checkRemoteUpdate } = await import("../electron/git-workspace.js");
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-autocheck-"));
  try {
    const remote = makeBareRemote(dir);
    const root = join(dir, "ws");
    seedWorkspace(root);
    initGitWorkspace(root, { remoteUrl: remote });
    pushWorkspace(root);
    const other = join(dir, "other");
    cloneGitWorkspace({ dest: other, remoteUrl: remote });
    writeFileSync(join(other, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nremote update\n");
    pushWorkspace(other);
    assert.equal(gitStatus(root).behind, 0);
    const res = checkRemoteUpdate(root);
    assert.equal(res.ok, true);
    assert.equal(res.status?.behind, 1);
    assert.equal(gitStatus(root).behind, 1, "fetch updated the tracking ref");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("new and cloned Git workspaces default all file formats off but preserve explicit content settings", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-content-"));
  try {
    const remote = makeBareRemote(dir);
    const root = join(dir, "ws");
    seedWorkspace(root);
    initGitWorkspace(root, { remoteUrl: remote });
    const meta = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8"));
    assert.deepEqual(meta.content.allowed_file_formats, [], "new Git workspaces start with all file formats off");
    const tracked = git(root, ["ls-files"]).split(/\r?\n/);
    assert.ok(tracked.includes("workspace.json"));

    // Cloning keeps the committed content policy.
    pushWorkspace(root);
    const cloneDir = join(dir, "clone");
    cloneGitWorkspace({ dest: cloneDir, remoteUrl: remote });
    const cloned = JSON.parse(readFileSync(join(cloneDir, "workspace.json"), "utf8"));
    assert.deepEqual(cloned.content.allowed_file_formats, []);

    // Explicit content settings are never overwritten when enabling Git.
    const root2 = join(dir, "ws2");
    seedWorkspace(root2);
    const original = { name: "Git Test", readonly: false, content: { allow_emojis: false, allowed_file_formats: ["images", "documents"] } };
    writeFileSync(join(root2, "workspace.json"), JSON.stringify(original, null, 2) + "\n");
    initGitWorkspace(root2, { remoteUrl: remote });
    const kept = JSON.parse(readFileSync(join(root2, "workspace.json"), "utf8"));
    assert.deepEqual(kept.content, original.content);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("git config stores the auto-sync interval (default 2, 1/2/5/10/30/60 supported, clamped 1-60)", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-autosync-config-"));
  try {
    seedWorkspace(dir);
    assert.deepEqual([...AUTO_SYNC_INTERVALS], [1, 2, 5, 10, 30, 60]);
    assert.equal(readGitConfig(dir).autoSyncMinutes, 2);
    assert.equal(gitStatus(dir).autoSyncMinutes, 2);
    assert.equal(readGitConfig(dir).syncOnChange, false);
    assert.equal(gitStatus(dir).syncOnChange, false);
    assert.equal(writeGitConfig(dir, { syncOnChange: true }).syncOnChange, true);
    assert.equal(gitStatus(dir).syncOnChange, true);
    assert.equal(writeGitConfig(dir, { syncOnChange: false }).syncOnChange, false);
    for (const n of [1, 2, 5, 10, 30, 60]) assert.equal(writeGitConfig(dir, { autoSyncMinutes: n }).autoSyncMinutes, n);
    assert.equal(writeGitConfig(dir, { autoSyncMinutes: 0 }).autoSyncMinutes, 0);
    assert.equal(writeGitConfig(dir, { autoSyncMinutes: 999 }).autoSyncMinutes, 60);
    assert.equal(writeGitConfig(dir, { autoSyncMinutes: -5 }).autoSyncMinutes, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("autoSyncWorkspace skips unchanged repos and syncs only when local or remote changed", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-autosync-"));
  try {
    const remote = makeBareRemote(dir);
    const root = join(dir, "ws");
    seedWorkspace(root);
    initGitWorkspace(root, { remoteUrl: remote });
    pushWorkspace(root);
    const head0 = git(root, ["rev-parse", "HEAD"]);

    // Nothing changed locally or remotely: no commit, pull or push.
    const unchanged = autoSyncWorkspace(root);
    assert.equal(unchanged.ok, true, JSON.stringify(unchanged));
    assert.equal(unchanged.skipped, true, JSON.stringify(unchanged));
    assert.equal(unchanged.reason, "unchanged");
    assert.equal(unchanged.committed, false);
    assert.equal(unchanged.pulled, false);
    assert.equal(unchanged.pushed, false);
    assert.equal(git(root, ["rev-parse", "HEAD"]), head0);

    // Local change only: auto-commit and push.
    writeFileSync(join(root, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nlocal auto-sync change\n");
    const local = autoSyncWorkspace(root);
    assert.equal(local.ok, true, JSON.stringify(local));
    assert.equal(local.skipped, false);
    assert.equal(local.committed, true);
    assert.equal(local.pushed, true);
    assert.equal(local.pulled, false);
    assert.equal(local.changed, true);
    assert.equal(gitStatus(root).dirty, false);
    assert.equal(git(root, ["rev-parse", "origin/main"]), git(root, ["rev-parse", "HEAD"]));
    assert.match(git(remote, ["show", "main:docs/DOC-1.md"]), /local auto-sync change/);

    // Remote change only: fetch and pull, no new local push needed.
    const other = join(dir, "other");
    cloneGitWorkspace({ dest: other, remoteUrl: remote });
    writeFileSync(join(other, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nremote auto-sync change\n");
    pushWorkspace(other);
    const remoteChanged = autoSyncWorkspace(root);
    assert.equal(remoteChanged.ok, true, JSON.stringify(remoteChanged));
    assert.equal(remoteChanged.skipped, false);
    assert.equal(remoteChanged.pulled, true);
    assert.equal(remoteChanged.committed, false);
    assert.equal(remoteChanged.pushed, false);
    assert.equal(remoteChanged.changed, true);
    assert.match(readFileSync(join(root, "docs", "DOC-1.md"), "utf8"), /remote auto-sync change/);
    assert.equal(gitStatus(root).dirty, false);
    assert.equal(gitStatus(root).behind, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("local-only git workspaces keep revision history without remote sync", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-local-only-"));
  try {
    const root = join(dir, "ws");
    seedWorkspace(root);
    const init = initGitWorkspace(root, {});
    assert.equal(init.status.repo, true);
    assert.equal(init.status.remoteUrl, "");
    assert.equal(init.status.branch, "main");
    assert.equal(init.status.autoSyncMinutes, 2, "new Git workspaces default to auto-version every 2 minutes");
    assert.equal(init.status.dirty, false);
    assert.equal(git(root, ["remote"]), "", "no origin remote is added");
    const head0 = git(root, ["rev-parse", "HEAD"]);

    // Clean local repo: auto-version is skipped.
    const clean = autoSyncWorkspace(root);
    assert.equal(clean.ok, true, JSON.stringify(clean));
    assert.equal(clean.skipped, true);
    assert.equal(clean.committed, false);
    assert.equal(clean.localOnly, true);
    assert.equal(git(root, ["rev-parse", "HEAD"]), head0);

    // Dirty local repo: auto-version commits locally without remote sync.
    writeFileSync(join(root, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nlocal version\n");
    const saved = autoSyncWorkspace(root);
    assert.equal(saved.ok, true, JSON.stringify(saved));
    assert.equal(saved.committed, true);
    assert.equal(saved.localOnly, true);
    assert.equal(saved.pulled, false);
    assert.equal(saved.pushed, false);
    assert.equal(gitStatus(root).dirty, false);
    assert.notEqual(git(root, ["rev-parse", "HEAD"]), head0);
    assert.match(git(root, ["log", "-1", "--format=%s"]), /version|Baseless/i);

    // Remote-only actions remain unavailable without an origin.
    assert.throws(() => testGitConnection(root), /no Git remote/);
    assert.throws(() => pushWorkspace(root), /no Git remote/);
    assert.throws(() => pullWorkspace(root), /no Git remote/);

    // Manual sync also works as a local commit.
    writeFileSync(join(root, "docs", "DOC-1.md"), "---\nid: DOC-1\ntitle: \"Home\"\n---\n# Home\n\nmanual version\n");
    const synced = syncWorkspace(root);
    assert.equal(synced.ok, true, JSON.stringify(synced));
    assert.equal(synced.localOnly, true);
    assert.equal(synced.committed, true);
    assert.equal(gitStatus(root).dirty, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("closeBranch merges the current branch into main and deletes it", { skip: !hasGit }, () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-git-close-branch-"));
  try {
    const root = join(dir, "ws");
    seedWorkspace(root);
    initGitWorkspace(root, {});
    createBranch(root, "feature");
    writeFileSync(join(root, "docs", "DOC-FEATURE.md"), "---\nid: DOC-FEATURE\ntitle: \"Feature\"\n---\n# Feature\n");
    const closed = closeBranch(root, "feature");
    assert.equal(closed.ok, true, JSON.stringify(closed));
    assert.equal(closed.closed, "feature");
    assert.equal(closed.merged_into, "main");
    assert.equal(gitStatus(root).branch, "main");
    assert.equal(existsSync(join(root, "docs", "DOC-FEATURE.md")), true);
    assert.ok(!listBranches(root).local.includes("feature"), "closed branch is deleted");
    assert.throws(() => closeBranch(root, "main"), /cannot close/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
