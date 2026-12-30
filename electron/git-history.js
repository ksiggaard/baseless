// Git revision history for pages, database tables/rows and file restore.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { gitStatus, isGitRepo, runGit } from "./git-core.js";
import { pausedMergeResult } from "./git-conflicts.js";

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
