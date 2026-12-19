// Per-workspace SQLite index location. Every workspace gets its own index so
// switching workspaces never shows another workspace's leftover rows.
// The index lives inside the workspace under local/index.sqlite (the core's
// default; disposable, gitignored, never synced).
import { join } from "node:path";

/** @param {string} root absolute workspace folder */
export function workspaceIndexPath(root) {
  return join(root, "local", "index.sqlite");
}

/** True when a path looks like the old shared index (for cleanup). */
export function isLegacySharedIndex(userData, indexPath) {
  return indexPath === join(userData, "index", "index.sqlite");
}
