// Syncs the bundled guide workspace (docs/guide in the repo; extraResources
// `guide/` when packaged) into a writable userData copy. The copy is
// replaced when missing or when its workspace.json `version` differs from
// the bundled version, so the guide follows the app build.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function readVersion(dir) {
  try {
    const v = JSON.parse(readFileSync(join(dir, "workspace.json"), "utf8"));
    return { ...v, version: v.version || null, readonly: v.readonly === true };
  } catch {
    return null;
  }
}

/**
 * Ensure `destDir` holds a copy of `sourceDir` at `appVersion`.
 * Returns { updated: boolean, version: string|null }.
 * Never throws when source is missing (returns updated:false).
 */
export function syncGuide(sourceDir, destDir, appVersion) {
  const srcMeta = readVersion(sourceDir);
  if (!srcMeta) return { updated: false, version: null };
  const version = srcMeta.version || appVersion;
  const dstMeta = readVersion(destDir);
  const upToDate = dstMeta && dstMeta.readonly && dstMeta.version === version && existsSync(join(destDir, "docs"));
  if (upToDate) return { updated: false, version };
  // Replace the copy atomically enough for a local cache: remove then copy.
  rmSync(destDir, { recursive: true, force: true });
  mkdirSync(destDir, { recursive: true });
  cpSync(sourceDir, destDir, { recursive: true });
  // Stamp the effective version (source may omit it) and keep readonly true.
  const meta = readVersion(destDir) || {};
  const out = { ...meta, version, readonly: true };
  writeFileSync(join(destDir, "workspace.json"), JSON.stringify(out, null, 2) + "\n");
  return { updated: true, version };
}
