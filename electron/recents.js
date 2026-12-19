// Persistent recent-workspaces list in userData (recents.json). Pure file
// I/O over the list helpers in renderer/workspace-ui.js so its logic is
// covered by node:test without Electron.
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { addRecent, listRecents, normalizeRecent } from "./renderer/workspace-ui.js";

export function readRecents(file) {
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    return (Array.isArray(raw) ? raw : []).map(normalizeRecent).filter(Boolean);
  } catch {
    return [];
  }
}

function writeRecents(file, list) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(list, null, 2) + "\n");
  renameSync(tmp, file);
}

/** Remember a workspace as opened now (move to front, dedupe, cap 10). */
export function touchRecent(file, entry) {
  const list = addRecent(readRecents(file), { ...entry, lastOpenedAt: new Date().toISOString() });
  writeRecents(file, list);
  return list;
}

export function removeRecent(file, root) {
  const list = readRecents(file).filter((r) => r.root !== root);
  writeRecents(file, list);
  return list;
}

/**
 * Recents resolved for the switch dialog: missing folders are dropped,
 * existing-but-broken ones kept & flagged. `check(root)` returns
 * { exists, broken, reason }.
 */
export function resolvedRecents(file, check) {
  const list = readRecents(file);
  // Drop entries whose folder no longer exists from the stored list too.
  const existing = list.filter((r) => {
    const c = check(r.root);
    return !c || c.exists !== false;
  });
  if (existing.length !== list.length) writeRecents(file, existing);
  return listRecents(existing, check);
}

export { existsSync };
