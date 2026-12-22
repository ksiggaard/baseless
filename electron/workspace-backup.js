// Backup a workspace folder next to itself before a database migration.
// Copies the user-data files (workspace.json, docs/, log/, assets/, ...)
// while skipping the disposable local SQLite index (`local/`).
import { cpSync, existsSync, rmSync, statSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";

/** UTC timestamp suitable for a folder name: `YYYYMMDD-HHMMSS`. */
export function backupStamp(now = new Date()) {
  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const iso = d.toISOString();
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}-${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}`;
}

/** Copy `root` to `<parent>/<name>-backup-<UTC timestamp>` (unique suffix on
 *  collision). Returns `{ ok: true, path }` or `{ ok: false, error }`. */
export function backupWorkspace(root, { now = new Date(), copy = cpSync } = {}) {
  if (!root || typeof root !== "string") return { ok: false, error: "workspace path is required" };
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return { ok: false, error: "workspace folder not found" };
  }
  const parent = dirname(root);
  const base = `${basename(root)}-backup-${backupStamp(now)}`;
  let dest = join(parent, base);
  let n = 2;
  while (existsSync(dest)) dest = join(parent, `${base}-${n++}`);
  try {
    copy(root, dest, {
      recursive: true,
      filter: (src) => {
        const rel = relative(root, src);
        if (!rel) return true;
        return rel !== "local" && !rel.startsWith(`local${sep}`);
      },
    });
    return { ok: true, path: dest };
  } catch (e) {
    try { rmSync(dest, { recursive: true, force: true }); } catch { /* ignore */ }
    return { ok: false, error: String((e && e.message) || e) };
  }
}
