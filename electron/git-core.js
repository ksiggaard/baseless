// Low-level Git workspace config, command execution, status and metadata.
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


export {
  sanitizeConfig, runGitIn, runGit, remoteUrlOf, currentBranch, setRemote,
  workspaceMediaExcluded, writeMediaIgnoreBlock, ensureMetaFiles, ensureIdentity,
  mergeInProgress,
};
