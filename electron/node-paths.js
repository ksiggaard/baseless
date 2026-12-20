// Node-only path helpers (main process / tests). Not renderer-safe: imports
// `node:path`. Keep out of modules the sandboxed renderer imports.
import { resolve as pathResolve, sep } from "node:path";

/** True when `filePath` resolves to a file directly inside `dir` (no `..` escapes). */
export function isInsideDir(dir, filePath) {
  if (!dir || !filePath) return false;
  const resolvedDir = pathResolve(String(dir));
  const resolvedFile = pathResolve(String(filePath));
  if (resolvedFile === resolvedDir) return false;
  return resolvedFile.startsWith(resolvedDir + sep);
}
