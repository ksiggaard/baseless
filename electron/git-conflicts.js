// Git merge conflict discovery and resolution helpers.
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { ensureIdentity, gitStatus, isGitRepo, mergeInProgress, runGit } from "./git-core.js";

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

function conflictResult(root, res) {
  const conflicts = conflictPaths(root);
  if (conflicts.length) {
    return { ok: false, conflicted: true, error: "Merge stopped with conflicts — resolve them before continuing", conflicts: listConflicts(root), status: gitStatus(root) };
  }
  return { ok: false, error: res.error || "Git merge failed", status: gitStatus(root) };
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

export { pausedMergeResult, conflictResult };
