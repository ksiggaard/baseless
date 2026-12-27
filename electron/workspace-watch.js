// Debounced workspace file-change watcher for Git sync-on-change.
// Watches synced workspace content while ignoring Git internals, the local
// index/cache and per-machine .baseless metadata.

import { existsSync, watch } from "node:fs";
import { join, relative, resolve } from "node:path";

/** True when a workspace-relative path can change synced workspace data. */
export function isSyncableWorkspacePath(rel) {
  let p = String(rel ?? "").replace(/\\/g, "/").trim();
  if (!p) return false;
  while (p.startsWith("./")) p = p.slice(2);
  if (!p || p.startsWith("../") || p === "..") return false;
  const parts = p.split("/").filter(Boolean);
  if (!parts.length) return false;
  if (parts.some((seg) => seg === ".git" || seg === "local" || seg === ".baseless")) return false;
  const base = parts[parts.length - 1];
  if (!base) return false;
  if (base === ".DS_Store" || base === "Thumbs.db" || base.startsWith(".#")) return false;
  if (base.startsWith(".") && base.endsWith(".swp")) return false;
  if (base.endsWith("~") || base.endsWith(".tmp") || base.endsWith(".swp") || base.endsWith(".swo")) return false;
  if (/\.sqlite(?:-wal|-shm|-journal)?$/i.test(base)) return false;
  return true;
}

function normalizeRel(root, filename) {
  const raw = String(filename || "").replace(/\\/g, "/");
  if (!raw) return "";
  const abs = resolve(root, raw);
  const rel = relative(root, abs);
  return (rel && !rel.startsWith("..") ? rel : raw).replace(/\\/g, "/");
}

/** Watch a workspace for synced writes and call `onChange(relPath)` once per
 *  quiet period. Returns `{ close() }`. Never throws when watching fails. */
export function watchWorkspaceChanges(root, onChange, { debounceMs = 1200 } = {}) {
  if (!root || typeof onChange !== "function" || !existsSync(root)) return { close() {} };
  const watchers = [];
  let closed = false;
  let timer = null;
  let pendingRel = "";
  const emit = (filename) => {
    if (closed) return;
    const rel = normalizeRel(root, filename);
    if (!isSyncableWorkspacePath(rel)) return;
    pendingRel = rel;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const out = pendingRel;
      pendingRel = "";
      if (!closed && out) onChange(out);
    }, Math.max(10, Number(debounceMs) || 1200));
  };
  const addWatcher = (target, opts) => {
    try {
      const w = watch(target, opts, (_event, filename) => emit(filename || ""));
      w.on("error", () => {});
      watchers.push(w);
      return true;
    } catch {
      return false;
    }
  };
  if (!addWatcher(root, { recursive: true })) {
    for (const sub of ["", "docs", "log", "assets", "attachments", "ai"]) {
      const dir = sub ? join(root, sub) : root;
      if (existsSync(dir)) addWatcher(dir, sub ? { recursive: true } : {});
    }
  }
  return {
    close() {
      closed = true;
      if (timer) { clearTimeout(timer); timer = null; }
      for (const w of watchers) { try { w.close(); } catch { /* ignore */ } }
      watchers.length = 0;
    },
  };
}
