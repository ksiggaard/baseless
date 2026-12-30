import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  DEFAULT_BRANCH, authModeForUrl, currentBranch, ensureIdentity, ensureMetaFiles, gitConfigPath,
  gitConfigUserName, gitStatus, isGitRepo, readGitConfig, remoteUrlOf, runGit,
  runGitIn, sanitizeConfig, setRemote, writeGitConfig, workspaceMediaExcluded,
} from "./git-core.js";
import { conflictResult, pausedMergeResult } from "./git-conflicts.js";

export {
  DEFAULT_BRANCH, AUTO_SYNC_INTERVALS, DEFAULT_AUTO_SYNC_MINUTES,
  gitConfigPath, readGitConfig, writeGitConfig, authModeForUrl, expandKeyPath,
  shellQuote, sshCommandForKey, gitEnv, friendlyGitError, gitAvailable, isGitRepo,
  gitConfigUserName, syncMediaGitIgnore, gitStatus,
} from "./git-core.js";
export { conflictPaths, listConflicts, resolveConflict, abortMerge } from "./git-conflicts.js";
export {
  listFileHistory, fileCommitDiff, fileAtCommit, previousFileAtCommit, restoreFileVersion,
  listDatabaseHistory, databaseCommitDiff, rowAtCommit, rowCommitDiff, listRowHistory,
} from "./git-history.js";

export function commitPending(root, message = "Sync from Baseless") {
  const paused = pausedMergeResult(root);
  if (paused) throw new Error(paused.error);
  ensureMetaFiles(root);
  runGit(root, ["add", "-A"]);
  const diff = runGit(root, ["diff", "--cached", "--quiet"], { allowFail: true });
  if (diff.ok) return { committed: false, status: gitStatus(root) };
  ensureIdentity(root);
  runGit(root, ["commit", "-m", message]);
  return { committed: true, status: gitStatus(root) };
}

export function configureGitWorkspace(root, patch = {}) {
  const cur = readGitConfig(root);
  const next = sanitizeConfig({ ...cur, ...patch });
  if (!next.auth && next.remoteUrl) next.auth = authModeForUrl(next.remoteUrl) || "";
  writeGitConfig(root, next);
  if (isGitRepo(root)) {
    if (next.remoteUrl) setRemote(root, next.remoteUrl);
    else if (remoteUrlOf(root)) runGit(root, ["remote", "remove", "origin"], { allowFail: true });
  }
  return gitStatus(root);
}

/** New Git-enabled workspaces default to allowing no file formats (to keep
 *  repository history small). An explicit `content.allowed_file_formats`
 *  policy in workspace.json is always preserved. */
function ensureGitContentDefaults(root) {
  const p = join(root, "workspace.json");
  if (!existsSync(p)) return;
  let doc;
  try { doc = JSON.parse(readFileSync(p, "utf8")); } catch { return; }
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return;
  const content = doc.content && typeof doc.content === "object" && !Array.isArray(doc.content) ? doc.content : null;
  if (content && Array.isArray(content.allowed_file_formats)) return;
  doc.content = { ...(content || {}), allowed_file_formats: [] };
  writeFileSync(p, JSON.stringify(doc, null, 2) + "\n");
}

export function initGitWorkspace(root, opts = {}) {
  if (!existsSync(root)) throw new Error("workspace folder not found");
  const branch = String(opts.branch || DEFAULT_BRANCH).trim() || DEFAULT_BRANCH;
  if (!isGitRepo(root)) runGitIn(root, ["init", "-b", branch], readGitConfig(root));
  ensureGitContentDefaults(root);
  ensureMetaFiles(root);
  ensureIdentity(root);
  const remoteUrl = String(opts.remoteUrl || "").trim();
  const auth = opts.auth || authModeForUrl(remoteUrl) || "";
  writeGitConfig(root, { remoteUrl, branch, auth, sshKeyPath: opts.sshKeyPath || "", autoPull: opts.autoPull === true, syncOnChange: opts.syncOnChange === true, autoSyncMinutes: opts.autoSyncMinutes, autoCheckMinutes: opts.autoCheckMinutes });
  if (remoteUrl) setRemote(root, remoteUrl);
  commitPending(root, "Initial Baseless workspace");
  return { ok: true, status: gitStatus(root) };
}

export function cloneGitWorkspace({ dest, remoteUrl, branch = DEFAULT_BRANCH, auth = "", sshKeyPath = "", syncOnChange, autoSyncMinutes, autoCheckMinutes } = {}) {
  if (!dest) throw new Error("destination folder is required");
  const url = String(remoteUrl || "").trim();
  if (!url) throw new Error("remote URL is required");
  if (existsSync(dest) && readdirSync(dest).length > 0) throw new Error("destination folder is not empty");
  if (!existsSync(dirname(resolve(dest)))) throw new Error("destination parent folder does not exist");
  const br = String(branch || DEFAULT_BRANCH).trim() || DEFAULT_BRANCH;
  const cfg = { remoteUrl: url, branch: br, auth: auth || authModeForUrl(url) || "", sshKeyPath, syncOnChange, autoSyncMinutes, autoCheckMinutes };
  runGitIn(dirname(resolve(dest)), ["clone", "--branch", br, "--single-branch", "--", url, dest], cfg);
  ensureMetaFiles(dest);
  writeGitConfig(dest, cfg);
  return { ok: true, status: gitStatus(dest) };
}

export function testGitConnection(root) {
  const status = gitStatus(root);
  if (!status.repo) throw new Error("workspace is not a Git repository");
  if (!status.remoteUrl) throw new Error("no Git remote URL is configured");
  runGit(root, ["ls-remote", "--heads", "origin"], { allowFail: false });
  return { ok: true, remoteUrl: status.remoteUrl };
}

export function fetchRemote(root) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  if (!remoteUrlOf(root)) throw new Error("no Git remote URL is configured");
  runGit(root, ["fetch", "--prune", "origin"]);
}

/** Background online check: fetch the remote (no merge/push) and return the
 *  updated ahead/behind status. Never throws so a periodic check can fail
 *  quietly while offline. */
export function checkRemoteUpdate(root) {
  if (!isGitRepo(root)) return { ok: false, error: "workspace is not a Git repository" };
  if (!remoteUrlOf(root)) return { ok: false, error: "no Git remote URL is configured" };
  try {
    runGit(root, ["fetch", "--prune", "--quiet", "origin"]);
    return { ok: true, status: gitStatus(root) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e), status: gitStatus(root) };
  }
}


export function pullWorkspace(root) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  if (!remoteUrlOf(root)) throw new Error("no Git remote URL is configured");
  const paused = pausedMergeResult(root);
  if (paused) return paused;
  commitPending(root, "Auto-commit before pull");
  fetchRemote(root);
  const branch = currentBranch(root) || readGitConfig(root).branch || DEFAULT_BRANCH;
  const remoteRef = `refs/remotes/origin/${branch}`;
  const exists = runGit(root, ["rev-parse", "--verify", "--quiet", remoteRef], { allowFail: true }).ok;
  if (!exists) throw new Error(`remote branch '${branch}' not found`);
  const res = runGit(root, ["merge", "--no-edit", `origin/${branch}`], { allowFail: true });
  if (!res.ok) return conflictResult(root, res);
  return { ok: true, status: gitStatus(root) };
}

export function pushWorkspace(root) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  if (!remoteUrlOf(root)) throw new Error("no Git remote URL is configured");
  const paused = pausedMergeResult(root);
  if (paused) return paused;
  commitPending(root, "Sync from Baseless");
  const res = runGit(root, ["push", "-u", "origin", "HEAD"], { allowFail: true });
  if (!res.ok) {
    const err = res.error || "git push failed";
    if (/rejected|non-fast-forward|fetch first/i.test(err)) throw new Error("Remote has newer changes — Pull before pushing.\n" + err);
    if (/authentication|permission denied|could not read Username|publickey/i.test(err)) throw new Error("Git authentication failed. Check your remote URL, credentials or SSH key.\n" + err);
    throw new Error(err);
  }
  return { ok: true, status: gitStatus(root) };
}

export function syncWorkspace(root) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  if (!remoteUrlOf(root)) {
    const paused = pausedMergeResult(root);
    if (paused) return paused;
    const committed = commitPending(root, "Version from Baseless");
    return { ok: true, localOnly: true, skipped: !committed.committed, changed: committed.committed, committed: committed.committed, pulled: false, pushed: false, status: gitStatus(root) };
  }
  const pulled = pullWorkspace(root);
  if (!pulled.ok) return pulled;
  const pushed = pushWorkspace(root);
  return pushed;
}

/** Background auto-sync: fetch to check for remote changes and sync only when
 *  the working tree, ahead or behind state actually changed. Returns
 *  `{ok:true, skipped:true, reason:"unchanged", ...}` when there is nothing to
 *  do; failures are returned (not thrown) so periodic timers stay quiet. */
export function autoSyncWorkspace(root) {
  const statusNow = () => gitStatus(root);
  try {
    if (!isGitRepo(root)) return { ok: false, error: "workspace is not a Git repository", status: statusNow() };
    if (!remoteUrlOf(root)) {
      const paused = pausedMergeResult(root);
      if (paused) return { ...paused, changed: false, committed: false, pulled: false, pushed: false, localOnly: true };
      const before = gitStatus(root);
      if (!before.dirty) {
        return { ok: true, skipped: true, reason: "unchanged", changed: false, committed: false, pulled: false, pushed: false, localOnly: true, status: before };
      }
      const c = commitPending(root, "Auto-version from Baseless");
      return { ok: true, skipped: false, changed: !!c.committed, committed: !!c.committed, pulled: false, pushed: false, localOnly: true, status: gitStatus(root) };
    }
    const paused = pausedMergeResult(root);
    if (paused) return { ...paused, changed: false, committed: false, pulled: false, pushed: false };
    const before = gitStatus(root);
    fetchRemote(root);
    const fetched = gitStatus(root);
    const changed = before.dirty || fetched.ahead > 0 || fetched.behind > 0;
    if (!changed) {
      return { ok: true, skipped: true, reason: "unchanged", changed: false, committed: false, pulled: false, pushed: false, status: fetched };
    }
    let committed = false;
    let pulled = false;
    let pushed = false;
    if (before.dirty) {
      const c = commitPending(root, "Auto-sync from Baseless");
      committed = !!c.committed;
    }
    if (gitStatus(root).behind > 0) {
      const pr = pullWorkspace(root);
      if (!pr.ok) return { ...pr, changed: committed || pulled || pushed, committed, pulled, pushed };
      pulled = true;
    }
    if (gitStatus(root).ahead > 0) {
      const pu = pushWorkspace(root);
      if (!pu.ok) return { ...pu, changed: committed || pulled || pushed, committed, pulled, pushed };
      pushed = true;
    }
    return { ok: true, skipped: false, changed: committed || pulled || pushed, committed, pulled, pushed, status: gitStatus(root) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e), status: statusNow() };
  }
}

export function listBranches(root) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const current = currentBranch(root);
  const local = String(runGit(root, ["branch", "--format=%(refname:short)"], { allowFail: true }).stdout || "")
    .split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const remote = String(runGit(root, ["branch", "-r", "--format=%(refname:short)"], { allowFail: true }).stdout || "")
    .split(/\r?\n/).map((s) => s.trim())
    .filter((b) => b && !b.endsWith("/HEAD"))
    .map((b) => b.replace(/^[^/]+\//, ""));
  return { current, local, remote: [...new Set(remote.filter((b) => !local.includes(b)))] };
}

export function createBranch(root, name) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const paused = pausedMergeResult(root);
  if (paused) return paused;
  const branch = String(name || "").trim();
  if (!branch) throw new Error("branch name is required");
  const valid = runGit(root, ["check-ref-format", "--branch", branch], { allowFail: true });
  if (!valid.ok) throw new Error(`invalid branch name '${branch}'`);
  commitPending(root, "Auto-commit before creating branch");
  runGit(root, ["checkout", "-b", branch]);
  return { ok: true, status: gitStatus(root), branches: listBranches(root) };
}

export function checkoutBranch(root, name) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const paused = pausedMergeResult(root);
  if (paused) return paused;
  const branch = String(name || "").trim();
  if (!branch) throw new Error("branch name is required");
  commitPending(root, "Auto-commit before switching branch");
  const local = runGit(root, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], { allowFail: true }).ok;
  if (local) {
    runGit(root, ["checkout", branch]);
  } else {
    const remote = runGit(root, ["show-ref", "--verify", "--quiet", `refs/remotes/origin/${branch}`], { allowFail: true }).ok;
    if (!remote) throw new Error(`branch '${branch}' not found`);
    runGit(root, ["checkout", "-b", branch, "--track", `origin/${branch}`]);
  }
  return { ok: true, status: gitStatus(root), branches: listBranches(root) };
}

export function mergeBranch(root, name) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const paused = pausedMergeResult(root);
  if (paused) return paused;
  const branch = String(name || "").trim();
  if (!branch) throw new Error("branch name is required");
  commitPending(root, "Auto-commit before merge");
  const local = runGit(root, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], { allowFail: true }).ok;
  let ref = branch;
  if (!local) {
    const remote = runGit(root, ["show-ref", "--verify", "--quiet", `refs/remotes/origin/${branch}`], { allowFail: true }).ok;
    if (!remote) throw new Error(`branch '${branch}' not found`);
    ref = `origin/${branch}`;
  }
  const res = runGit(root, ["merge", "--no-ff", "--no-edit", ref], { allowFail: true });
  if (!res.ok) return conflictResult(root, res);
  return { ok: true, status: gitStatus(root) };
}

/** Close a feature branch: commit its pending changes, switch to main, merge
 *  the branch into main and delete the local branch. Refuses to close main. */
export function closeBranch(root, name = "") {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const paused = pausedMergeResult(root);
  if (paused) return paused;
  const branch = String(name || "").trim() || currentBranch(root);
  if (!branch) throw new Error("branch name is required");
  const main = DEFAULT_BRANCH;
  if (branch === main) throw new Error("cannot close the main branch");
  const branchLocal = runGit(root, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], { allowFail: true }).ok;
  const branchRemote = runGit(root, ["show-ref", "--verify", "--quiet", `refs/remotes/origin/${branch}`], { allowFail: true }).ok;
  if (!branchLocal && !branchRemote) throw new Error(`branch '${branch}' not found`);
  commitPending(root, `Auto-commit before closing ${branch}`);
  if (currentBranch(root) !== main) {
    const mainLocal = runGit(root, ["show-ref", "--verify", "--quiet", `refs/heads/${main}`], { allowFail: true }).ok;
    if (mainLocal) {
      runGit(root, ["checkout", main]);
    } else {
      const mainRemote = runGit(root, ["show-ref", "--verify", "--quiet", `refs/remotes/origin/${main}`], { allowFail: true }).ok;
      if (!mainRemote) throw new Error(`branch '${main}' not found`);
      runGit(root, ["checkout", "-b", main, "--track", `origin/${main}`]);
    }
  }
  const ref = branchLocal ? branch : `origin/${branch}`;
  const res = runGit(root, ["merge", "--no-ff", "--no-edit", ref], { allowFail: true });
  if (!res.ok) return conflictResult(root, res);
  if (branchLocal) runGit(root, ["branch", "-d", branch], { allowFail: true });
  return { ok: true, closed: branch, merged_into: main, status: gitStatus(root), branches: listBranches(root) };
}

