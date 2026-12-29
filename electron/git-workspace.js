// Git-based workspace hosting and sync (opt-in per workspace).
//
// The workspace folder is an ordinary Git working tree. Per-machine Git
// settings live in `.baseless/git.json` (never committed): remote URL,
// branch (default main), auth mode (https/ssh) and an optional SSH key path.
// HTTPS delegates credentials to the system Git credential helper; SSH uses
// the system OpenSSH client with an optional RSA/ed25519/ECDSA key file.
//
// Node-only module (Electron main process + tests); no Electron imports.

import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";

export const DEFAULT_BRANCH = "main";
const CONFIG_REL = ".baseless/git.json";
const IGNORE_LINES = ["local/", ".baseless/", "*.sqlite*", ".DS_Store", "Thumbs.db"];
const MEDIA_IGNORE_BEGIN = "# Baseless media library (kept out of Git)";
const MEDIA_IGNORE_END = "# End Baseless media library";
const ATTRIBUTE_LINES = [
  "* text=auto eol=lf",
  "*.png binary",
  "*.jpg binary",
  "*.jpeg binary",
  "*.gif binary",
  "*.webp binary",
  "*.ico binary",
  "*.pdf binary",
];

export function gitConfigPath(root) {
  return join(root, CONFIG_REL);
}

/** UI presets for background Git auto-sync intervals (minutes). */
export const AUTO_SYNC_INTERVALS = [1, 2, 5, 10, 30, 60];
export const DEFAULT_AUTO_SYNC_MINUTES = 2;

function normalizeAutoSyncMinutes(v) {
  if (v === undefined || v === null || v === "") return DEFAULT_AUTO_SYNC_MINUTES;
  if (v === false) return 0;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "off" || s === "manual" || s === "none" || s === "false" || s === "0") return 0;
  }
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(1, Math.min(60, Math.round(n)));
}

function normalizeAutoCheckMinutes(v) {
  if (v === 0 || v === "0" || v === false) return 0;
  if (v === undefined || v === null || v === "") return 5;
  const n = Number(v);
  if (!Number.isFinite(n)) return 5;
  if (n <= 0) return 0;
  return Math.max(1, Math.min(60, Math.round(n)));
}

function sanitizeConfig(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  return {
    remoteUrl: typeof o.remoteUrl === "string" ? o.remoteUrl.trim() : "",
    branch: typeof o.branch === "string" && o.branch.trim() ? o.branch.trim() : DEFAULT_BRANCH,
    auth: o.auth === "ssh" || o.auth === "https" ? o.auth : "",
    sshKeyPath: typeof o.sshKeyPath === "string" ? o.sshKeyPath.trim() : "",
    autoPull: o.autoPull === true,
    syncOnChange: o.syncOnChange === true,
    autoSyncMinutes: normalizeAutoSyncMinutes(o.autoSyncMinutes),
    autoCheckMinutes: normalizeAutoCheckMinutes(o.autoCheckMinutes),
  };
}

export function readGitConfig(root) {
  try {
    return sanitizeConfig(JSON.parse(readFileSync(gitConfigPath(root), "utf8")));
  } catch {
    return sanitizeConfig({});
  }
}

export function writeGitConfig(root, patch = {}) {
  const next = sanitizeConfig({ ...readGitConfig(root), ...patch });
  mkdirSync(join(root, ".baseless"), { recursive: true });
  writeFileSync(gitConfigPath(root), JSON.stringify(next, null, 2) + "\n");
  return next;
}

/** Infer auth transport from a remote URL. */
export function authModeForUrl(url) {
  const s = String(url || "").trim();
  if (/^https?:\/\//i.test(s)) return "https";
  if (/^ssh:\/\//i.test(s) || /^[^@\s]+@[^:\s]+:.+/.test(s)) return "ssh";
  return null;
}

export function expandKeyPath(keyPath, home = homedir()) {
  const s = String(keyPath || "").trim();
  if (!s) return "";
  if (s === "~") return home;
  if (s.startsWith("~/") || s.startsWith("~\\")) return join(home, s.slice(2));
  return s;
}

/** POSIX single-quote escaping for values embedded in GIT_SSH_COMMAND. */
export function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

/** OpenSSH command string for an explicit private key file. Works for RSA,
 *  ed25519 and ECDSA OpenSSH keys. BatchMode avoids hanging a GUI app on a
 *  passphrase prompt; passphrase-protected keys should be in ssh-agent. */
export function sshCommandForKey(keyPath, home = homedir()) {
  const p = expandKeyPath(keyPath, home);
  if (!p) return "";
  return `ssh -i ${shellQuote(p)} -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new`;
}

/** Environment for spawnSync(git). Never exposes key contents; only its path. */
export function gitEnv({ auth = "", sshKeyPath = "", env = process.env } = {}) {
  const out = { ...env, GIT_TERMINAL_PROMPT: "0" };
  if (auth === "ssh" && sshKeyPath) {
    out.GIT_SSH_COMMAND = sshCommandForKey(sshKeyPath);
  }
  return out;
}

function gitBin() {
  return process.env.BASELESS_GIT || "git";
}

function cleanGitError(text) {
  return String(text || "").trim().split(/\r?\n/).filter(Boolean).slice(0, 8).join("\n");
}

/** Turn raw Git transport errors into guidance that explains private-repo
 *  authentication (GitHub hides private repositories as "Repository not
 *  found" when Git has no credentials). Unrelated errors pass through. */
export function friendlyGitError(text, { auth = "", remoteUrl = "", sshKeyPath = "" } = {}) {
  const raw = String(text || "").trim();
  if (!raw) return raw;
  const mode = auth || authModeForUrl(remoteUrl) || "";
  const lower = raw.toLowerCase();
  const isNotFound = /repository[^\n]*not found/.test(lower);
  const isNoCreds = /could not read username|could not read password|terminal prompts disabled|authentication failed/.test(lower);
  const isSshDenied = /permission denied \(publickey\)/.test(lower);
  if (!isNotFound && !isNoCreds && !isSshDenied) return raw;
  if (raw.includes("Private repositories need")) return raw;
  const lines = [];
  if (isNotFound) lines.push("Repository not found — GitHub/GitLab hide private repositories when Git is not authenticated or the account has no access.");
  if (isNoCreds) lines.push("Git could not get HTTPS credentials because terminal prompts are disabled.");
  if (isSshDenied) lines.push("SSH authentication failed.");
  if (mode === "https") {
    lines.push("Private repositories need HTTPS credentials: configure a Git credential helper (for GitHub CLI run `gh auth setup-git`), or switch Authentication to SSH.");
  } else if (mode === "ssh") {
    lines.push(sshKeyPath
      ? "Check the remote URL and that this SSH key is registered on the hosting account with access to the repository."
      : "Check the remote URL and that your SSH key is registered on the hosting account with access; if you have several keys, set the SSH private key path to use a specific one.");
  } else {
    lines.push("Private repositories need credentials: configure HTTPS credentials (for GitHub CLI run `gh auth setup-git`) or use an SSH key.");
  }
  return `${lines.join("\n")}\n${raw}`;
}

function runGitIn(cwd, args, config = {}, { allowFail = false, buffer = false, encoding = "utf8" } = {}) {
  const cfg = sanitizeConfig(config);
  const auth = cfg.auth || authModeForUrl(cfg.remoteUrl) || "https";
  const env = gitEnv({ auth, sshKeyPath: cfg.sshKeyPath });
  const res = spawnSync(gitBin(), args, {
    cwd,
    env,
    encoding: buffer ? "buffer" : encoding,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.error) {
    if (allowFail) return { ok: false, status: -1, stdout: buffer ? Buffer.alloc(0) : "", stderr: String(res.error.message || res.error), error: String(res.error.message || res.error) };
    throw new Error(`git unavailable: ${res.error.message || res.error}`);
  }
  const ok = res.status === 0;
  const stdout = res.stdout ?? (buffer ? Buffer.alloc(0) : "");
  const stderr = res.stderr ?? "";
  const rawErr = ok ? "" : cleanGitError(buffer ? stderr.toString("utf8") : stderr || stdout || `git ${args[0]} failed (${res.status})`);
  const errText = ok ? "" : friendlyGitError(rawErr, { auth, remoteUrl: cfg.remoteUrl, sshKeyPath: cfg.sshKeyPath });
  if (!ok && !allowFail) throw new Error(errText || `git ${args[0]} failed`);
  return { ok, status: res.status, stdout, stderr, error: errText };
}

function runGit(root, args, opts = {}) {
  return runGitIn(root, args, readGitConfig(root), opts);
}

export function gitAvailable() {
  const r = spawnSync(gitBin(), ["--version"], { encoding: "utf8" });
  return !r.error && r.status === 0;
}

export function isGitRepo(root) {
  return !!root && existsSync(join(root, ".git"));
}

function remoteUrlOf(root) {
  const r = runGit(root, ["remote", "get-url", "origin"], { allowFail: true });
  return r.ok ? String(r.stdout).trim() : "";
}

/** Git user.name for this repo, falling back to the global git config. */
export function gitConfigUserName(root) {
  if (root && isGitRepo(root)) {
    const r = runGit(root, ["config", "user.name"], { allowFail: true });
    if (r.ok && String(r.stdout).trim()) return String(r.stdout).trim();
  }
  const g = spawnSync(gitBin(), ["config", "--global", "user.name"], { encoding: "utf8" });
  return !g.error && g.status === 0 ? String(g.stdout || "").trim() : "";
}

function currentBranch(root) {
  const r = runGit(root, ["symbolic-ref", "--short", "HEAD"], { allowFail: true });
  return r.ok ? String(r.stdout).trim() : "";
}

function setRemote(root, remoteUrl) {
  const url = String(remoteUrl || "").trim();
  if (!url) return;
  const has = runGit(root, ["remote", "get-url", "origin"], { allowFail: true }).ok;
  if (has) runGit(root, ["remote", "set-url", "origin", url]);
  else runGit(root, ["remote", "add", "origin", url]);
}

function workspaceMediaExcluded(root) {
  try {
    const v = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8"));
    return !!(v && v.media && v.media.exclude_from_git === true);
  } catch { return false; }
}

/** Write/remove the managed media ignore block in `.gitignore` without
 *  disturbing any user-authored ignore rules. */
function writeMediaIgnoreBlock(root, exclude) {
  const p = join(root, ".gitignore");
  const text = existsSync(p) ? readFileSync(p, "utf8") : "";
  const lines = text.split(/\r?\n/);
  const kept = [];
  let inBlock = false;
  for (const line of lines) {
    const t = line.trim();
    if (t === MEDIA_IGNORE_BEGIN) { inBlock = true; continue; }
    if (inBlock) {
      if (t === MEDIA_IGNORE_END) inBlock = false;
      continue;
    }
    kept.push(line);
  }
  let out = kept.join("\n").replace(/\s*$/, "");
  if (exclude) {
    const block = [MEDIA_IGNORE_BEGIN, "assets/", "attachments/", MEDIA_IGNORE_END].join("\n");
    out = out ? `${out}\n${block}` : block;
  }
  if (out) out += "\n";
  if (out !== text) writeFileSync(p, out);
}

/** Apply the workspace media-out-of-Git choice to `.gitignore` and, when the
 *  folder is a Git repo, untrack any already-tracked assets/attachments files
 *  while keeping the local copies. Existing history is not rewritten. */
export function syncMediaGitIgnore(root, exclude) {
  writeMediaIgnoreBlock(root, exclude === true);
  if (isGitRepo(root)) {
    runGit(root, ["rm", "--cached", "-r", "--ignore-unmatch", "--quiet", "assets", "attachments"], { allowFail: true });
  }
  return { ok: true, excluded: exclude === true, status: gitStatus(root) };
}

function ensureMetaFiles(root) {
  const appendLines = (file, lines) => {
    const p = join(root, file);
    let text = existsSync(p) ? readFileSync(p, "utf8") : "";
    const present = new Set(text.split(/\r?\n/).map((l) => l.trim()));
    const add = lines.filter((l) => !present.has(l));
    if (!text) text = add.join("\n") + "\n";
    else if (add.length) text = text.replace(/\s*$/, "\n") + add.join("\n") + "\n";
    if (text) writeFileSync(p, text);
  };
  appendLines(".gitignore", IGNORE_LINES);
  appendLines(".gitattributes", ATTRIBUTE_LINES);
  writeMediaIgnoreBlock(root, workspaceMediaExcluded(root));
}

function ensureIdentity(root) {
  const name = runGit(root, ["config", "user.name"], { allowFail: true });
  if (!name.ok || !String(name.stdout).trim()) runGit(root, ["config", "user.name", "Baseless"]);
  const email = runGit(root, ["config", "user.email"], { allowFail: true });
  if (!email.ok || !String(email.stdout).trim()) runGit(root, ["config", "user.email", "baseless@localhost"]);
}

function mergeInProgress(root) {
  return isGitRepo(root) && existsSync(join(root, ".git", "MERGE_HEAD"));
}

/** When a merge is paused, refuse further Git operations rather than staging
 *  the working-tree conflict markers into an auto-commit. */
function pausedMergeResult(root) {
  const conflicts = conflictPaths(root);
  const inMerge = mergeInProgress(root);
  if (!conflicts.length && !inMerge) return null;
  return {
    ok: false,
    conflicted: conflicts.length > 0,
    error: conflicts.length
      ? "Merge is paused with unresolved conflicts — resolve them before continuing"
      : "A merge is already in progress — finish or abort it before continuing",
    conflicts: conflicts.length ? listConflicts(root) : [],
    status: gitStatus(root),
  };
}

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

export function gitStatus(root) {
  const config = readGitConfig(root);
  if (!isGitRepo(root)) {
    return {
      repo: false,
      branch: config.branch || null,
      remoteUrl: config.remoteUrl || "",
      auth: config.auth || authModeForUrl(config.remoteUrl) || "",
      sshKeyPath: config.sshKeyPath || "",
      autoPull: config.autoPull === true,
      syncOnChange: config.syncOnChange,
      autoSyncMinutes: config.autoSyncMinutes,
      autoCheckMinutes: config.autoCheckMinutes,
      dirty: false,
      ahead: 0,
      behind: 0,
      conflicts: [],
      clean: true,
      userName: gitConfigUserName(root),
    };
  }
  const branch = currentBranch(root) || config.branch || DEFAULT_BRANCH;
  const remote = remoteUrlOf(root) || config.remoteUrl || "";
  const auth = config.auth || authModeForUrl(remote) || "";
  const st = runGit(root, ["status", "--porcelain=v1", "-b"], { allowFail: true });
  const lines = String(st.stdout || "").split(/\r?\n/).filter(Boolean);
  const head = lines.find((l) => l.startsWith("## ")) || "";
  let ahead = 0, behind = 0;
  const m = /\[(?:[^\]]*?\bahead (\d+))?(?:[^\]]*?\bbehind (\d+))?[^\]]*\]/.exec(head);
  if (m) {
    ahead = Number(m[1] || 0) || 0;
    behind = Number(m[2] || 0) || 0;
  }
  const changed = lines.filter((l) => !l.startsWith("## "));
  const conflictPaths = String(runGit(root, ["diff", "--name-only", "--diff-filter=U"], { allowFail: true }).stdout || "")
    .split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  return {
    repo: true,
    branch,
    remoteUrl: remote,
    auth,
    sshKeyPath: config.sshKeyPath || "",
    autoPull: config.autoPull === true,
    syncOnChange: config.syncOnChange,
    autoSyncMinutes: config.autoSyncMinutes,
    autoCheckMinutes: config.autoCheckMinutes,
    dirty: changed.length > 0,
    changedCount: changed.length,
    ahead,
    behind,
    conflicts: conflictPaths,
    clean: changed.length === 0 && conflictPaths.length === 0,
    userName: gitConfigUserName(root),
  };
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

function conflictResult(root, res) {
  const conflicts = conflictPaths(root);
  if (conflicts.length) {
    return { ok: false, conflicted: true, error: "Merge stopped with conflicts — resolve them before continuing", conflicts: listConflicts(root), status: gitStatus(root) };
  }
  return { ok: false, error: res.error || "Git merge failed", status: gitStatus(root) };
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

export function conflictPaths(root) {
  if (!isGitRepo(root)) return [];
  const out = String(runGit(root, ["diff", "--name-only", "--diff-filter=U", "-z"], { allowFail: true }).stdout || "");
  return out.split("\0").filter(Boolean);
}

function stageBuffer(root, stage, path) {
  const res = runGit(root, ["show", `:${stage}:${path}`], { allowFail: true, buffer: true });
  return res.ok ? res.stdout : null;
}

function isBinaryBuffer(buf) {
  if (!buf) return false;
  const n = Math.min(buf.length, 8192);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

function classifyPath(path) {
  if (path === "workspace.json") return "workspace";
  if (path.startsWith("docs/") && path.endsWith(".md")) return "page";
  if (path.startsWith("log/") && path.endsWith(".ndjson")) return "log";
  if (path.startsWith("assets/") || path.startsWith("attachments/")) return "binary";
  return "other";
}

export function listConflicts(root) {
  return conflictPaths(root).map((path) => {
    const base = stageBuffer(root, 1, path);
    const local = stageBuffer(root, 2, path);
    const remote = stageBuffer(root, 3, path);
    const kind = classifyPath(path);
    const binary = isBinaryBuffer(local) || isBinaryBuffer(remote) || kind === "binary";
    const text = (b) => (b && !binary ? b.toString("utf8") : null);
    return {
      path,
      kind,
      hasLocal: !!local,
      hasRemote: !!remote,
      hasBase: !!base,
      binary,
      base: text(base),
      local: text(local),
      remote: text(remote),
    };
  });
}

function conflictCopyPath(root, path) {
  const dir = dirname(path);
  const ext = extname(path);
  const stem = basename(path, ext);
  let i = 0;
  let candidate;
  do {
    i += 1;
    candidate = join(dir, `${stem}-conflict-${Date.now()}${i > 1 ? `-${i}` : ""}${ext}`);
  } while (existsSync(join(root, candidate)));
  return candidate;
}

function withConflictDocMeta(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return { text, id: null };
  const newId = `DOC-CONFLICT-${randomBytes(4).toString("hex").toUpperCase()}`;
  const lines = m[1].split(/\r?\n/);
  let foundId = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^id:\s*/.test(lines[i])) {
      lines[i] = `id: ${newId}`;
      foundId = true;
    } else if (/^title:\s*/.test(lines[i])) {
      const raw = lines[i].replace(/^title:\s*/, "").trim().replace(/^["']|["']$/g, "");
      lines[i] = `title: ${JSON.stringify(raw + " (conflict copy)")}`;
    }
  }
  if (!foundId) lines.unshift(`id: ${newId}`);
  return { text: text.replace(m[0], `---\n${lines.join("\n")}\n---`), id: newId };
}

function withConflictSegmentId(text) {
  const nl = text.indexOf("\n");
  const headerLine = nl >= 0 ? text.slice(0, nl) : text;
  const rest = nl >= 0 ? text.slice(nl) : "";
  try {
    const h = JSON.parse(headerLine);
    if (h && typeof h === "object") {
      h.segment_id = `conflict-${randomBytes(6).toString("hex")}`;
      return JSON.stringify(h) + rest;
    }
  } catch { /* leave header as-is */ }
  return text;
}

/** Basic app-level validation for manual/merge-editor resolutions so a bad
 *  edit cannot silently hide a page, break workspace settings or quarantine a
 *  database segment. */
function validateResolvedContent(kind, text) {
  if (kind === "page") {
    const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
    if (!m) throw new Error("This page needs its header section (--- ... ---) to stay intact.");
    if (!/^id:\s*\S+/m.test(m[1])) throw new Error("This page is missing its page id in the header.");
    const seen = new Set();
    for (const line of m[1].split(/\r?\n/)) {
      const km = /^([A-Za-z_][A-Za-z0-9_-]*):/.exec(line);
      if (!km) continue;
      if (seen.has(km[1])) {
        throw new Error(`This page has duplicate header field '${km[1]}' — choose one side for that field.`);
      }
      seen.add(km[1]);
    }
  } else if (kind === "workspace") {
    let parsed;
    try { parsed = JSON.parse(text); }
    catch { throw new Error("The merged workspace settings are not valid — check for missing commas, quotes or brackets."); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("The merged workspace settings are not valid — they must be a set of named settings.");
    }
  } else if (kind === "log") {
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
    if (!lines.length) throw new Error("The database change file is empty.");
    let header;
    try { header = JSON.parse(lines[0]); }
    catch { throw new Error("The database change file has a damaged header."); }
    if (!header || typeof header !== "object" || typeof header.segment_id !== "string" || !header.segment_id) {
      throw new Error("The database change file is missing its identifier.");
    }
    const bodyLines = lines.slice(1);
    for (const line of bodyLines) {
      try { JSON.parse(line); }
      catch { throw new Error("The database change file contains damaged entries."); }
    }
    const body = bodyLines.join("\n");
    const actual = createHash("sha256").update(body).digest("hex");
    if (typeof header.sha256 !== "string" || header.sha256 !== actual) {
      throw new Error("The database change file failed its consistency check. Use Keep both or restore the file instead.");
    }
  }
}

function writeStagedFile(root, absPath, buf) {
  if (buf == null) {
    if (existsSync(absPath)) unlinkSync(absPath);
  } else {
    mkdirSync(dirname(absPath), { recursive: true });
    writeFileSync(absPath, buf);
  }
}

export function resolveConflict(root, { path, resolution, content = "" } = {}) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const rel = String(path || "").replace(/\\/g, "/");
  const all = conflictPaths(root);
  if (!all.includes(rel)) throw new Error(`file is not in conflict: ${rel}`);
  const abs = resolve(root, rel);
  const rootAbs = resolve(root);
  if (abs !== rootAbs && !abs.startsWith(rootAbs + "/") && !abs.startsWith(rootAbs + "\\")) throw new Error("path outside workspace");
  const local = stageBuffer(root, 2, rel);
  const remote = stageBuffer(root, 3, rel);
  const kind = classifyPath(rel);
  const toAdd = [rel];
  if (resolution === "local" || resolution === "remote") {
    writeStagedFile(root, abs, resolution === "local" ? local : remote);
  } else if (resolution === "both") {
    if (kind === "workspace") throw new Error("use local, remote or manual edit for workspace.json");
    if (local != null && remote != null) {
      writeStagedFile(root, abs, local);
      if (kind === "page") {
        const { text: remoteText, id: newId } = withConflictDocMeta(remote.toString("utf8"));
        const copy = newId ? `docs/${newId}.md` : conflictCopyPath(root, rel);
        mkdirSync(dirname(join(root, copy)), { recursive: true });
        writeFileSync(join(root, copy), remoteText);
        toAdd.push(copy.replace(/\\/g, "/"));
      } else if (kind === "log") {
        const copy = conflictCopyPath(root, rel);
        mkdirSync(dirname(join(root, copy)), { recursive: true });
        writeFileSync(join(root, copy), withConflictSegmentId(remote.toString("utf8")));
        toAdd.push(copy.replace(/\\/g, "/"));
      } else {
        const copy = conflictCopyPath(root, rel);
        mkdirSync(dirname(join(root, copy)), { recursive: true });
        writeFileSync(join(root, copy), remote);
        toAdd.push(copy.replace(/\\/g, "/"));
      }
    } else {
      writeStagedFile(root, abs, local ?? remote);
    }
  } else if (resolution === "manual") {
    const text = String(content ?? "");
    if (/^<<<<<<< /m.test(text) && /^>>>>>>> /m.test(text)) {
      throw new Error("The result still has conflict markers (<<<<<<< / >>>>>>>) — resolve every section before saving.");
    }
    validateResolvedContent(kind, text);
    writeFileSync(abs, text);
  } else {
    throw new Error(`unknown conflict resolution '${resolution}'`);
  }
  runGit(root, ["add", "-A", "--", ...toAdd]);
  const remaining = conflictPaths(root);
  let merged = false;
  if (remaining.length === 0 && existsSync(join(root, ".git", "MERGE_HEAD"))) {
    ensureIdentity(root);
    runGit(root, ["commit", "--no-edit"]);
    merged = true;
  }
  return { ok: true, remaining: remaining.length, merged, conflicts: remaining.length ? listConflicts(root) : [], status: gitStatus(root) };
}

export function abortMerge(root) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const res = runGit(root, ["merge", "--abort"], { allowFail: true });
  if (!res.ok) runGit(root, ["reset", "--merge"], { allowFail: true });
  return { ok: true, status: gitStatus(root) };
}

// ---- Revision history (pages and databases) --------------------------------

function resolveRepoFile(root, relPath) {
  const raw = String(relPath || "").replace(/\\/g, "/").trim();
  if (!raw || raw.startsWith("/") || /^[A-Za-z]:/.test(raw)) throw new Error("invalid file path");
  const abs = resolve(root, raw);
  const rootAbs = resolve(root);
  if (abs === rootAbs || (!abs.startsWith(rootAbs + "/") && !abs.startsWith(rootAbs + "\\"))) {
    throw new Error("path outside workspace");
  }
  return { rel: relative(rootAbs, abs).replace(/\\/g, "/"), abs };
}

function resolveCommit(root, hash) {
  const h = String(hash || "").trim();
  if (!/^[0-9a-f]{4,64}$/i.test(h)) throw new Error("invalid commit");
  const r = runGit(root, ["rev-parse", "--verify", `${h}^{commit}`], { allowFail: true });
  const full = String(r.stdout || "").trim();
  if (!r.ok || !/^[0-9a-f]{40}$/i.test(full)) throw new Error(`commit '${h}' not found`);
  return full;
}

function parseCommitLog(stdout) {
  return String(stdout || "")
    .split("\x1e")
    .map((rec) => rec.trim())
    .filter(Boolean)
    .map((rec) => {
      const [hash = "", author = "", email = "", date = "", subject = ""] = rec.split("\x1f");
      return { hash: hash.trim(), author, email, date, subject };
    })
    .filter((c) => /^[0-9a-f]{40}$/i.test(c.hash));
}

const LOG_FORMAT = "%H%x1f%an%x1f%ae%x1f%aI%x1f%s%x1e";

/** Commits that changed a workspace file (e.g. docs/DOC-xxx.md), newest first. */
export function listFileHistory(root, relPath, { limit = 50 } = {}) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const { rel } = resolveRepoFile(root, relPath);
  const n = Math.max(1, Math.min(200, Number(limit) || 50));
  const res = runGit(root, ["log", "-n", String(n), `--format=${LOG_FORMAT}`, "--", rel], { allowFail: true });
  return res.ok ? parseCommitLog(res.stdout) : [];
}

/** Unified patch of one commit limited to a workspace file. */
export function fileCommitDiff(root, relPath, hash) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const { rel } = resolveRepoFile(root, relPath);
  const commit = resolveCommit(root, hash);
  const res = runGit(root, ["show", "--format=", "--no-color", "--unified=3", commit, "--", rel], { allowFail: false });
  return String(res.stdout || "");
}

function commitFileBuffer(root, rel, commit) {
  const res = runGit(root, ["show", `${commit}:${rel}`], { allowFail: true, buffer: true });
  if (!res.ok) throw new Error(`file was not present in commit ${commit.slice(0, 7)}`);
  return res.stdout;
}

/** Full text of a workspace file as it existed in a commit. */
export function fileAtCommit(root, relPath, hash) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const { rel } = resolveRepoFile(root, relPath);
  const commit = resolveCommit(root, hash);
  return commitFileBuffer(root, rel, commit).toString("utf8");
}

/** Previous (parent commit) text of a workspace file, or null at the root. */
export function previousFileAtCommit(root, relPath, hash) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const { rel } = resolveRepoFile(root, relPath);
  const commit = resolveCommit(root, hash);
  const par = runGit(root, ["rev-parse", "--verify", `${commit}^`], { allowFail: true });
  const parent = String(par.stdout || "").trim();
  if (!par.ok || !/^[0-9a-f]{40}$/i.test(parent)) return null;
  const res = runGit(root, ["show", `${parent}:${rel}`], { allowFail: true, buffer: true });
  return res.ok ? res.stdout.toString("utf8") : null;
}

/** Restore a page file from a commit into the working tree (no commit made). */
export function restoreFileVersion(root, relPath, hash) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const { rel, abs } = resolveRepoFile(root, relPath);
  if (!rel.startsWith("docs/")) throw new Error("only page files can be restored");
  const paused = pausedMergeResult(root);
  if (paused) throw new Error(paused.error);
  const commit = resolveCommit(root, hash);
  const buf = commitFileBuffer(root, rel, commit);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, buf);
  return { ok: true, path: rel, commit };
}

/** Map every current/historical row/column/table id in `log/` to its table.
 *  Segments are append-only, so creation ops remain available even after a
 *  row is deleted, letting revision history attribute cell edits to a table. */
function logTableEntityMap(root) {
  const map = new Map();
  const dir = join(root, "log");
  let names = [];
  try { names = readdirSync(dir).filter((n) => n.endsWith(".ndjson")); } catch { return map; }
  for (const name of names) {
    let text = "";
    try { text = readFileSync(join(dir, name), "utf8"); } catch { continue; }
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      let op;
      try { op = JSON.parse(line); } catch { continue; }
      if (!op || typeof op !== "object") continue;
      const eid = typeof op.entity_id === "string" ? op.entity_id : "";
      const etype = typeof op.entity_type === "string" ? op.entity_type : "";
      const fields = op.fields && typeof op.fields === "object" && !Array.isArray(op.fields) ? op.fields : null;
      if (etype === "table" && eid) map.set(eid, eid);
      else if (eid && fields && typeof fields.table_id === "string" && fields.table_id) map.set(eid, fields.table_id);
    }
  }
  return map;
}

function splitPatchFiles(patch) {
  return String(patch || "").split(/\n(?=diff --git )/).filter((chunk) => chunk.trim());
}

function patchMatchesTable(chunk, tableId, entityMap) {
  for (const line of chunk.split(/\r?\n/)) {
    if (!(line.startsWith("+") || line.startsWith("-"))) continue;
    if (line.startsWith("+++") || line.startsWith("---")) continue;
    const raw = line.slice(1).trim();
    if (!raw.startsWith("{")) continue;
    let op;
    try { op = JSON.parse(raw); } catch { continue; }
    if (!op || typeof op !== "object") continue;
    if (op.entity_id === tableId) return true;
    const fields = op.fields && typeof op.fields === "object" && !Array.isArray(op.fields) ? op.fields : null;
    if (fields && fields.table_id === tableId) return true;
    if (typeof op.entity_id === "string" && entityMap.get(op.entity_id) === tableId) return true;
  }
  return false;
}

function filterPatchForTable(patch, tableId, entityMap) {
  const chunks = splitPatchFiles(patch).filter((chunk) => patchMatchesTable(chunk, tableId, entityMap));
  return chunks.length ? chunks.join("\n").replace(/\s*$/, "\n") : "";
}

/** Commits whose database change files touched this table, newest first. */
export function listDatabaseHistory(root, tableId, { limit = 40 } = {}) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const id = String(tableId || "").trim();
  if (!id) throw new Error("database id is required");
  const entityMap = logTableEntityMap(root);
  const n = Math.max(1, Math.min(100, Number(limit) || 40));
  const res = runGit(root, ["log", "-n", String(n), `--format=${LOG_FORMAT}`, "--", "log"], { allowFail: true });
  if (!res.ok) return [];
  const commits = parseCommitLog(res.stdout);
  const matches = [];
  for (const commit of commits) {
    const patch = runGit(root, ["show", "--format=", "--no-color", "--unified=0", commit.hash, "--", "log"], { allowFail: true });
    if (!patch.ok) continue;
    if (filterPatchForTable(patch.stdout, id, entityMap)) matches.push(commit);
  }
  return matches;
}

/** Unified patch of one commit limited to change files touching this table. */
export function databaseCommitDiff(root, tableId, hash) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const id = String(tableId || "").trim();
  if (!id) throw new Error("database id is required");
  const commit = resolveCommit(root, hash);
  const entityMap = logTableEntityMap(root);
  const patch = runGit(root, ["show", "--format=", "--no-color", "--unified=3", commit, "--", "log"], { allowFail: false });
  return filterPatchForTable(patch.stdout, id, entityMap);
}

// ---- Row revision history (page file + database row ops) -------------------

function parentCommitOf(root, commit) {
  const par = runGit(root, ["rev-parse", "--verify", `${commit}^`], { allowFail: true });
  const parent = String(par.stdout || "").trim();
  return par.ok && /^[0-9a-f]{40}$/i.test(parent) ? parent : null;
}

function patchTouchesRow(patch, rowId) {
  for (const line of String(patch || "").split(/\r?\n/)) {
    if (!(line.startsWith("+") || line.startsWith("-"))) continue;
    if (line.startsWith("+++") || line.startsWith("---")) continue;
    const raw = line.slice(1).trim();
    if (!raw.startsWith("{")) continue;
    let op;
    try { op = JSON.parse(raw); } catch { continue; }
    if (op && op.entity_id === rowId) return true;
  }
  return false;
}

function hlcGreater(h1, n1, cur) {
  if (!cur) return true;
  if (h1 !== cur.hlc) return h1 > cur.hlc;
  return n1 > cur.node;
}

const ROW_SNAPSHOT_CACHE = new Map();

/** Replay the append-only log at a commit for one row's property values. */
function rowSnapshotRaw(root, rowId, commit) {
  const cacheKey = `${resolve(root)}\0${rowId}\0${commit}`;
  if (ROW_SNAPSHOT_CACHE.has(cacheKey)) return ROW_SNAPSHOT_CACHE.get(cacheKey);
  const tree = runGit(root, ["ls-tree", "-r", "--name-only", commit, "--", "log"], { allowFail: true });
  const files = String(tree.stdout || "").split(/\r?\n/).map((s) => s.trim()).filter((n) => n.endsWith(".ndjson")).sort();
  const scalars = new Map();
  const sets = new Map();
  let rowDeleted = false;
  let rowState = null;
  const setAdd = (key, elem, hlc, node) => {
    if (!sets.has(key)) sets.set(key, new Map());
    const m = sets.get(key);
    const cur = m.get(elem);
    if (!cur || hlcGreater(hlc, node, cur.add)) {
      m.set(elem, { add: { hlc, node }, tomb: cur ? cur.tomb : null });
    }
  };
  const setTomb = (key, elem, hlc, node) => {
    if (!sets.has(key)) sets.set(key, new Map());
    const m = sets.get(key);
    const cur = m.get(elem) || { add: { hlc: "", node: "" }, tomb: null };
    if (!cur.tomb || hlcGreater(hlc, node, cur.tomb)) cur.tomb = { hlc, node };
    m.set(elem, cur);
  };
  for (const rel of files) {
    let text = "";
    const local = join(root, rel);
    if (existsSync(local)) {
      try { text = readFileSync(local, "utf8"); } catch { continue; }
    } else {
      const blob = runGit(root, ["show", `${commit}:${rel}`], { allowFail: true, buffer: true });
      if (!blob.ok) continue;
      text = blob.stdout.toString("utf8");
    }
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim().startsWith("{")) continue;
      let op;
      try { op = JSON.parse(line); } catch { continue; }
      if (!op || typeof op !== "object") continue;
      if (op.entity_id !== rowId || op.entity_type !== "row") continue;
      const hlc = typeof op.hlc === "string" ? op.hlc : "";
      const node = typeof op.node_id === "string" ? op.node_id : "";
      const kind = typeof op.op === "string" ? op.op : "";
      if (kind === "del") {
        if (hlcGreater(hlc, node, rowState)) { rowDeleted = true; rowState = { hlc, node }; }
        continue;
      }
      if (kind === "upsert" || kind === "unset") {
        if (hlcGreater(hlc, node, rowState)) { rowDeleted = false; rowState = { hlc, node }; }
      }
      if (kind === "upsert" && op.fields && typeof op.fields === "object" && !Array.isArray(op.fields)) {
        const fieldHlcs = op.field_hlcs && typeof op.field_hlcs === "object" ? op.field_hlcs : null;
        for (const [key, value] of Object.entries(op.fields)) {
          const fhlc = fieldHlcs && typeof fieldHlcs[key] === "string" ? fieldHlcs[key] : hlc;
          if (Array.isArray(value)) {
            scalars.delete(key);
            for (const item of value) {
              if (typeof item === "string") setAdd(key, item, fhlc, node);
            }
          } else if (hlcGreater(fhlc, node, scalars.get(key))) {
            scalars.set(key, { value, hlc: fhlc, node });
            sets.delete(key);
          }
        }
      } else if (kind === "unset" && Array.isArray(op.fields)) {
        for (const key of op.fields) {
          if (typeof key !== "string") continue;
          if (hlcGreater(hlc, node, scalars.get(key))) scalars.set(key, { value: null, hlc, node });
        }
      } else if (kind === "add_element" && typeof op.field === "string" && typeof op.element === "string") {
        setAdd(op.field, op.element, hlc, node);
      } else if (kind === "remove_element" && typeof op.field === "string" && typeof op.element === "string") {
        setTomb(op.field, op.element, hlc, node);
      }
    }
  }
  const fields = {};
  for (const [key, cur] of scalars) fields[key] = cur.value;
  for (const [key, m] of sets) {
    if (scalars.has(key)) continue;
    const live = [];
    for (const [elem, st] of m) {
      const liveAdd = !st.tomb || st.add.hlc > st.tomb.hlc || (st.add.hlc === st.tomb.hlc && st.add.node > st.tomb.node);
      if (liveAdd) live.push(elem);
    }
    live.sort();
    if (live.length) fields[key] = live;
    else if (!(key in fields)) fields[key] = [];
  }
  const result = { fields, deleted: rowDeleted };
  ROW_SNAPSHOT_CACHE.set(cacheKey, result);
  return result;
}

/** Row property values at a commit and its parent commit. */
export function rowAtCommit(root, tableId, rowId, hash) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const rid = String(rowId || "").trim();
  if (!rid) throw new Error("row id is required");
  const commit = resolveCommit(root, hash);
  const current = rowSnapshotRaw(root, rid, commit);
  const parent = parentCommitOf(root, commit);
  const previous = parent ? rowSnapshotRaw(root, rid, parent) : null;
  return { fields: current.fields, deleted: current.deleted, previous };
}

/** Unified log diff of one commit limited to change-file chunks touching a row. */
export function rowCommitDiff(root, tableId, rowId, hash) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const rid = String(rowId || "").trim();
  if (!rid) throw new Error("row id is required");
  const commit = resolveCommit(root, hash);
  const patch = runGit(root, ["show", "--format=", "--no-color", "--unified=3", commit, "--", "log"], { allowFail: true });
  if (!patch.ok) return "";
  const chunks = splitPatchFiles(patch.stdout).filter((chunk) => patchTouchesRow(chunk, rid));
  return chunks.length ? chunks.join("\n").replace(/\s*$/, "\n") : "";
}

/** Commits that changed a row page file and/or its database row ops. */
export function listRowHistory(root, { path = "", tableId = "", rowId = "" } = {}, { limit = 50 } = {}) {
  if (!isGitRepo(root)) throw new Error("workspace is not a Git repository");
  const rid = String(rowId || "").trim();
  if (!rid) throw new Error("row id is required");
  let rel = "";
  if (path) rel = resolveRepoFile(root, path).rel;
  const n = Math.max(1, Math.min(200, Number(limit) || 50));
  const pathspec = rel ? [rel, "log"] : ["log"];
  const res = runGit(root, ["log", "-n", String(n), `--format=${LOG_FORMAT}`, "--", ...pathspec], { allowFail: true });
  if (!res.ok) return [];
  const commits = parseCommitLog(res.stdout);
  const out = [];
  for (const commit of commits) {
    let pageChanged = false;
    if (rel) {
      const changed = runGit(root, ["diff-tree", "--root", "--no-commit-id", "--name-only", "-r", commit.hash, "--", rel], { allowFail: true });
      pageChanged = String(changed.stdout || "").split(/\r?\n/).map((s) => s.trim()).includes(rel);
    }
    const patch = runGit(root, ["show", "--format=", "--no-color", "--unified=0", commit.hash, "--", "log"], { allowFail: true });
    const rowChanged = patch.ok && patchTouchesRow(patch.stdout, rid);
    if (pageChanged || rowChanged) out.push({ ...commit, pageChanged, rowChanged });
  }
  return out;
}
